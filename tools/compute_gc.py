"""Compute per-window GC for one FASTA into bins/gc_<key>.json.

Usage: python compute_gc.py <fasta> <out.json> [window=100000]
"""
import json
import sys
from pathlib import Path

import pysam


def main() -> int:
    fasta, out = sys.argv[1], sys.argv[2]
    win = int(sys.argv[3]) if len(sys.argv) > 3 else 100_000
    fa = pysam.FastaFile(fasta)
    res = {}
    for chrom in fa.references:
        length = fa.get_reference_length(chrom)
        vals = []
        for start in range(0, length, win):
            seq = fa.fetch(chrom, start, min(length, start + win)).upper()
            n = len(seq)
            gc = seq.count("G") + seq.count("C")
            vals.append(round(gc / n, 4) if n else 0.0)
        res[chrom] = vals
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
    print(f"[gc] {fasta} -> {out} chroms={len(res)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
