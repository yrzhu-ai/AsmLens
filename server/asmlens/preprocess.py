"""
Coverage / CRAQ / QV preprocessing for AsmLens projects.

Zero-coverage extraction logic adapted from the user's
`可视化覆盖/统计覆盖率零区域的.txt` script (samtools depth → regions).
"""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple


def depth_to_regions(
    depth_path: Path,
    *,
    max_depth: int = 0,
    min_length: int = 1,
    chrom_filter: Optional[Sequence[str]] = None,
) -> List[Tuple[str, int, int, int]]:
    """
    From `samtools depth -a` (chrom, pos, depth), merge consecutive positions
    with depth <= max_depth into 1-based closed intervals.

    Returns list of (chrom, start, end, length).
    """
    chrom_set = set(chrom_filter) if chrom_filter else None
    regions: List[Tuple[str, int, int, int]] = []

    cur_chrom: Optional[str] = None
    in_run = False
    run_start = 0
    last_pos = 0

    def flush(chrom: str, start: int, end: int) -> None:
        length = end - start + 1
        if length >= min_length:
            regions.append((chrom, start, end, length))

    with Path(depth_path).open(encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, 1):
            if not line.strip():
                continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            chrom, pos_s, dep_s = parts[0], parts[1], parts[2]
            if chrom_set is not None and chrom not in chrom_set:
                if in_run and cur_chrom is not None:
                    flush(cur_chrom, run_start, last_pos)
                    in_run = False
                cur_chrom = None
                continue
            try:
                pos = int(pos_s)
                dep = int(float(dep_s))
            except ValueError:
                continue

            if chrom != cur_chrom:
                if in_run and cur_chrom is not None:
                    flush(cur_chrom, run_start, last_pos)
                    in_run = False
                cur_chrom = chrom
                last_pos = 0

            if dep <= max_depth:
                if not in_run:
                    in_run = True
                    run_start = pos
                last_pos = pos
            else:
                if in_run:
                    flush(cur_chrom, run_start, last_pos)
                    in_run = False
                last_pos = pos

            if lineno % 10_000_000 == 0:
                print(f"  depth processed {lineno:,} lines ...", flush=True)

    if in_run and cur_chrom is not None:
        flush(cur_chrom, run_start, last_pos)
    return regions


def write_regions_tsv(
    regions: Iterable[Tuple[str, int, int, int]],
    path: Path,
    *,
    source: str = "",
    kind: str = "",
) -> int:
    path = Path(path)
    n = 0
    with path.open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, delimiter="\t", lineterminator="\n")
        header = ["chrom", "start", "end", "length"]
        if kind:
            header.append("type")
        if source:
            header.append("source")
        w.writerow(header)
        for chrom, start, end, length in regions:
            row = [chrom, start, end, length]
            if kind:
                row.append(kind)
            if source:
                row.append(source)
            w.writerow(row)
            n += 1
    return n


def find_fasta_gaps(
    fasta: Path,
    *,
    min_n: int = 10,
) -> List[Tuple[str, int, int, int]]:
    """
    Scan FASTA for runs of N/n (assembly gaps).
    Returns 1-based closed intervals (chrom, start, end, length).
    """
    fasta = Path(fasta)
    regions: List[Tuple[str, int, int, int]] = []
    chrom: Optional[str] = None
    pos = 0  # 1-based position of last written base
    run_start: Optional[int] = None

    def flush_run(end_pos: int) -> None:
        nonlocal run_start
        if chrom is None or run_start is None:
            return
        length = end_pos - run_start + 1
        if length >= min_n:
            regions.append((chrom, run_start, end_pos, length))
        run_start = None

    with fasta.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            if not line:
                continue
            if line.startswith(">"):
                flush_run(pos)
                chrom = line[1:].strip().split()[0] if line.strip()[1:] else "unknown"
                pos = 0
                run_start = None
                continue
            seq = line.strip()
            if not seq or chrom is None:
                continue
            for ch in seq:
                pos += 1
                if ch in "Nn":
                    if run_start is None:
                        run_start = pos
                else:
                    if run_start is not None:
                        flush_run(pos - 1)
        flush_run(pos)
    return regions


def write_regions_bed(
    regions: Iterable[Tuple[str, int, int, int]],
    path: Path,
    *,
    name_prefix: str = "region",
    score: int = 0,
) -> int:
    """Write BED 0-based half-open from 1-based closed intervals."""
    path = Path(path)
    n = 0
    with path.open("w", encoding="utf-8") as fh:
        for chrom, start, end, length in regions:
            # 1-based closed → 0-based half-open
            fh.write(f"{chrom}\t{start - 1}\t{end}\t{name_prefix}_{length}bp\t{score}\n")
            n += 1
    return n


def ingest_bed_as_regions(
    bed_path: Path,
    *,
    min_length: int = 1,
) -> List[Tuple[str, int, int, int]]:
    """Read BED (0-based) → 1-based closed region tuples."""
    out: List[Tuple[str, int, int, int]] = []
    with Path(bed_path).open(encoding="utf-8") as fh:
        for line in fh:
            if not line.strip() or line.startswith(("track", "browser", "#")):
                continue
            parts = line.split()
            if len(parts) < 3:
                continue
            try:
                s0, e0 = int(parts[1]), int(parts[2])
            except ValueError:
                continue
            start1, end1 = s0 + 1, e0
            length = end1 - start1 + 1
            if length >= min_length:
                out.append((parts[0], start1, end1, length))
    return out


def merge_problems(
    buckets: Dict[str, List[Tuple[str, int, int, int]]],
    out_tsv: Path,
) -> int:
    """Write unified problems.tsv from typed region buckets."""
    out_tsv = Path(out_tsv)
    n = 0
    with out_tsv.open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, delimiter="\t", lineterminator="\n")
        w.writerow(["chrom", "start", "end", "length", "type", "label"])
        for kind, regions in buckets.items():
            for chrom, start, end, length in regions:
                w.writerow([chrom, start, end, length, kind, f"{kind}:{chrom}:{start}-{end}"])
                n += 1
    return n


def write_bedgraph_levels(
    bedgraph: Path,
    out_dir: Path,
    base_name: str,
    *,
    levels: Sequence[int] = (10_000, 100_000, 1_000_000),
) -> List[dict]:
    """
    Build coarser bedGraph levels from an existing (fine) one.

    Wheat-scale genomes produce hundreds of MB at 1 kb; the desktop only needs
    ~2 values per screen pixel, so the API picks a level by requested span and
    JSON payloads stay small at any zoom. Levels are weighted means of the fine
    bins, so the peak heights remain comparable.
    """
    bedgraph = Path(bedgraph)
    out_dir = Path(out_dir)
    if not bedgraph.is_file():
        return []
    by_chrom: dict[str, list[tuple[int, int, float]]] = {}
    with bedgraph.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 4:
                continue
            try:
                s, e, v = int(parts[1]), int(parts[2]), float(parts[3])
            except ValueError:
                continue
            if e <= s:
                continue
            by_chrom.setdefault(parts[0], []).append((s, e, v))

    written: List[dict] = []
    for level in levels:
        level = int(level)
        if level <= 0:
            continue
        path = out_dir / f"{base_name}.{level // 1000}kb.bedgraph"
        with path.open("w", encoding="utf-8") as fh:
            for chrom, rows in by_chrom.items():
                rows.sort(key=lambda r: r[0])
                win_start = None
                acc = 0.0
                acc_bp = 0
                for s, e, v in rows:
                    if win_start is None:
                        win_start = (s // level) * level
                    target = (s // level) * level
                    if target != win_start and acc_bp:
                        fh.write(f"{chrom}\t{win_start}\t{win_start + level}\t{acc / acc_bp:.3f}\n")
                        win_start = target
                        acc = 0.0
                        acc_bp = 0
                    acc += v * (e - s)
                    acc_bp += e - s
                if acc_bp and win_start is not None:
                    fh.write(f"{chrom}\t{win_start}\t{win_start + level}\t{acc / acc_bp:.3f}\n")
        written.append({"level": level, "file": f"tracks/{path.name}"})
    if written:
        print(f"[run] bedGraph levels: {[w['level'] for w in written]}", flush=True)
    return written


def downsample_depth_bedgraph(
    depth_path: Path,
    out_path: Path,
    *,
    window: int = 1000,
    chrom_filter: Optional[Sequence[str]] = None,
) -> int:
    """
    Convert per-base depth to windowed mean bedGraph (0-based).
    Useful as a lightweight coverage track without BAM.
    """
    chrom_set = set(chrom_filter) if chrom_filter else None
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    window = max(1, int(window or 1))
    n_windows = 0
    cur_chrom: Optional[str] = None
    win_start = 0
    win_sum = 0.0
    win_n = 0
    chrom_len = 0  # last base seen on the current chromosome

    # One open handle for the whole file: the previous implementation opened and
    # closed the output once per window (≈3M syscalls for a 3 Gb genome at w=1 kb).
    out_fh = out_path.open("w", encoding="utf-8")

    def flush() -> None:
        """Write the currently accumulated window (clipped to chromosome end)."""
        nonlocal n_windows
        if cur_chrom is None or win_n <= 0:
            return
        end = win_start + window
        if chrom_len:
            end = min(end, chrom_len)
        if end <= win_start:
            return
        out_fh.write(f"{cur_chrom}\t{win_start}\t{end}\t{win_sum / win_n:.3f}\n")
        n_windows += 1

    try:
        with Path(depth_path).open(encoding="utf-8") as fh:
            for line in fh:
                if not line.strip():
                    continue
                parts = line.split()
                if len(parts) < 3:
                    continue
                chrom = parts[0]
                if chrom_set is not None and chrom not in chrom_set:
                    continue
                try:
                    pos = int(parts[1])
                    dep = float(parts[2])
                except ValueError:
                    continue
                # pos is 1-based
                pos0 = pos - 1
                if chrom != cur_chrom:
                    flush()
                    cur_chrom = chrom
                    win_start = (pos0 // window) * window
                    win_sum = 0.0
                    win_n = 0
                    chrom_len = 0
                this_win = (pos0 // window) * window
                if this_win != win_start:
                    flush()
                    win_start = this_win
                    win_sum = 0.0
                    win_n = 0
                win_sum += dep
                win_n += 1
                if pos > chrom_len:
                    chrom_len = pos
        flush()
    finally:
        out_fh.close()
    return n_windows
