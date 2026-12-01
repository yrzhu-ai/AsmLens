"""
Compact uint16 bin pack for coverage tracks (wheat-scale friendly).

Text bedGraph costs ~20-30 bytes per bin; a uint16 array costs 2 bytes and can
be random-accessed with ``seek``. Layout::

    bins/<track>.<level>.bin     concatenated little-endian uint16 per chromosome
    bins/<track>.json            index: level -> chrom -> byte offset + count

Values are capped at 65535 (coverage depth far above that is meaningless for a
screen). The API picks the coarsest level that still gives ~2 bins per pixel.
"""
from __future__ import annotations

import json
import struct
from pathlib import Path
from typing import Dict, List, Optional, Tuple

MAX_VALUE = 65535
_CACHE: Dict[str, Tuple[int, dict]] = {}


def write_bins(
    bedgraph: Path,
    out_dir: Path,
    track_id: str,
    chrom_sizes: Dict[str, int],
    *,
    levels: Tuple[int, ...] = (1000, 10_000, 100_000, 1_000_000),
    base_level: Optional[int] = None,
) -> Optional[dict]:
    """Aggregate a fine bedGraph into uint16 levels; returns the index payload."""
    bedgraph = Path(bedgraph)
    if not bedgraph.is_file() or not chrom_sizes:
        return None
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    rows: Dict[str, List[Tuple[int, int, float]]] = {}
    with bedgraph.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 4:
                continue
            try:
                s, e, v = int(parts[1]), int(parts[2]), float(parts[3])
            except ValueError:
                continue
            if e > s:
                rows.setdefault(parts[0], []).append((s, e, v))

    all_levels = sorted({int(base_level or 0), *(int(x) for x in levels)} - {0})
    index: dict = {"version": 1, "track": track_id, "levels": {}}
    for level in all_levels:
        path = out_dir / f"{track_id}.{level}.bin"
        chroms: Dict[str, dict] = {}
        offset = 0
        with path.open("wb") as fh:
            for chrom, size in chrom_sizes.items():
                count = (int(size) + level - 1) // level
                if count <= 0:
                    continue
                sums = [0.0] * count
                bps = [0] * count
                for s, e, v in rows.get(chrom, ()):
                    b0 = min(count - 1, s // level)
                    b1 = min(count - 1, max(b0, (e - 1) // level))
                    for b in range(b0, b1 + 1):
                        bs = max(s, b * level)
                        be = min(e, (b + 1) * level)
                        if be > bs:
                            sums[b] += v * (be - bs)
                            bps[b] += be - bs
                vals = [
                    min(MAX_VALUE, int(round(sums[b] / bps[b]))) if bps[b] else 0
                    for b in range(count)
                ]
                fh.write(struct.pack(f"<{count}H", *vals))
                chroms[chrom] = {"offset": offset, "count": count}
                offset += count * 2
        index["levels"][str(level)] = {"bin": level, "chroms": chroms, "file": f"bins/{path.name}"}

    index_path = out_dir / f"{track_id}.json"
    index_path.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    _CACHE.pop(str(index_path), None)
    print(f"[bins] {track_id}: levels={sorted(index['levels'])}", flush=True)
    return index


def _load_index(index_path: Path) -> dict:
    key = str(index_path)
    mtime = index_path.stat().st_mtime_ns
    hit = _CACHE.get(key)
    if hit and hit[0] == mtime:
        return hit[1]
    data = json.loads(index_path.read_text(encoding="utf-8"))
    if len(_CACHE) > 64:
        _CACHE.clear()
    _CACHE[key] = (mtime, data)
    return data


def pick_level(index: dict, span: int, target_bins: int = 3000) -> Optional[int]:
    levels = sorted(int(k) for k in (index.get("levels") or {}))
    if not levels:
        return None
    chosen = levels[-1]
    for level in levels:
        if span / level <= target_bins:
            chosen = level
            break
    return chosen


def query_bins(
    index_path: Path,
    *,
    chrom: str,
    start: int,
    end: int,
    level: Optional[int] = None,
) -> Optional[dict]:
    index_path = Path(index_path)
    if not index_path.is_file():
        return None
    index = _load_index(index_path)
    chosen = int(level) if level else pick_level(index, end - start)
    if chosen is None:
        return None
    entry = (index.get("levels") or {}).get(str(chosen))
    if not entry:
        return None
    info = (entry.get("chroms") or {}).get(chrom)
    if not info:
        return None
    bin_size = int(entry.get("bin") or chosen)
    count = int(info["count"])
    first = max(0, min(count - 1, start // bin_size))
    last = min(count, max(first + 1, (end + bin_size - 1) // bin_size))
    path = index_path.parent.parent / str(entry.get("file") or "")
    if not path.is_file():
        return None
    with path.open("rb") as fh:
        fh.seek(int(info["offset"]) + first * 2)
        raw = fh.read((last - first) * 2)
    values = list(struct.unpack(f"<{len(raw) // 2}H", raw))
    return {
        "bin": bin_size,
        "level": chosen,
        "start": first * bin_size,
        "count": len(values),
        "values": values,
    }
