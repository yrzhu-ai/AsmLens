"""
Compact per-read alignment pack for real IGV-style read ribbons.

A full BAM is far too large to ship in a delivery bundle, so each alignment is
reduced to a fixed 16-byte record:

    <uint32 start0> <uint32 end> <uint16 mapq> <uint8 flags> <uint8 pad>
    <uint32 read_len>

Files are ``reads/<genome>.<read_type>.<chrom>.bin`` sorted by ``start0`` with a
``reads/index.json`` manifest (count, max read length). The desktop reads a byte
range and does greedy row packing, which is cheap and needs no tabix/pysam.
"""
from __future__ import annotations

import json
import struct
import subprocess
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

RECORD = struct.Struct("<IIHBBI")
RECORD_SIZE = RECORD.size  # 16
FLAG_REVERSE = 1

_CIGAR_REF = set("MDN=X")


def _ref_span(cigar: str) -> int:
    span = 0
    num = 0
    for ch in cigar:
        if ch.isdigit():
            num = num * 10 + int(ch)
        else:
            if ch in _CIGAR_REF:
                span += num
            num = 0
    return span


def build_read_pack(
    bams: Dict[Tuple[str, str], Path],
    out_dir: Path,
    chrom_sizes: Dict[str, Dict[str, int]],
    *,
    threads: int = 8,
    min_mapq: int = 0,
    read_sample: int = 1,
    min_read_len: int = 0,
    log=print,
) -> Dict:
    """
    bams: {(genome, read_type): bam_path}; chrom_sizes: {genome: {chrom: length}}
    Returns the manifest written to ``index.json``.
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    samtools = "samtools"
    manifest: Dict = {"version": 1, "record_bytes": RECORD_SIZE, "files": []}

    for (genome, read_type), bam in sorted(bams.items()):
        sizes = chrom_sizes.get(genome) or {}
        if not sizes or not Path(bam).is_file():
            continue
        log(f"[readpack] {genome}/{read_type} ← {Path(bam).name}")
        sample = max(1, int(read_sample or 1))
        seen = 0
        handles: Dict[str, object] = {}
        counts: Dict[str, int] = {}
        maxlen: Dict[str, int] = {}
        try:
            proc = subprocess.Popen(
                [samtools, "view", "-F", "0x900", "-q", str(min_mapq), str(bam)],
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            assert proc.stdout is not None
            for line in proc.stdout:
                parts = line.rstrip("\n").split("\t")
                if len(parts) < 6:
                    continue
                flag = int(parts[1])
                if flag & 0x4:
                    continue
                chrom = parts[2]
                if chrom not in sizes:
                    continue
                try:
                    start = int(parts[3]) - 1
                    mapq = int(parts[4])
                except ValueError:
                    continue
                span = _ref_span(parts[5])
                if span <= 0 or span < min_read_len:
                    continue
                seen += 1
                if sample > 1 and seen % sample != 0:
                    continue
                end = min(sizes[chrom], start + span)
                if end <= start:
                    continue
                fh = handles.get(chrom)
                if fh is None:
                    path = out_dir / f"{genome}.{read_type}.{chrom}.bin"
                    fh = path.open("wb")
                    handles[chrom] = fh
                    counts[chrom] = 0
                    maxlen[chrom] = 0
                flags = FLAG_REVERSE if flag & 0x10 else 0
                fh.write(RECORD.pack(start, end, min(mapq, 255), flags, 0, span))
                counts[chrom] += 1
                if span > maxlen[chrom]:
                    maxlen[chrom] = span
            proc.wait()
        finally:
            for fh in handles.values():
                try:
                    fh.close()
                except OSError:
                    pass
        for chrom, count in counts.items():
            manifest["files"].append({
                "genome": genome,
                "read_type": read_type,
                "chrom": chrom,
                "count": count,
                "max_len": maxlen[chrom],
                "file": f"reads/{genome}.{read_type}.{chrom}.bin",
            })

    (out_dir / "index.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    total = sum(f["count"] for f in manifest["files"])
    log(f"[readpack] {len(manifest['files'])} files, {total} reads")
    manifest["total_reads"] = total
    return manifest


_cache: Dict[str, Tuple[int, List[int], int]] = {}
_bytes_cache: Dict[str, Tuple[int, bytes]] = {}


def _data(path: Path) -> bytes:
    key = str(path)
    mtime = path.stat().st_mtime_ns
    hit = _bytes_cache.get(key)
    if hit and hit[0] == mtime:
        return hit[1]
    data = path.read_bytes()
    if len(_bytes_cache) > 32:
        _bytes_cache.clear()
    _bytes_cache[key] = (mtime, data)
    return data


def _starts(path: Path) -> Tuple[List[int], int]:
    """Sorted starts + count, cached by mtime."""
    key = str(path)
    mtime = path.stat().st_mtime_ns
    hit = _cache.get(key)
    if hit and hit[0] == mtime:
        return hit[1], hit[2]
    data = _data(path)
    count = len(data) // RECORD_SIZE
    starts = [0] * count
    max_len = 0
    for i, rec in enumerate(RECORD.iter_unpack(data[: count * RECORD_SIZE])):
        starts[i] = rec[0]
        if rec[1] - rec[0] > max_len:
            max_len = rec[1] - rec[0]
    _cache[key] = (mtime, starts, count)
    return starts, count


def query_reads(
    pack_dir: Path,
    manifest: Dict,
    *,
    genome: str,
    read_type: str,
    chrom: str,
    start: int,
    end: int,
    max_reads: int = 3000,
) -> List[Dict]:
    entry = next(
        (
            f
            for f in (manifest.get("files") or [])
            if f["genome"] == genome and f["read_type"] == read_type and f["chrom"] == chrom
        ),
        None,
    )
    if not entry:
        return []
    path = Path(pack_dir) / str(entry.get("file") or f"reads/{genome}.{read_type}.{chrom}.bin")
    if not path.is_file():
        path = Path(pack_dir) / f"{genome}.{read_type}.{chrom}.bin"
    if not path.is_file():
        return []
    starts, count = _starts(path)
    if not count:
        return []
    # first index with start >= view start, then walk back over long reads
    lo, hi = 0, count
    while lo < hi:
        mid = (lo + hi) // 2
        if starts[mid] < start:
            lo = mid + 1
        else:
            hi = mid
    idx = lo
    look = 2000
    while idx > 0 and look > 0 and starts[idx - 1] + entry["max_len"] > start:
        idx -= 1
        look -= 1

    data = _data(path)
    out: List[Dict] = []
    i = idx
    hard_cap = 200_000
    while i < count and len(out) < hard_cap:
        rec = RECORD.unpack_from(data, i * RECORD_SIZE)
        s, e, mapq, flags = rec[0], rec[1], rec[2], rec[3]
        if s > end:
            break
        if e > start:
            out.append({
                "s": s,
                "e": e,
                "q": mapq,
                "r": 1 if flags & FLAG_REVERSE else 0,
                "l": rec[5],
            })
        i += 1
    if len(out) > max_reads:
        # even stride keeps the view representative instead of left-biased
        step = len(out) / float(max_reads)
        out = [out[int(k * step)] for k in range(max_reads)]
    return out
