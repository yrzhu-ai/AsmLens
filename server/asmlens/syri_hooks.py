"""Optional SyRI runner + ingest of syri.out into AsmLens tracks."""

from __future__ import annotations

import csv
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .qc_tools import script_cmd

CHR_RE = re.compile(r"chr(?:omosome)?[\s_-]*(\d+)", re.IGNORECASE)


def _fasta_names(fasta: Path, limit: int = 200000) -> List[str]:
    names: List[str] = []
    try:
        with Path(fasta).open(encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if line.startswith(">"):
                    names.append(line[1:].strip().split()[0])
                    if len(names) >= limit:
                        break
    except OSError:
        pass
    return names


def _norm_chrom(name: str) -> Optional[str]:
    """Map ``filled_Chr1_RagTag`` / ``chr1`` to ``Chr1``."""
    match = CHR_RE.search(name)
    if not match:
        return None
    return f"Chr{int(match.group(1))}"


def _rewrite_fasta(src: Path, dst: Path, mapping=None, keep_only=None) -> None:
    mapping = mapping or {}
    keep = set(keep_only) if keep_only else None
    with Path(src).open(encoding="utf-8", errors="replace") as fin, Path(dst).open(
        "w", encoding="utf-8"
    ) as fout:
        writing = False
        for line in fin:
            if line.startswith(">"):
                original = line[1:].strip().split()[0]
                new = mapping.get(original, original)
                writing = keep is None or new in keep
                if writing:
                    fout.write(f">{new}\n")
                continue
            if writing:
                fout.write(line)


def _rewrite_table(path: Path, column: int, mapping: Dict[str, str]) -> None:
    """Rewrite one column of a TSV in place (only rows that have it)."""
    tmp = Path(str(path) + ".renamed")
    with Path(path).open(encoding="utf-8", errors="replace") as fin, tmp.open(
        "w", encoding="utf-8"
    ) as fout:
        for line in fin:
            if not line.strip():
                fout.write(line)
                continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) > column:
                parts[column] = mapping.get(parts[column], parts[column])
                fout.write("\t".join(parts) + "\n")
            else:
                fout.write(line)
    tmp.replace(path)


def _filter_coords(src: Path, dst: Path, keep, qmap: Dict[str, str]) -> int:
    """Keep only alignments between kept chromosomes; rename the query column."""
    n = 0
    with Path(src).open(encoding="utf-8", errors="replace") as fin, Path(dst).open(
        "w", encoding="utf-8"
    ) as fout:
        for line in fin:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 11:
                continue
            ref, qry = parts[9], parts[10]
            if ref not in keep or qry not in qmap:
                continue
            parts[10] = qmap[qry]
            fout.write("\t".join(parts) + "\n")
            n += 1
    return n


def _filter_delta(src: Path, dst: Path, keep, qmap: Dict[str, str]) -> int:
    """Drop delta alignment blocks that involve dropped chromosomes."""
    n = 0
    in_block = False
    with Path(src).open(encoding="utf-8", errors="replace") as fin, Path(dst).open(
        "w", encoding="utf-8"
    ) as fout:
        for line in fin:
            if line.startswith(">"):
                tokens = line[1:].strip().split()
                ref = tokens[0] if tokens else ""
                qry = tokens[1] if len(tokens) > 1 else ""
                in_block = ref in keep and qry in qmap
                if in_block:
                    tokens[1] = qmap[qry]
                    fout.write(">" + " ".join(tokens) + "\n")
                    n += 1
                continue
            if line.startswith("/") or line.startswith("NUCMER"):
                fout.write(line)
                continue
            if in_block:
                fout.write(line)
    return n


def _normalize_syri_inputs(
    ref: Path,
    query: Path,
    coords: Path,
    delta: Optional[Path],
    work: Path,
) -> Tuple[Path, Path, Path, Optional[Path], Dict[str, str]]:
    """
    SyRI requires identical chromosome IDs and counts on both sides.

    Assemblies often carry suffixed names (``filled_Chr1_RagTag``) and the
    reference may include organelles. Build temporary renamed copies and a
    back-map so the final syri.out uses the original query names again.
    """
    ref_names = _fasta_names(ref)
    qry_names = _fasta_names(query)
    if set(ref_names) == set(qry_names):
        return ref, query, coords, delta, {}

    qmap: Dict[str, str] = {}
    for name in qry_names:
        norm = _norm_chrom(name)
        if not norm or norm not in ref_names:
            return ref, query, coords, delta, {}
        qmap[name] = norm
    back = {norm: name for name, norm in qmap.items()}
    keep = set(qmap.values())

    work.mkdir(parents=True, exist_ok=True)
    ref2 = work / "syri_ref.fa"
    qry2 = work / "syri_qry.fa"
    _rewrite_fasta(ref, ref2, keep_only=keep)
    _rewrite_fasta(query, qry2, mapping=qmap)

    coords2 = work / "syri.coords"
    n_coords = _filter_coords(coords, coords2, keep, qmap)

    delta2 = None
    if delta is not None and Path(delta).is_file():
        delta2 = work / "syri.delta"
        n_blocks = _filter_delta(delta, delta2, keep, qmap)
        print(f"[syri] kept {n_blocks} delta blocks", flush=True)
    print(
        f"[syri] renamed {len(qmap)} query chromosomes, kept {n_coords} alignments",
        flush=True,
    )
    return ref2, qry2, coords2, delta2, back


def _restore_syri_names(syri_dir: Path, back: Dict[str, str]) -> None:
    if not back:
        return
    out = find_syri_out(syri_dir)
    if out:
        # column 6 (index 5) is the query chromosome
        _rewrite_table(out, 5, back)

# SyRI annotation → display
SYRI_COLORS = {
    "SYN": "#69db7c",
    "INV": "#ff6b6b",
    "TRANS": "#fcc419",
    "INVTR": "#ff922b",
    "DUP": "#748ffc",
    "INVDP": "#9775fa",
    "NOTAL": "#adb5bd",
    "CPG": "#66d9e8",
    "CPL": "#3bc9db",
    "TDM": "#e599f7",
    "HDR": "#f783ac",
}


def run_syri(
    ref: Path,
    query: Path,
    out_dir: Path,
    *,
    coords: Optional[Path] = None,
    delta: Optional[Path] = None,
    threads: int = 8,
) -> Optional[Path]:
    """
    Run SyRI if available. Prefers MUMmer coords; falls back to delta when given.
    Returns out_dir on success.
    """
    syri = shutil.which("syri")
    if not syri:
        print("[syri] syri not found — skip", flush=True)
        return None
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    coords_path = Path(coords) if coords and Path(coords).is_file() else None
    delta_path = Path(delta) if delta and Path(delta).is_file() else None
    if coords_path is None:
        print("[syri] no coords — skip (need nucmer coords from show-coords)", flush=True)
        return None

    ref_in, qry_in, coords_in, delta_in, back = _normalize_syri_inputs(
        Path(ref), Path(query), coords_path, delta_path, out_dir / "inputs"
    )

    cmd = script_cmd(syri) + [
        "-c", str(coords_in),
        "-r", str(ref_in),
        "-q", str(qry_in),
        "--dir", str(out_dir),
        # SNP calling needs show-snps on the *original* fasta paths recorded in the
        # delta; AsmLens only visualises structural annotation, so skip it.
        "--nosnp",
        "--nc", str(max(1, min(8, int(threads or 1)))),
    ]
    if delta_in is not None:
        cmd += ["-d", str(delta_in)]

    print("[CMD]", " ".join(cmd), flush=True)
    log = out_dir / "syri.log"
    with log.open("w", encoding="utf-8") as fh:
        proc = subprocess.run(cmd, stdout=fh, stderr=subprocess.STDOUT, text=True, cwd=str(out_dir))
    if proc.returncode != 0:
        print(f"[syri] failed (see {log}) — continue without SyRI", flush=True)
        return None
    _restore_syri_names(out_dir, back)
    print(f"[syri] done → {out_dir}", flush=True)
    return out_dir


def find_syri_out(syri_dir: Path) -> Optional[Path]:
    syri_dir = Path(syri_dir)
    for cand in (
        syri_dir / "syri.out",
        *sorted(syri_dir.glob("*syri.out")),
        *sorted(syri_dir.glob("*.out")),
    ):
        if cand.is_file() and cand.stat().st_size > 0:
            return cand
    return None


def ingest_syri_out(
    syri_dir: Path,
    tracks_dir: Path,
    *,
    genome: str = "query",
) -> Tuple[List[dict], List[dict]]:
    """
    Parse syri.out into per-type BED tracks + problem rows.

    SyRI columns (tab): refChr refStart refEnd ... queryChr queryStart queryEnd ... type parent ...
    Exact layout varies; we detect type column by known tags.
    """
    out = find_syri_out(syri_dir)
    if not out:
        print("[syri] no syri.out to ingest", flush=True)
        return [], []

    tracks_dir = Path(tracks_dir)
    tracks_dir.mkdir(parents=True, exist_ok=True)

    by_type: Dict[str, List[Tuple[str, int, int, str]]] = {}
    problems: List[dict] = []

    with out.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            if not line.strip() or line.startswith("#"):
                continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 11:
                continue
            # Column 11 (index 10) is the annotation type; the unique/parent IDs
            # (SYN1, SYNAL12, ...) sit in the columns before it and must not be
            # mistaken for a type.
            ann = parts[10].strip().upper().replace("SYRI_", "")
            ann = re.sub(r"\d+$", "", ann)
            if ann not in SYRI_PRIMARY_TYPES:
                continue
            try:
                # Common: 0:refChr 1:refStart 2:refEnd 5:qryChr 6:qryStart 7:qryEnd
                ref_c, rs, re_ = parts[0], int(float(parts[1])), int(float(parts[2]))
                q_c, qs, qe = parts[5], int(float(parts[6])), int(float(parts[7]))
            except (ValueError, IndexError):
                continue
            if genome == "ref":
                chrom, s0, e0 = ref_c, min(rs, re_) - 1, max(rs, re_)
                name = f"{ann}_{q_c}:{min(qs, qe)}-{max(qs, qe)}"
            else:
                chrom, s0, e0 = q_c, min(qs, qe) - 1, max(qs, qe)
                name = f"{ann}_{ref_c}:{min(rs, re_)}-{max(rs, re_)}"
            if e0 <= s0:
                continue
            by_type.setdefault(ann, []).append((chrom, s0, e0, name))
            # structural variants as problems (skip pure SYN for problem list density)
            if ann != "SYN":
                problems.append({
                    "chrom": chrom,
                    "start": s0 + 1,
                    "end": e0,
                    "type": f"SYRI_{ann}",
                    "source": "syri",
                    "note": name,
                })

    metas: List[dict] = []
    for ann, rows in sorted(by_type.items()):
        bed = tracks_dir / f"syri_{ann.lower()}_{genome}.bed"
        with bed.open("w", encoding="utf-8") as fout:
            for chrom, s0, e0, name in rows:
                fout.write(f"{chrom}\t{s0}\t{e0}\t{name}\n")
        metas.append({
            "id": f"syri_{ann.lower()}_{genome}",
            "name": f"SyRI {ann}",
            "type": "bed",
            "file": f"tracks/{bed.name}",
            "color": SYRI_COLORS.get(ann, "#868e96"),
            "height": 22,
            "kind": f"SYRI_{ann}",
            "genome": genome,
            # shown as coloured overlay bands in the coverage track, not own rows
            "ui": "overlay",
        })
    print(f"[syri] ingested {sum(len(v) for v in by_type.values())} intervals → {len(metas)} tracks", flush=True)
    return metas, problems


SYRI_PRIMARY_TYPES = {
    "SYN", "INV", "TRANS", "INVTR", "DUP", "INVDP", "NOTAL",
    "CPG", "CPL", "HDR", "TDM",
}


def count_syri_types(syri_dir: Path) -> Dict[str, int]:
    """Count primary annotation types (column 11) in syri.out."""
    out = find_syri_out(Path(syri_dir))
    counts: Dict[str, int] = {}
    if not out:
        return counts
    with out.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            if not line.strip() or line.startswith("#"):
                continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 11:
                continue
            ann = parts[10].strip().upper().replace("SYRI_", "")
            ann = re.sub(r"\d+$", "", ann)
            if ann in SYRI_PRIMARY_TYPES:
                key = ann.lower()
                counts[key] = counts.get(key, 0) + 1
    return counts


def append_problems_tsv(problems_tsv: Path, rows: List[dict]) -> int:
    """
    Append rows to ``problems.tsv`` with the *same* schema as
    ``preprocess.merge_problems``: ``chrom start end length type label``.

    Earlier this used ``chrom start end type source note``, which shifted every
    appended row one column to the left; ``project._parse_problem_row`` then did
    ``int("SYRI_INV")`` on the ``length`` column and silently dropped the row, so
    ``--run-syri`` never reached the desktop problem list.
    """
    problems_tsv = Path(problems_tsv)
    exists = problems_tsv.is_file() and problems_tsv.stat().st_size > 0

    need_newline = False
    if exists:
        try:
            with problems_tsv.open("rb") as fh:
                fh.seek(-1, os.SEEK_END)
                need_newline = fh.read(1) != b"\n"
        except OSError:
            need_newline = False

    cleaned: List[dict] = []
    for r in rows:
        try:
            start = int(r["start"])
            end = int(r["end"])
        except (KeyError, TypeError, ValueError):
            continue
        kind = str(r.get("type") or "REGION")
        length = end - start + 1
        try:
            raw_len = int(r.get("length") or 0)
            if raw_len > 0:
                length = raw_len
        except (TypeError, ValueError):
            pass
        cleaned.append(
            {
                "chrom": r.get("chrom") or "",
                "start": start,
                "end": end,
                "length": length,
                "type": kind,
                "label": r.get("label") or r.get("note") or f"{kind}:{r.get('chrom')}:{start}-{end}",
            }
        )
    if not cleaned:
        return 0

    with problems_tsv.open("a", encoding="utf-8", newline="") as fh:
        if need_newline:
            fh.write("\n")
        w = csv.DictWriter(
            fh,
            fieldnames=["chrom", "start", "end", "length", "type", "label"],
            delimiter="\t",
            lineterminator="\n",
        )
        if not exists:
            w.writeheader()
        for r in cleaned:
            w.writerow(r)
    return len(cleaned)
