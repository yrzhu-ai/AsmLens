"""
Import Inspector (long-read, reference-free assembly QC) intervals and compare
them with CRAQ calls.

Inspector output layouts vary between versions, so the importer is deliberately
permissive: any `.bed`/`.tsv`/`.txt` under the given directory is scanned for
rows with at least ``chrom start end``; a 4th column (or the file name) is used
to infer the error class. Start/end may be 0- or 1-based; the smaller value is
treated as start.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Dict, Iterable, List, Tuple

TYPE_PATTERNS = (
    ("switch", re.compile(r"(?i)switch|haplo|hap_|phased")),
    ("misassembly", re.compile(r"(?i)misassembl|mis_join|large|struct")),
    ("small", re.compile(r"(?i)small|local|base")),
)


def _infer_type(path: Path, label: str) -> str:
    text = f"{path.name} {label}"
    for name, pattern in TYPE_PATTERNS:
        if pattern.search(text):
            return name
    return "other"


def _parse_file(path: Path) -> List[tuple]:
    """Return (chrom, start, end, type_hint, note) for each row."""
    rows: List[tuple] = []
    headers = None
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return rows
    for line in lines:
        if not line.strip():
            continue
        if line.startswith("#"):
            headers = [h.strip() for h in line[1:].split("\t")]
            continue
        parts = line.rstrip("\n").split("\t")
        if len(parts) < 3:
            parts = line.split()
        if len(parts) < 3:
            continue
        try:
            a, b = int(float(parts[1])), int(float(parts[2]))
        except ValueError:
            continue
        hint = ""
        bits: List[str] = []
        if headers:
            idx = {h.lower(): i for i, h in enumerate(headers)}

            def col(name: str) -> str:
                i = idx.get(name.lower())
                if i is None or len(parts) <= i:
                    return ""
                return parts[i].strip()

            typ = col("Type")
            if typ:
                hint = typ.lower()
                bits.append(typ)
            for label, key in (("size", "Size"), ("hap", "Haplotype_Info")):
                val = col(key)
                if val and val not in ("-", "0"):
                    bits.append(f"{label}={val}")
            left, right = col("Depth_Left"), col("Depth_Right")
            if left and right:
                bits.append(f"depth {left}->{right}")
        rows.append((parts[0], min(a, b), max(a, b), hint, ", ".join(bits)))
    return rows


def ingest_inspector(
    src_dir: Path,
    tracks_dir: Path,
    problems_tsv: Path,
    tables_dir: Path,
    *,
    craq_tracks: Dict[str, Path],
    min_length: int = 100,
) -> Dict:
    """
    Copy Inspector intervals into BED tracks, append problems, and write a
    CRAQ-vs-Inspector comparison table. Returns a summary dict for qc.json.
    """
    src_dir = Path(src_dir)
    tracks_dir = Path(tracks_dir)
    tracks_dir.mkdir(parents=True, exist_ok=True)
    tables_dir.mkdir(parents=True, exist_ok=True)
    if not src_dir.is_dir():
        return {"status": "missing"}

    by_type: Dict[str, List[Tuple[str, int, int, str]]] = {}
    for path in sorted(src_dir.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in (".bed", ".tsv", ".txt", ".csv"):
            continue
        base_kind = _infer_type(path, "")
        for chrom, s, e, hint, note in _parse_file(path):
            if base_kind == "small":
                kind = "small"
            else:
                kind = hint or base_kind or "misassembly"
            by_type.setdefault(kind, []).append((chrom, s, e, note))

    if not by_type:
        return {"status": "empty"}
    if by_type.get("small"):
        win = 10_000
        binned = {}
        for chrom, s, e, _note in by_type["small"]:
            w = (s // win) * win
            binned[(chrom, w)] = binned.get((chrom, w), 0) + 1
        by_type["small"] = [(chrom, w, w + win, f"{n} small-scale calls in 10 kb")
                            for (chrom, w), n in sorted(binned.items())]

    metas: List[dict] = []
    problems: List[dict] = []
    for kind, rows in sorted(by_type.items()):
        bed = tracks_dir / f"inspector_{kind}.bed"
        with bed.open("w", encoding="utf-8") as fh:
            for chrom, s, e, _note in sorted(rows):
                fh.write(f"{chrom}\t{s}\t{e}\tINSPECTOR_{kind.upper()}\n")
        metas.append({
            "id": f"inspector_{kind}",
            "name": f"Inspector {kind}",
            "type": "bed",
            "file": f"tracks/{bed.name}",
            "color": "#a9825b",
            "height": 24,
            "kind": f"INSPECTOR_{kind.upper()}",
            "genome": "query",
            "ui": "overlay",
        })
        for chrom, s, e, note in rows:
            problems.append({
                "chrom": chrom,
                "start": s + 1,
                "end": e,
                "type": f"INSPECTOR_{kind.upper()}",
                "source": "inspector",
                "note": (f"Inspector {kind}: {note}" if note else f"Inspector {kind}"),
            })

    n_problems = 0
    if problems:
        from .syri_hooks import append_problems_tsv

        n_problems = append_problems_tsv(Path(problems_tsv), problems)

    comparison = compare_with_craq(by_type, craq_tracks, tables_dir)
    return {
        "status": "ok",
        "types": {k: len(v) for k, v in by_type.items()},
        "problems_added": n_problems,
        "comparison": comparison,
        "tracks": metas,
    }


def _load_bed(path: Path) -> Dict[str, List[Tuple[int, int]]]:
    out: Dict[str, List[Tuple[int, int]]] = {}
    try:
        lines = Path(path).read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return out
    for line in lines:
        if not line.strip() or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        try:
            s, e = int(parts[1]), int(parts[2])
        except ValueError:
            continue
        out.setdefault(parts[0], []).append((min(s, e), max(s, e)))
    return out


def _overlap_bp(a: List[Tuple[int, int]], b: List[Tuple[int, int]]) -> int:
    total = 0
    for s1, e1 in a:
        for s2, e2 in b:
            total += max(0, min(e1, e2) - max(s1, s2))
    return total


def compare_with_craq(
    inspector: Dict[str, List[Tuple[str, int, int]]],
    craq_tracks: Dict[str, Path],
    tables_dir: Path,
) -> List[dict]:
    """Interval-level overlap between Inspector classes and CRAQ error BEDs."""
    craq: Dict[str, Dict[str, List[Tuple[int, int]]]] = {}
    for kind, path in (craq_tracks or {}).items():
        loaded = _load_bed(Path(path))
        if loaded:
            craq[str(kind).upper()] = loaded
    rows: List[dict] = []
    for ikind, irows in inspector.items():
        by_chrom: Dict[str, List[Tuple[int, int]]] = {}
        for chrom, s, e, _note in irows:
            by_chrom.setdefault(chrom, []).append((s, e))
        i_bp = sum(e - s for row in irows for _, s, e in [row[:3]])
        for ckind, cby in craq.items():
            overlap = 0
            for chrom, intervals in by_chrom.items():
                overlap += _overlap_bp(intervals, cby.get(chrom, []))
            c_bp = sum(e - s for rows_ in cby.values() for s, e in rows_)
            union = i_bp + c_bp - overlap
            rows.append({
                "inspector": ikind,
                "craq": ckind,
                "inspector_bp": i_bp,
                "craq_bp": c_bp,
                "overlap_bp": overlap,
                "jaccard": round(overlap / union, 4) if union else 0.0,
            })
    if rows:
        path = Path(tables_dir) / "comparison_craq_inspector.tsv"
        with path.open("w", encoding="utf-8") as fh:
            fh.write("inspector\tcraq\tinspector_bp\tcraq_bp\toverlap_bp\tjaccard\n")
            for r in rows:
                fh.write("\t".join(str(r[k]) for k in (
                    "inspector", "craq", "inspector_bp", "craq_bp", "overlap_bp", "jaccard",
                )) + "\n")
    return rows
