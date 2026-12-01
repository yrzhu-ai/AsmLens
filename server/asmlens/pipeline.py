"""
Server-side AsmLens analysis pipeline.

Dual-genome + multi-read coverage → lowcov cross-map → delivery zip.
BAM stays on server (optional keep); desktop gets coordinates only.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import time
import zipfile
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from . import __version__
from .align_genomes import (
    align_minimap2,
    align_nucmer,
    coords_to_intervals,
    paf_to_coords,
    paf_to_intervals,
)
from .craq_ingest import copy_craq_tracks
from .lowcov_map import (
    load_bed_regions,
    map_regions_through_hits,
    status_to_bed,
    summarize_statuses,
    write_map_tsv,
)
from .prepare import prepare_project
from .binpack import write_bins
from .preprocess import (
    depth_to_regions,
    downsample_depth_bedgraph,
    write_bedgraph_levels,
    find_fasta_gaps,
    write_regions_bed,
)
from .project import parse_fai, save_project, write_chrom_sizes
from .qv_ingest import copy_qv_bed, ingest_qv_table
from .genomesyn_hooks import (
    coords_to_synteny_bed,
    paf_to_synteny_bed,
    run_genomesyn2,
    synteny_track_meta,
)
from . import qc_tools
from .syri_hooks import (
    append_problems_tsv,
    count_syri_types,
    ingest_syri_out,
    run_syri,
)


READ_PRESETS = {
    "hifi": "map-hifi",
    "clr": "map-pb",
    "ont": "map-ont",
    "illumina": "sr",
}


@dataclass
class RunConfig:
    query: Path
    threads: int = 8
    out_dir: Path = Path("asmlens_out")
    ref: Optional[Path] = None
    hifi: List[Path] = field(default_factory=list)
    clr: List[Path] = field(default_factory=list)
    ont: List[Path] = field(default_factory=list)
    illumina: List[Path] = field(default_factory=list)
    # Pre-existing alignments (skip remapping when provided)
    query_bam: List[Path] = field(default_factory=list)
    ref_bam: List[Path] = field(default_factory=list)
    name: str = "AsmLens run"
    min_length: int = 100
    low_max_depth: int = 5
    depth_window: int = 1000
    keep_bam: bool = False
    mapq: int = 20
    align_mode: str = "minimap2"  # minimap2 | nucmer
    read_sample: int = 1
    read_min_len: int = 0
    inspector_dir: Optional[Path] = None
    run_syri: bool = False
    run_genomesyn: bool = False
    map_reads_to_ref: bool = True
    craq_dir: Optional[Path] = None
    qv_bed: Optional[Path] = None
    qv_tsv: Optional[Path] = None
    max_qv: float = 30.0
    # ---- external QC plan (see qc_tools.py) ----
    qc_groups: str = qc_tools.DEFAULT_GROUPS
    qc_skip: str = ""
    busco_lineage: str = "embryophyta_odb10"
    merqury_k: int = 21
    clade: str = "plant"
    repeat_species: str = "others"


def which_or_die(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise RuntimeError(
            f"Required command not found: {name}\n"
            f"Install via: conda install -c bioconda {name}\n"
            f"Or re-run install.sh"
        )
    return path


def run_cmd(cmd: Sequence[str], *, log_path: Optional[Path] = None) -> None:
    print("[CMD]", " ".join(str(c) for c in cmd), flush=True)
    if log_path:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("w", encoding="utf-8") as fh:
            proc = subprocess.run(cmd, stdout=fh, stderr=subprocess.STDOUT, text=True)
    else:
        proc = subprocess.run(cmd)
    if proc.returncode != 0:
        raise RuntimeError(f"Command failed ({proc.returncode}): {' '.join(map(str, cmd))}")


def ensure_fai(fasta: Path, threads: int = 4) -> Path:
    fai = Path(str(fasta) + ".fai")
    if fai.is_file() and fai.stat().st_mtime >= Path(fasta).stat().st_mtime:
        return fai
    samtools = which_or_die("samtools")
    run_cmd([samtools, "faidx", str(fasta)])
    return fai


def collect_read_batches(cfg: RunConfig) -> List[tuple[str, List[Path]]]:
    batches: List[tuple[str, List[Path]]] = []
    if cfg.hifi:
        batches.append(("hifi", list(cfg.hifi)))
    if cfg.clr:
        batches.append(("clr", list(cfg.clr)))
    if cfg.ont:
        batches.append(("ont", list(cfg.ont)))
    if cfg.illumina:
        batches.append(("illumina", list(cfg.illumina)))
    return batches


def ensure_bam_index(bam: Path, threads: int = 4) -> Path:
    """
    Ensure ``bam.csi`` (or ``bam.bai``) exists next to *bam*.

    ``.bai`` cannot address coordinates beyond 2^29 bp (~512 Mb), so wheat-scale
    chromosomes fail with ``[E::hts_idx_push] Region … cannot be stored in bai``.
    Always build a CSI index instead; samtools/sambamba both understand it.
    """
    bam = Path(bam)
    bai = Path(str(bam) + ".bai")
    csi = Path(str(bam) + ".csi")
    if csi.is_file() or bai.is_file():
        return bam
    samtools = which_or_die("samtools")
    run_cmd([samtools, "index", "-c", "-@", str(max(1, threads // 2)), str(bam)])
    return bam


def stage_bams(bams: Sequence[Path], out_bam: Path, threads: int) -> Path:
    """
    Reuse existing BAM(s): single file → symlink/copy into work/;
    multiple → samtools merge. Always ensure an index beside *out_bam*.
    """
    resolved = [Path(b).resolve() for b in bams]
    for b in resolved:
        if not b.is_file():
            raise FileNotFoundError(f"BAM not found: {b}")
        ensure_bam_index(b, threads=threads)
    out_bam = Path(out_bam)
    out_bam.parent.mkdir(parents=True, exist_ok=True)
    if len(resolved) == 1:
        src = resolved[0]
        if out_bam.exists() or out_bam.is_symlink():
            out_bam.unlink()
        try:
            out_bam.symlink_to(src)
        except OSError:
            shutil.copy2(src, out_bam)
        # index beside staged path (copy both flavours when present)
        copied_idx = False
        for suf in (".csi", ".bai"):
            src_idx = Path(str(src) + suf)
            dst_idx = Path(str(out_bam) + suf)
            if not src_idx.is_file():
                continue
            if dst_idx.exists() or dst_idx.is_symlink():
                dst_idx.unlink()
            try:
                dst_idx.symlink_to(src_idx)
            except OSError:
                shutil.copy2(src_idx, dst_idx)
            copied_idx = True
        if not copied_idx:
            ensure_bam_index(out_bam, threads=threads)
        return out_bam
    return merge_bams(resolved, out_bam, threads)


def obtain_bam(
    *,
    tag: str,
    target: Path,
    batches: List[tuple[str, List[Path]]],
    existing: Sequence[Path],
    work: Path,
    logs: Path,
    threads: int,
    mapq: int,
) -> Tuple[Path, List[Tuple[str, Path]]]:
    """Prefer pre-existing BAM(s); otherwise map reads → BAM (returns per-type parts)."""
    out = work / f"reads.vs.{tag}.sorted.bam"
    if existing:
        print(f"[run] reuse BAM → {tag}: {', '.join(str(p) for p in existing)}", flush=True)
        return stage_bams(existing, out, threads), []
    if not batches:
        raise ValueError(
            f"No BAM for {tag} and no reads to map. "
            f"Provide --bam/--ref-bam and/or -hifi/-clr/-ont/-Illumina."
        )
    return map_all_read_types(
        target, batches, tag=tag, work=work, logs=logs, threads=threads, mapq=mapq,
    )


def map_reads_to_bam(
    target: Path,
    reads: Sequence[Path],
    *,
    read_type: str,
    threads: int,
    out_bam: Path,
    mapq: int,
    log_dir: Path,
) -> Path:
    minimap2 = which_or_die("minimap2")
    samtools = which_or_die("samtools")
    preset = READ_PRESETS[read_type]
    out_bam = Path(out_bam)
    out_bam.parent.mkdir(parents=True, exist_ok=True)
    tmp_bam = out_bam.with_suffix(".tmp.bam")
    cmd = (
        f"{minimap2} -ax {preset} -t {threads} {target} "
        + " ".join(str(r) for r in reads)
        + f" | {samtools} view -b -q {mapq} -F 0x900 -"
        + f" | {samtools} sort -@ {max(1, threads // 2)} -o {tmp_bam} -"
    )
    print("[CMD]", cmd, flush=True)
    log_path = log_dir / f"map_{out_bam.stem}.log"
    with log_path.open("w", encoding="utf-8") as fh:
        proc = subprocess.run(["bash", "-o", "pipefail", "-c", cmd], stdout=fh, stderr=subprocess.STDOUT, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"Mapping failed ({out_bam.name}); see {log_path}")
    tmp_bam.replace(out_bam)
    ensure_bam_index(out_bam, threads=threads)
    return out_bam


def merge_bams(bams: Sequence[Path], out_bam: Path, threads: int) -> Path:
    samtools = which_or_die("samtools")
    out_bam = Path(out_bam)
    if len(bams) == 1:
        shutil.copy2(bams[0], out_bam)
        copied_idx = False
        for suf in (".csi", ".bai"):
            src_idx = Path(str(bams[0]) + suf)
            if src_idx.is_file():
                shutil.copy2(src_idx, Path(str(out_bam) + suf))
                copied_idx = True
        if not copied_idx:
            ensure_bam_index(out_bam, threads=threads)
        return out_bam
    run_cmd([samtools, "merge", "-@", str(max(1, threads // 2)), "-f", str(out_bam)] + [str(b) for b in bams])
    ensure_bam_index(out_bam, threads=threads)
    return out_bam


def bam_to_depth(bam: Path, depth_path: Path, threads: int) -> Path:
    samtools = which_or_die("samtools")
    depth_path = Path(depth_path)
    cmd = [samtools, "depth", "-a", "-@", str(max(1, threads // 2)), str(bam)]
    print("[CMD]", " ".join(cmd), ">", depth_path, flush=True)
    with depth_path.open("w", encoding="utf-8") as fh:
        proc = subprocess.run(cmd, stdout=fh, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        cmd = [samtools, "depth", "-a", str(bam)]
        with depth_path.open("w", encoding="utf-8") as fh:
            proc = subprocess.run(cmd, stdout=fh, stderr=subprocess.PIPE, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"samtools depth failed: {proc.stderr}")
    return depth_path


def map_all_read_types(
    target: Path,
    batches: List[tuple[str, List[Path]]],
    *,
    tag: str,
    work: Path,
    logs: Path,
    threads: int,
    mapq: int,
) -> Tuple[Path, List[Tuple[str, Path]]]:
    """Map every read type separately, then merge; returns (merged, per-type BAMs)."""
    parts: List[Tuple[str, Path]] = []
    for read_type, reads in batches:
        part = work / f"{tag}.{read_type}.sorted.bam"
        print(f"[run] map {read_type} → {tag}", flush=True)
        map_reads_to_bam(
            target, reads, read_type=read_type, threads=threads,
            out_bam=part, mapq=mapq, log_dir=logs,
        )
        parts.append((read_type, part))
    merged = work / f"reads.vs.{tag}.sorted.bam"
    return merge_bams([p for _, p in parts], merged, threads), parts


READ_TYPE_COLORS = {
    "hifi": "#377eb8",
    "ont": "#ff7f00",
    "clr": "#984ea3",
    "illumina": "#4daf4a",
}


def emit_type_coverage(
    parts: Sequence[Tuple[str, Path]],
    *,
    genome: str,
    chrom_sizes: Dict[str, int],
    tracks_dir: Path,
    work: Path,
    threads: int,
    window: int,
) -> List[dict]:
    """Per-read-type depth bedGraph + track metadata (assembly/reference coverage)."""
    metas: List[dict] = []
    if not parts:
        return metas
    prefix = "query" if genome == "query" else "ref"
    for read_type, bam in parts:
        depth = work / f"coverage.{genome}.{read_type}.depth.txt"
        bedgraph = tracks_dir / f"{prefix}_coverage_{read_type}.bedgraph"
        try:
            bam_to_depth(bam, depth, threads)
            downsample_depth_bedgraph(depth, bedgraph, window=window)
        except Exception as exc:  # noqa: BLE001  (per-type coverage is optional)
            print(f"[run] per-type coverage failed ({genome}/{read_type}): {exc}", flush=True)
            continue
        finally:
            try:
                depth.unlink()
            except OSError:
                pass
        write_bins(bedgraph, tracks_dir.parent / "bins", f"{prefix}_coverage_{read_type}",
                   chrom_sizes, base_level=window)
        levels = [{"level": window, "file": f"tracks/{bedgraph.name}"}]
        levels += write_bedgraph_levels(bedgraph, tracks_dir, bedgraph.stem)
        metas.append(
            {
                "id": f"{prefix}_coverage_{read_type}",
                "name": f"Reads 覆盖 · {read_type.upper()}（{prefix}）",
                "type": "bedgraph",
                "file": f"tracks/{bedgraph.name}",
                "color": READ_TYPE_COLORS.get(read_type, "#377eb8"),
                "height": 110,
                "kind": f"COV_{'Q' if genome == 'query' else 'R'}_{read_type.upper()}",
                "genome": genome,
                "style": "igv_coverage",
                "read_type": read_type,
                "levels": levels,
                "bins": {"index": f"bins/{prefix}_coverage_{read_type}.json"},
            }
        )
    print(f"[run] per-type coverage tracks ({genome}): {[m['read_type'] for m in metas]}", flush=True)
    return metas


ORGANELLE_RE = re.compile(
    r"(?i)^(chr)?(m|mt|c|cp|pt)$|mito|chloro|plastid|organelle"
)


def _is_organelle(name: str) -> bool:
    return bool(ORGANELLE_RE.search(str(name or "")))


def compute_chrom_pairs(hits: Sequence[dict]) -> Dict[str, Dict[str, str]]:
    """Best-overlap query<->reference chromosome pairing from alignment hits.

    Organelle sequences (ChrM/ChrC/...) are skipped: they share spurious
    alignments with nuclear chromosomes and would produce nonsense pairs.
    """
    from collections import defaultdict

    def best(a_key: str, b_key: str) -> Dict[str, str]:
        scores: Dict[Tuple[str, str], int] = defaultdict(int)
        for hit in hits:
            try:
                a, b = str(hit[a_key]), str(hit[b_key])
            except KeyError:
                continue
            if _is_organelle(a) or _is_organelle(b):
                continue
            weight = int(hit.get("alen") or 1)
            scores[(a, b)] += max(0, weight)
        winners: Dict[str, Tuple[str, int]] = {}
        for (a, b), score in scores.items():
            if a not in winners or score > winners[a][1]:
                winners[a] = (b, score)
        return {a: b for a, (b, _score) in winners.items()}

    return {
        "query_to_ref": best("q_chrom", "r_chrom"),
        "ref_to_query": best("r_chrom", "q_chrom"),
    }


def write_manifest(project_dir: Path, cfg: RunConfig, extra: Dict) -> Path:
    manifest = {
        "format": "asmlens-bundle",
        "format_version": 2,
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "name": cfg.name,
        "query": str(cfg.query),
        "ref": str(cfg.ref) if cfg.ref else None,
        "threads": cfg.threads,
        "align_mode": cfg.align_mode,
        "reads": {
            "hifi": [str(p) for p in cfg.hifi],
            "clr": [str(p) for p in cfg.clr],
            "ont": [str(p) for p in cfg.ont],
            "illumina": [str(p) for p in cfg.illumina],
        },
        "bams": {
            "query": [str(p) for p in cfg.query_bam],
            "ref": [str(p) for p in cfg.ref_bam],
        },
        "craq_dir": str(cfg.craq_dir) if cfg.craq_dir else None,
        "qv_bed": str(cfg.qv_bed) if cfg.qv_bed else None,
        "qv_tsv": str(cfg.qv_tsv) if cfg.qv_tsv else None,
        **extra,
    }
    path = project_dir / "bundle.json"
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def pack_delivery(project_dir: Path, zip_path: Path) -> Path:
    project_dir = Path(project_dir)
    zip_path = Path(zip_path)
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    skip_suffixes = {".bam", ".bai", ".fastq", ".fq"}
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for p in project_dir.rglob("*"):
            if not p.is_file():
                continue
            name = p.name.lower()
            if p.suffix.lower() in skip_suffixes:
                continue
            if name.endswith(".depth.txt") or name.endswith(".fastq.gz") or name.endswith(".fq.gz"):
                continue
            rel = p.relative_to(project_dir)
            zf.write(p, arcname=str(Path(project_dir.name) / rel))
    return zip_path


def _append_track(tracks: List[dict], meta: dict) -> None:
    tracks.append(meta)


def run_pipeline(cfg: RunConfig) -> Dict[str, Path]:
    # minimap2 is only required when reads actually need mapping; with
    # --bam/--ref-bam (+ --align-mode nucmer) it must not be mandatory.
    which_or_die("samtools")

    out_dir = Path(cfg.out_dir).resolve()
    work = out_dir / "work"
    project_dir = out_dir / "project"
    tracks_dir = project_dir / "tracks"
    logs = out_dir / "logs"
    for d in (work, project_dir, tracks_dir, logs):
        d.mkdir(parents=True, exist_ok=True)

    query = Path(cfg.query).resolve()
    if not query.is_file():
        raise FileNotFoundError(f"-q genome not found: {query}")
    if cfg.ref is not None:
        cfg.ref = Path(cfg.ref).resolve()
        if not cfg.ref.is_file():
            raise FileNotFoundError(f"-ref not found: {cfg.ref}")

    print(f"[run] query (-q): {query}", flush=True)
    print(f"[run] ref  (-ref): {cfg.ref}", flush=True)
    print(f"[run] out: {out_dir}", flush=True)

    q_fai = ensure_fai(query, threads=cfg.threads)
    q_sizes = parse_fai(q_fai)
    write_chrom_sizes(project_dir / "chrom.sizes", q_sizes)

    batches = collect_read_batches(cfg)
    for _, reads in batches:
        for r in reads:
            if not Path(r).is_file():
                raise FileNotFoundError(f"Read file not found: {r}")
    if not batches and not cfg.query_bam:
        raise ValueError(
            "Provide at least one of: -hifi / -clr / -ont / -Illumina / --bam"
        )

    # ---- 1) reads/BAM → query coverage ----
    q_bam, q_parts = obtain_bam(
        tag="query",
        target=query,
        batches=batches,
        existing=cfg.query_bam,
        work=work,
        logs=logs,
        threads=cfg.threads,
        mapq=cfg.mapq,
    )
    q_depth = work / "coverage.query.depth.txt"
    print("[run] depth on query ...", flush=True)
    bam_to_depth(q_bam, q_depth, cfg.threads)

    prepare_project(
        project_dir,
        fai=q_fai,
        depth=q_depth,
        low_max_depth=cfg.low_max_depth,
        min_length=cfg.min_length,
        depth_window=cfg.depth_window,
        include_coverage_track=True,
        name=cfg.name,
    )
    # rename default tracks for clarity
    for old, new in (
        ("zero_coverage.bed", "query_zero_coverage.bed"),
        ("low_coverage.bed", "query_low_coverage.bed"),
        ("coverage.bedgraph", "query_coverage.bedgraph"),
    ):
        src, dst = tracks_dir / old, tracks_dir / new
        if src.is_file():
            src.replace(dst)

    # multi-resolution levels so whole-chromosome views stay small
    write_bins(tracks_dir / "query_coverage.bedgraph", project_dir / "bins", "query_coverage",
               q_sizes, base_level=cfg.depth_window)
    q_cov_levels = [{"level": cfg.depth_window, "file": "tracks/query_coverage.bedgraph"}]
    q_cov_levels += write_bedgraph_levels(
        tracks_dir / "query_coverage.bedgraph", tracks_dir, "query_coverage"
    )

    # Assembly gaps (N-runs) on query genome
    print("[run] scan assembly gaps (N) on query ...", flush=True)
    q_gaps = find_fasta_gaps(query, min_n=10)
    write_regions_bed(q_gaps, tracks_dir / "query_gaps.bed", name_prefix="gap")
    print(f"[run] query gaps: {len(q_gaps)}", flush=True)

    # Coverage is the primary IGV-like track; low/zero/attr beds are overlays (ui=overlay).
    track_metas: List[dict] = [
        {"id": "query_gaps", "name": "组装 Gap (N)", "type": "bed",
         "file": "tracks/query_gaps.bed", "color": "#2c3e50", "height": 22, "kind": "GAP_Q",
         "genome": "query"},
        {"id": "query_coverage", "name": "Reads 覆盖", "type": "bedgraph",
         "file": "tracks/query_coverage.bedgraph", "color": "#377eb8", "height": 110, "kind": "COV_Q",
         "genome": "query", "style": "igv_coverage", "read_type": "all",
         "levels": q_cov_levels,
         "bins": {"index": "bins/query_coverage.json"}},
        {"id": "query_low_coverage", "name": "覆盖偏低（叠图）", "type": "bed",
         "file": "tracks/query_low_coverage.bed", "color": "#ff7f00", "height": 26, "kind": "LOW_Q",
         "genome": "query", "ui": "overlay"},
        {"id": "query_zero_coverage", "name": "零覆盖（叠图）", "type": "bed",
         "file": "tracks/query_zero_coverage.bed", "color": "#e41a1c", "height": 26, "kind": "ZERO_Q",
         "genome": "query", "ui": "overlay"},
    ]

    # per-read-type coverage (HiFi / ONT / CLR / Illumina), merged track above stays "all"
    track_metas.extend(
        emit_type_coverage(
            q_parts,
            genome="query",
            chrom_sizes=q_sizes,
            tracks_dir=tracks_dir,
            work=work,
            threads=cfg.threads,
            window=cfg.depth_window,
        )
    )

    # ---- 1.5) external QC (all optional, missing tools are skipped) ----
    qc_root = out_dir / "qc"
    qc_logs = logs / "qc"
    qc_steps: List[qc_tools.Step] = []
    qc_sections: Dict[str, Any] = {}
    genome_bp = sum(q_sizes.values())

    qc_groups = qc_tools.resolve_groups(cfg.qc_groups, False)
    qc_enabled = qc_tools.resolve_steps(
        qc_groups,
        cfg.qc_skip,
        has_reference=cfg.ref is not None,
        has_reads=bool(batches),
        have_bam=bool(q_bam),
    )
    # SyRI is part of the default "synteny" group when a reference is given.
    if qc_enabled.get("syri"):
        cfg.run_syri = True
    enabled_names = [name for name, on in qc_enabled.items() if on]
    print(f"[qc] groups: {', '.join(qc_groups) or '—'}", flush=True)
    print(f"[qc] steps : {', '.join(enabled_names) or '—'}", flush=True)

    # coverage totals come from the BEDs we already wrote (no extra depth pass)
    if qc_enabled.get("coverage"):
        cov_metrics = qc_tools.coverage_from_beds(
            tracks_dir / "query_zero_coverage.bed",
            tracks_dir / "query_low_coverage.bed",
            genome_bp,
        )
        cov_metrics["genome_bp"] = genome_bp
        qc_sections["coverage"] = cov_metrics
        qc_steps.append(
            qc_tools.Step(
                name="coverage",
                group="coverage",
                cost="cheap",
                status="ok",
                tool="minimap2 + samtools",
                command="samtools depth -a → depth_to_regions",
                note=f"genome_bp={genome_bp}",
            )
        )

    # contiguity: always available from chrom.sizes, QUAST adds reference metrics
    contiguity: Dict[str, Any] = {"source": "chrom.sizes"}
    contiguity.update(qc_tools.contiguity_from_sizes(q_sizes))
    contiguity.pop("from_chrom_sizes", None)
    if qc_enabled.get("quast"):
        quast_metrics, quast_step = qc_tools.run_quast(
            query,
            qc_root,
            qc_logs,
            threads=cfg.threads,
            reference=cfg.ref,
            large=genome_bp > 100_000_000,
        )
        qc_steps.append(quast_step)
        if quast_metrics:
            contiguity.update(quast_metrics)
            contiguity["source"] = "quast"
    contiguity["gaps"] = len(q_gaps)
    contiguity["gap_bp"] = sum(int(g[3]) for g in q_gaps)
    if "contiguity" in qc_groups:
        qc_sections["contiguity"] = contiguity

    if qc_enabled.get("busco"):
        busco_metrics, busco_step = qc_tools.run_busco(
            query,
            qc_root,
            qc_logs,
            threads=cfg.threads,
            lineage=cfg.busco_lineage,
        )
        qc_steps.append(busco_step)
        if busco_metrics:
            qc_sections["completeness"] = {"busco": busco_metrics}

    if qc_enabled.get("merqury"):
        all_reads = [r for _, reads in batches for r in reads]
        merqury_metrics, merqury_step = qc_tools.run_merqury(
            query,
            all_reads,
            qc_root,
            qc_logs,
            k=cfg.merqury_k,
            threads=cfg.threads,
        )
        qc_steps.append(merqury_step)
        if merqury_metrics:
            qc_sections["accuracy"] = merqury_metrics

    # CRAQ can also be *run* now; --craq-dir still wins (import existing results)
    craq_was_run = False
    if cfg.craq_dir is None and qc_enabled.get("craq"):
        craq_root, craq_step = qc_tools.run_craq(
            query,
            q_bam,
            qc_root,
            qc_logs,
            threads=cfg.threads,
        )
        qc_steps.append(craq_step)
        if craq_root is not None:
            cfg.craq_dir = craq_root
            craq_was_run = True
    if cfg.craq_dir is not None and not craq_was_run and qc_enabled.get("craq"):
        qc_steps.append(
            qc_tools.Step(
                name="craq",
                group="error",
                cost="slow",
                status="ok",
                tool="CRAQ（导入）",
                note=f"--craq-dir {cfg.craq_dir}",
            )
        )

    # repeats (optional, EDTA) — its TE gff3 improves CentroMiner
    te_gff: Optional[Path] = None
    if qc_enabled.get("repeat"):
        te_bg, te_metrics, te_step = qc_tools.run_repeat(
            query,
            tracks_dir,
            qc_root,
            qc_logs,
            threads=cfg.threads,
            species=cfg.repeat_species,
            genome_bp=genome_bp,
        )
        qc_steps.append(te_step)
        if te_metrics:
            qc_sections["repeats"] = te_metrics
            if te_metrics.get("gff3"):
                te_gff = Path(te_metrics["gff3"])
        if te_bg is not None:
            track_metas.append({
                "id": "query_te_density", "name": "重复序列密度 (EDTA)",
                "type": "bedgraph", "file": "tracks/query_te_density.bedgraph",
                "color": "#6d4c41", "height": 80, "kind": "TE_DENSITY",
                "genome": "query", "style": "te_density",
            })

    if qc_enabled.get("telomere"):
        telo_bed, telo_metrics, telo_step = qc_tools.run_telomere(
            query, tracks_dir, qc_root, qc_logs, clade=cfg.clade,
        )
        qc_steps.append(telo_step)
        if telo_metrics:
            qc_sections["telomere"] = telo_metrics
        if telo_bed is not None:
            track_metas.append({
                "id": "query_telomere", "name": "端粒 (quarTeT TeloExplorer)",
                "type": "bed", "file": "tracks/query_telomere.bed",
                "color": "#00897b", "height": 18, "kind": "TELO", "genome": "query",
            })

    if qc_enabled.get("centromere"):
        cen_bed, cen_metrics, cen_step = qc_tools.run_centromere(
            query,
            tracks_dir,
            qc_root,
            qc_logs,
            threads=cfg.threads,
            te_gff=te_gff,
        )
        qc_steps.append(cen_step)
        if cen_metrics:
            qc_sections["centromere"] = cen_metrics
        if cen_bed is not None:
            track_metas.append({
                "id": "query_centromere", "name": "着丝粒候选 (quarTeT CentroMiner)",
                "type": "bed", "file": "tracks/query_centromere.bed",
                "color": "#8e24aa", "height": 22, "kind": "CEN", "genome": "query",
            })

    summary: Dict = {"query_lowcov_status": {}, "query_gap_count": len(q_gaps)}
    hits: List[dict] = []
    ref_chrom_sizes_rel = None
    r_parts: List[Tuple[str, Path]] = []
    r_sizes: Dict[str, int] = {}

    # ---- 2) optional ref branch ----
    if cfg.ref is not None:
        r_fai = ensure_fai(cfg.ref, threads=cfg.threads)
        r_sizes = parse_fai(r_fai)
        write_chrom_sizes(project_dir / "ref.chrom.sizes", r_sizes)
        ref_chrom_sizes_rel = "ref.chrom.sizes"
        (project_dir / "ref_info.txt").write_text(f"ref={cfg.ref}\n", encoding="utf-8")
        try:
            shutil.copy2(str(cfg.ref) + ".fai", project_dir / "ref.fa.fai")
        except OSError:
            pass

        # Reference gaps (N-runs) — for overview comparison vs assembly
        print("[run] scan assembly gaps (N) on ref ...", flush=True)
        r_gaps = find_fasta_gaps(cfg.ref, min_n=10)
        write_regions_bed(r_gaps, tracks_dir / "ref_gaps.bed", name_prefix="ref_gap")
        print(f"[run] ref gaps: {len(r_gaps)}", flush=True)
        track_metas.append({
            "id": "ref_gaps", "name": "参考 Gap (N)", "type": "bed",
            "file": "tracks/ref_gaps.bed", "color": "#2c3e50", "height": 22, "kind": "GAP_R",
            "genome": "ref",
        })
        summary["ref_gap_count"] = len(r_gaps)

        # genome align
        print(f"[run] genome align ({cfg.align_mode}): ref ↔ query ...", flush=True)
        if cfg.align_mode == "nucmer":
            _delta, coords = align_nucmer(cfg.ref, query, work / "ref_vs_query", threads=cfg.threads)
            hits = coords_to_intervals(coords)
            shutil.copy2(coords, project_dir / "ref_vs_query.coords")
        else:
            paf = align_minimap2(cfg.ref, query, work / "ref_vs_query.paf", threads=cfg.threads)
            hits = paf_to_intervals(paf)
            shutil.copy2(paf, project_dir / "ref_vs_query.paf")
            # SyRI needs coords; derive them from the PAF so minimap2 mode gets
            # structural variants too (nucmer is impractical on wheat-scale genomes).
            paf_to_coords(paf, project_dir / "ref_vs_query.coords")
        print(f"[run] synteny hits: {len(hits)}", flush=True)

        # reads/BAM → ref
        if cfg.map_reads_to_ref and (cfg.ref_bam or batches):
            r_bam, r_parts = obtain_bam(
                tag="ref",
                target=cfg.ref,
                batches=batches,
                existing=cfg.ref_bam,
                work=work,
                logs=logs,
                threads=cfg.threads,
                mapq=cfg.mapq,
            )
            r_depth = work / "coverage.ref.depth.txt"
            print("[run] depth on ref ...", flush=True)
            bam_to_depth(r_bam, r_depth, cfg.threads)
            r_zero = depth_to_regions(r_depth, max_depth=0, min_length=cfg.min_length)
            r_low = depth_to_regions(r_depth, max_depth=cfg.low_max_depth, min_length=cfg.min_length)
            write_regions_bed(r_zero, tracks_dir / "ref_zero_coverage.bed", name_prefix="ref_zero")
            write_regions_bed(r_low, tracks_dir / "ref_low_coverage.bed", name_prefix="ref_low")
            from .preprocess import downsample_depth_bedgraph
            downsample_depth_bedgraph(r_depth, tracks_dir / "ref_coverage.bedgraph", window=cfg.depth_window)
            write_bins(tracks_dir / "ref_coverage.bedgraph", project_dir / "bins", "ref_coverage",
                       r_sizes, base_level=cfg.depth_window)
            r_cov_levels = [{"level": cfg.depth_window, "file": "tracks/ref_coverage.bedgraph"}]
            r_cov_levels += write_bedgraph_levels(
                tracks_dir / "ref_coverage.bedgraph", tracks_dir, "ref_coverage"
            )
            track_metas.extend([
                {"id": "ref_coverage", "name": "Reads 覆盖", "type": "bedgraph",
                 "file": "tracks/ref_coverage.bedgraph", "color": "#4daf4a", "height": 110, "kind": "COV_R",
                 "genome": "ref", "style": "igv_coverage", "read_type": "all",
                 "levels": r_cov_levels,
                 "bins": {"index": "bins/ref_coverage.json"}},
                {"id": "ref_low_coverage", "name": "覆盖偏低（叠图）", "type": "bed",
                 "file": "tracks/ref_low_coverage.bed", "color": "#984ea3", "height": 26, "kind": "LOW_R",
                 "genome": "ref", "ui": "overlay"},
                {"id": "ref_zero_coverage", "name": "零覆盖（叠图）", "type": "bed",
                 "file": "tracks/ref_zero_coverage.bed", "color": "#a65628", "height": 26, "kind": "ZERO_R",
                 "genome": "ref", "ui": "overlay"},
            ])
            track_metas.extend(
                emit_type_coverage(
                    r_parts,
                    genome="ref",
                    chrom_sizes=r_sizes,
                    tracks_dir=tracks_dir,
                    work=work,
                    threads=cfg.threads,
                    window=cfg.depth_window,
                )
            )
        else:
            if cfg.map_reads_to_ref and not cfg.ref_bam and not batches:
                print(
                    "[run] skip reads→ref: no --ref-bam and no reads "
                    "(provide --ref-bam / reads, or --no-map-reads-to-ref)",
                    flush=True,
                )
            r_low = []
            write_regions_bed([], tracks_dir / "ref_low_coverage.bed")

        # cross-map lowcov both directions
        q_low_bed = tracks_dir / "query_low_coverage.bed"
        r_low_bed = tracks_dir / "ref_low_coverage.bed"
        q_regions = load_bed_regions(q_low_bed)
        r_regions = load_bed_regions(r_low_bed)

        print("[run] map query-lowcov → ref ...", flush=True)
        q2r = map_regions_through_hits(q_regions, hits, region_is_query=True, other_lowcov=r_regions)
        write_map_tsv(q2r, project_dir / "query_lowcov_map_to_ref.tsv")
        status_to_bed(q2r, tracks_dir / "query_lowcov_attribution.bed")
        summary["query_lowcov_status"] = summarize_statuses(q2r)
        track_metas.append({
            "id": "query_lowcov_attribution",
            "name": "映射归因（叠图）",
            "type": "bed",
            "file": "tracks/query_lowcov_attribution.bed",
            "color": "#e41a1c",
            "height": 28,
            "kind": "ATTR_Q",
            "genome": "query",
            "ui": "overlay",
        })

        print("[run] map ref-lowcov → query ...", flush=True)
        r2q = map_regions_through_hits(r_regions, hits, region_is_query=False, other_lowcov=q_regions)
        write_map_tsv(r2q, project_dir / "ref_lowcov_map_to_query.tsv")
        status_to_bed(r2q, tracks_dir / "ref_lowcov_attribution.bed")
        summary["ref_lowcov_status"] = summarize_statuses(r2q)
        track_metas.append({
            "id": "ref_lowcov_attribution",
            "name": "映射归因（叠图）",
            "type": "bed",
            "file": "tracks/ref_lowcov_attribution.bed",
            "color": "#984ea3",
            "height": 28,
            "kind": "ATTR_R",
            "genome": "ref",
            "ui": "overlay",
        })

        # attribution legend
        (project_dir / "attribution_legend.txt").write_text(
            "both_lowcov: 两边都低覆盖（可能真实难区/共同困难）\n"
            "mapped_not_lowcov: 能映射到对方且对方覆盖正常 → 更像本侧组装问题\n"
            "unmapped: 共线性无法映射（结构变异/独有区/比对丢失）\n",
            encoding="utf-8",
        )

        # Collinearity BED tracks (always from align result when -ref given)
        try:
            if cfg.align_mode == "nucmer":
                coords_path = project_dir / "ref_vs_query.coords"
                if coords_path.is_file():
                    bed_q, nq = coords_to_synteny_bed(
                        coords_path, tracks_dir / "synteny_query.bed", genome="query"
                    )
                    bed_r, nr = coords_to_synteny_bed(
                        coords_path, tracks_dir / "synteny_ref.bed", genome="ref"
                    )
                    print(f"[run] synteny beds: query={nq} ref={nr}", flush=True)
                    track_metas.append(synteny_track_meta("tracks/synteny_query.bed", genome="query", name="共线性 (组装)"))
                    track_metas.append(synteny_track_meta("tracks/synteny_ref.bed", genome="ref", name="共线性 (参考)"))
            else:
                paf_path = project_dir / "ref_vs_query.paf"
                if paf_path.is_file():
                    bed_q, nq = paf_to_synteny_bed(paf_path, tracks_dir / "synteny_query.bed", genome="query")
                    bed_r, nr = paf_to_synteny_bed(paf_path, tracks_dir / "synteny_ref.bed", genome="ref")
                    print(f"[run] synteny beds: query={nq} ref={nr}", flush=True)
                    track_metas.append(synteny_track_meta("tracks/synteny_query.bed", genome="query", name="共线性 (组装)"))
                    track_metas.append(synteny_track_meta("tracks/synteny_ref.bed", genome="ref", name="共线性 (参考)"))
        except Exception as exc:  # noqa: BLE001
            print(f"[run] synteny bed export failed: {exc}", flush=True)

        if cfg.run_genomesyn:
            run_genomesyn2(cfg.ref, query, out_dir / "genomesyn", threads=cfg.threads, align="minimap2")

        if cfg.run_syri:
            coords = project_dir / "ref_vs_query.coords"
            delta = work / "ref_vs_query.f.delta"
            if not delta.is_file():
                delta = work / "ref_vs_query.delta"
            syri_step = qc_tools.Step(
                name="syri",
                group="synteny",
                cost="slow",
                status="skipped",
                tool=qc_tools.tool_path("syri") or "syri",
                command="syri -c coords -r ref -q query",
            )
            started = time.time()
            syri_dir = run_syri(
                cfg.ref,
                query,
                out_dir / "syri",
                coords=coords if coords.is_file() else None,
                delta=delta if delta.is_file() else None,
            )
            syri_step.seconds = time.time() - started
            if syri_dir:
                syri_step.status = "ok"
                syri_step.version = qc_tools.tool_version(qc_tools.tool_path("syri"))
                syri_step.log = str(out_dir / "syri" / "syri.log")
                for g in ("query", "ref"):
                    metas, probs = ingest_syri_out(syri_dir, tracks_dir, genome=g)
                    track_metas.extend(metas)
                    # Only query-side rows go into problems.tsv: the SyRI type codes
                    # carry no genome side, so mixing ref rows in would make the
                    # desktop attribute them to the assembly. Ref side stays a track.
                    if probs and g == "query":
                        n_syri = append_problems_tsv(project_dir / "problems.tsv", probs)
                        print(f"[syri] problems.tsv += {n_syri} rows", flush=True)
                qc_sections["synteny"] = {
                    "syri": count_syri_types(syri_dir),
                    "pairs": len(hits),
                }
            else:
                syri_step.note = "未运行或无结果（需要 nucmer coords / delta，且 PATH 上有 syri）"
            qc_steps.append(syri_step)

    # ---- chromosome pairing + SNP density (variant overview) ----
    chrom_pairs = compute_chrom_pairs(hits) if hits else {}
    if cfg.ref is not None:
        snp_delta = work / "ref_vs_query.f.delta"
        if snp_delta.is_file():
            snp_metrics, snp_step = qc_tools.run_snp_density(
                snp_delta, tracks_dir, window=50_000, threads=cfg.threads,
            )
            qc_steps.append(snp_step)
            if snp_metrics:
                qc_sections["variants"] = snp_metrics
                for axis in ("query", "ref"):
                    track_file = Path(str(snp_metrics.get("tracks", {}).get(axis, "")))
                    if not track_file.is_file() or track_file.stat().st_size == 0:
                        continue
                    track_metas.append({
                        "id": f"{axis}_snp_density",
                        "name": f"SNP 密度（{axis}）",
                        "type": "bedgraph",
                        "file": f"tracks/{track_file.name}",
                        "color": "#c2185b",
                        "height": 70,
                        "kind": "SNP_DENSITY",
                        "genome": axis,
                        "style": "snp_density",
                    })

    # ---- compact read pack: real IGV read ribbons without shipping BAMs ----
    read_pack_manifest = None
    pack_bams: Dict[Tuple[str, str], Path] = {}
    for read_type, bam in q_parts:
        pack_bams[("query", read_type)] = bam
    for read_type, bam in r_parts:
        pack_bams[("ref", read_type)] = bam
    if pack_bams:
        try:
            from .readpack import build_read_pack

            manifest = build_read_pack(
                pack_bams,
                project_dir / "reads",
                {"query": q_sizes, "ref": r_sizes},
                threads=cfg.threads,
                read_sample=cfg.read_sample,
                min_read_len=cfg.read_min_len,
            )
            if manifest.get("files"):
                read_pack_manifest = manifest
        except Exception as exc:  # noqa: BLE001  (read ribbons are optional)
            print(f"[readpack] failed: {exc}", flush=True)

    # ---- Inspector import + CRAQ cross-check (optional) ----
    inspector_summary: Dict[str, Any] = {}
    if cfg.inspector_dir:
        try:
            from .inspector_ingest import ingest_inspector

            craq_tracks = {
                str(meta.get("kind") or "").lower(): project_dir / str(meta.get("file"))
                for meta in track_metas
                if str(meta.get("kind") or "").upper() in ("CRE", "CSE", "CRH", "CSH", "CRAQ_LOWCOV")
            }
            inspector_summary = ingest_inspector(
                Path(cfg.inspector_dir),
                tracks_dir,
                project_dir / "problems.tsv",
                project_dir,
                craq_tracks=craq_tracks,
                min_length=cfg.min_length,
            )
            if inspector_summary.get("tracks"):
                track_metas.extend(inspector_summary["tracks"])
            if inspector_summary.get("status") == "ok":
                qc_sections["inspector"] = {
                    "types": inspector_summary.get("types") or {},
                    "comparison": inspector_summary.get("comparison") or [],
                }
            print(f"[inspector] {inspector_summary.get('status')} "
                  f"{inspector_summary.get('types')}", flush=True)
        except Exception as exc:  # noqa: BLE001
            print(f"[inspector] import failed: {exc}", flush=True)

    # ---- CRAQ / QV optional ingest ----
    if cfg.craq_dir:
        craq_metas, craq_buckets = copy_craq_tracks(Path(cfg.craq_dir), tracks_dir)
        track_metas.extend(craq_metas)
        qc_sections["assembly_errors"] = {
            "craq": {kind.lower(): len(rows) for kind, rows in craq_buckets.items()},
            "source": "run" if craq_was_run else "import",
        }
        if not craq_metas:
            print(f"[qc] CRAQ 目录中没有识别到 bed: {cfg.craq_dir}", flush=True)
    if cfg.qv_bed:
        meta, qv_regions = copy_qv_bed(Path(cfg.qv_bed), tracks_dir)
        track_metas.append(meta)
        qc_sections.setdefault("accuracy", {})["low_qv_regions"] = len(qv_regions)
        qc_sections["accuracy"].setdefault("source", "qv-bed")
    elif cfg.qv_tsv:
        meta, qv_regions = ingest_qv_table(Path(cfg.qv_tsv), tracks_dir, max_qv=cfg.max_qv)
        track_metas.append(meta)
        qc_sections.setdefault("accuracy", {})["low_qv_regions"] = len(qv_regions)
        qc_sections["accuracy"].setdefault("source", "qv-tsv")

    # rewrite project.json with full track list + Chinese-friendly defaults
    project = {
        "name": cfg.name,
        "version": __version__,
        "chrom_sizes": "chrom.sizes",
        "ref_chrom_sizes": ref_chrom_sizes_rel,
        "problems_file": "problems.tsv",
        "tracks": track_metas,
        "tables": {
            "comparison_craq_inspector": "comparison_craq_inspector.tsv" if cfg.inspector_dir else None,
            "query_lowcov_map_to_ref": "query_lowcov_map_to_ref.tsv" if cfg.ref else None,
            "ref_lowcov_map_to_query": "ref_lowcov_map_to_query.tsv" if cfg.ref else None,
        },
        "chrom_pairs": chrom_pairs,
        "read_pack": {"manifest": read_pack_manifest} if read_pack_manifest else {},
        "defaults": {"problem_only": True, "flank_bp": 50000},
        "summary": summary,
        "qc_file": "qc.json",
    }
    save_project(project_dir, project)
    (project_dir / "summary.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    qc_payload = qc_tools.build_qc(
        assembly=str(query),
        reference=str(cfg.ref) if cfg.ref is not None else None,
        steps=qc_steps,
        sections=qc_sections,
    )
    qc_path = qc_tools.write_qc(project_dir, qc_payload)
    print(f"[qc] report → {qc_path}", flush=True)
    qc_tools.print_summary(qc_payload)

    write_manifest(project_dir, cfg, extra={
        "project_dir": str(project_dir),
        "summary": summary,
        "params": {
            "min_length": cfg.min_length,
            "low_max_depth": cfg.low_max_depth,
            "depth_window": cfg.depth_window,
            "mapq": cfg.mapq,
            "qc_groups": cfg.qc_groups,
            "qc_skip": cfg.qc_skip,
            "run_syri": cfg.run_syri,
            "run_repeat": "repeat" in (cfg.qc_groups or ""),
            "align_mode": cfg.align_mode,
        },
    })

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    zip_path = out_dir / f"asmlens_bundle_{stamp}.zip"
    print(f"[run] packing delivery → {zip_path}", flush=True)
    pack_delivery(project_dir, zip_path)
    (out_dir / "LATEST_BUNDLE.txt").write_text(str(zip_path) + "\n", encoding="utf-8")

    if not cfg.keep_bam:
        for p in (
            list(work.glob("*.bam"))
            + list(work.glob("*.bai"))
            + list(work.glob("*.csi"))
        ):
            try:
                p.unlink()
            except OSError:
                pass

    print("[run] DONE", flush=True)
    print(f"[run] project : {project_dir}", flush=True)
    print(f"[run] bundle  : {zip_path}", flush=True)
    if summary:
        print(f"[run] summary : {json.dumps(summary, ensure_ascii=False)}", flush=True)
    return {"out_dir": out_dir, "project": project_dir, "bundle": zip_path}
