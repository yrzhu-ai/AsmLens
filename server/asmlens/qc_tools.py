"""
Best-effort runners/parsers for external assembly-QC tools.

Design rules
------------
* Every step is **optional**: a missing binary or a crashed tool is reported as
  ``skipped`` / ``failed`` in ``qc.json`` and the pipeline keeps going.
* Steps are grouped by the question they answer (see ``GROUP_STEPS``); the CLI
  selects groups with ``--qc`` and removes single steps with ``--skip``.
* Only **coordinate** results become tracks (BED / bedGraph). Scalar results go
  into ``qc.json`` and are rendered by the desktop "质量概览" card.
* Heavy steps (CRAQ, SyRI, quarTeT, EDTA) are marked ``slow`` so the plan can be
  reviewed with ``--qc-plan`` before committing hours of compute.

Tool command lines were taken from each project's documentation:
  QUAST      quast.py -o DIR -t N --large [-r ref] asm.fa
  BUSCO      busco -i asm.fa -m genome -l LINEAGE -c N -o NAME
  Merqury    meryl k=K count output reads.meryl reads...  +  merqury.sh db asm prefix
  CRAQ       craq -g asm.fa -sms SMS.bam [-ngs NGS.bam] -t N -D DIR
  quarTeT    quartet TeloExplorer -i asm.fa -c plant -m 100 -p PREFIX --noplot
             quartet CentroMiner -i asm.fa -t N -p PREFIX [--TE te.gff3] --noplot
  EDTA       EDTA.pl --genome asm.fa --species NAME --anno 1 --threads N
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

# --------------------------------------------------------------------------- #
# plan / groups
# --------------------------------------------------------------------------- #

GROUP_STEPS: Dict[str, List[str]] = {
    "coverage": ["coverage"],
    "contiguity": ["quast"],
    "completeness": ["busco"],
    "accuracy": ["merqury"],
    "error": ["craq"],
    "synteny": ["syri"],
    "centromere": ["telomere", "centromere"],
    "repeat": ["repeat"],
}

DEFAULT_GROUPS = "coverage,contiguity,completeness,accuracy,error,synteny,centromere"

STEP_GROUP: Dict[str, str] = {
    step: group for group, steps in GROUP_STEPS.items() for step in steps
}

STEP_COST: Dict[str, str] = {
    "coverage": "cheap",
    "quast": "medium",
    "busco": "medium",
    "merqury": "medium",
    "craq": "slow",
    "syri": "slow",
    "telomere": "medium",
    "centromere": "slow",
    "repeat": "slow",
}

# step -> candidate executables (first hit wins)
STEP_TOOLS: Dict[str, Tuple[str, ...]] = {
    "coverage": ("samtools",),
    "quast": ("quast.py", "quast"),
    "busco": ("busco",),
    "merqury": ("merqury.sh", "merqury"),
    "craq": ("craq",),
    "syri": ("syri",),
    "telomere": ("quartet", "quarTeT"),
    "centromere": ("quartet", "quarTeT"),
    "repeat": ("EDTA.pl", "EDTA"),
}

STEP_LABEL_ZH: Dict[str, str] = {
    "coverage": "reads 覆盖",
    "quast": "连续性统计（QUAST）",
    "busco": "完整性（BUSCO）",
    "merqury": "碱基准确性 QV（Merqury）",
    "craq": "组装错误（CRAQ）",
    "syri": "结构变异（SyRI）",
    "telomere": "端粒（quarTeT）",
    "centromere": "着丝粒候选（quarTeT）",
    "repeat": "重复序列（EDTA）",
}


def parse_csv(value: Optional[str]) -> List[str]:
    if not value:
        return []
    return [v.strip() for v in str(value).split(",") if v.strip()]


def resolve_groups(qc_value: Optional[str], include_repeat: bool) -> List[str]:
    """Return the enabled group names (``--qc`` + ``--repeat``)."""
    raw = parse_csv(qc_value)
    if not raw:
        raw = parse_csv(DEFAULT_GROUPS)
    if any(g.lower() == "all" for g in raw):
        groups = list(GROUP_STEPS)
    elif any(g.lower() == "none" for g in raw):
        groups = []
    else:
        groups = [g for g in raw if g in GROUP_STEPS]
    if include_repeat and "repeat" not in groups:
        groups.append("repeat")
    # keep declaration order for a stable plan
    order = list(GROUP_STEPS)
    return [g for g in order if g in groups]


def resolve_steps(
    groups: Sequence[str],
    skip: Optional[str],
    *,
    has_reference: bool,
    has_reads: bool,
    have_bam: bool,
) -> Dict[str, bool]:
    """step -> enabled?  (data prerequisites folded in)"""
    skip_set = {s.lower() for s in parse_csv(skip)}
    enabled: Dict[str, bool] = {step: False for step in STEP_GROUP}
    for step, group in STEP_GROUP.items():
        if group not in groups:
            continue
        name = step.lower()
        if name in skip_set or group in skip_set:
            continue
        if step == "syri" and not has_reference:
            continue
        if step == "craq" and not (have_bam or has_reads):
            # CRAQ can consume the BAM the pipeline builds from reads, so reads
            # alone are enough to schedule it.
            continue
        if step == "merqury" and not has_reads:
            continue
        enabled[step] = True
    # coverage is the pipeline core; always available
    if "coverage" in groups and "coverage" not in skip_set:
        enabled["coverage"] = True
    return enabled


def tool_path(step: str) -> Optional[str]:
    for name in STEP_TOOLS.get(step, ()):
        found = shutil.which(name)
        if found:
            return found
    if step == "merqury":
        env = os.environ.get("MERQURY")
        if env:
            cand = Path(env) / "merqury.sh"
            if cand.is_file():
                return str(cand)
    return None


def availability() -> Dict[str, Optional[str]]:
    return {step: tool_path(step) for step in STEP_GROUP}


def plan_rows(enabled: Dict[str, bool], tools: Dict[str, Optional[str]]) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for step, group in STEP_GROUP.items():
        rows.append(
            {
                "step": step,
                "group": group,
                "label": STEP_LABEL_ZH.get(step, step),
                "cost": STEP_COST.get(step, "medium"),
                "tool": tools.get(step),
                "enabled": bool(enabled.get(step)),
            }
        )
    return rows


def format_plan(rows: Sequence[Dict[str, Any]]) -> str:
    lines = ["[qc] 检测计划（--qc / --skip / --repeat 控制）", ""]
    lines.append(f"  {'组':<12}{'步骤':<22}{'开销':<8}{'工具':<14}状态")
    lines.append("  " + "-" * 78)
    for r in rows:
        tool = Path(r["tool"]).name if r["tool"] else "—"
        if not r["enabled"]:
            status = "关闭"
        elif r["tool"]:
            status = "将运行"
        else:
            status = "跳过（未安装）"
        lines.append(
            f"  {r['group']:<12}{r['label']:<22}{r['cost']:<8}{tool:<14}{status}"
        )
    if not any(r["enabled"] for r in rows):
        lines.append("  （没有任何步骤被启用）")
    return "\n".join(lines)


# --------------------------------------------------------------------------- #
# step bookkeeping
# --------------------------------------------------------------------------- #


@dataclass
class Step:
    name: str
    group: str
    cost: str = "medium"
    status: str = "pending"  # ok | skipped | failed
    tool: str = ""
    version: Optional[str] = None
    command: Optional[str] = None
    log: Optional[str] = None
    seconds: float = 0.0
    note: str = ""
    error: Optional[str] = None

    def as_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "group": self.group,
            "cost": self.cost,
            "status": self.status,
            "tool": self.tool,
            "version": self.version,
            "command": self.command,
            "log": self.log,
            "seconds": round(self.seconds, 1),
            "note": self.note,
            "error": self.error,
        }


def _step(name: str) -> Step:
    return Step(name=name, group=STEP_GROUP.get(name, ""), cost=STEP_COST.get(name, "medium"))


def _skip(step: Step, why: str) -> Step:
    step.status = "skipped"
    step.note = why
    print(f"[qc] skip {step.name}: {why}", flush=True)
    return step


def _fail(step: Step, exc: Any) -> Step:
    step.status = "failed"
    step.error = str(exc)[:2000]
    print(f"[qc] FAIL {step.name}: {exc}", flush=True)
    return step


def tool_version(exe: Optional[str], timeout: int = 12) -> Optional[str]:
    """Best-effort version string; never raises."""
    if not exe:
        return None
    for flag in ("--version", "-version", "-V"):
        try:
            proc = subprocess.run(
                script_cmd(exe) + [flag],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=timeout,
            )
        except Exception:  # noqa: BLE001  (missing binary / timeout / permission)
            continue
        text = (proc.stdout or "").strip()
        if not text:
            continue
        first = text.splitlines()[0].strip()
        if len(first) > 120:
            first = first[:120]
        if first and not first.startswith("Usage"):
            return first
    return None


def script_cmd(exe: str) -> List[str]:
    """
    argv prefix for a console script.

    Conda-installed scripts often start with ``#!/usr/bin/env python``; when
    AsmLens runs from a *different* activated env that shebang resolves to the
    wrong interpreter (e.g. QUAST "No module named quast_libs", SyRI "No module
    named syri"). Use the interpreter that sits next to the script instead.
    """
    path = Path(exe)
    try:
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            first = fh.readline(240)
    except OSError:
        return [exe]
    if not first.startswith("#!") or "python" not in first:
        return [exe]
    if "/usr/bin/env" not in first:
        return [exe]
    for name in ("python3", "python"):
        cand = path.parent / name
        if cand.is_file():
            return [str(cand), str(path)]
    return [exe]


def merqury_home(exe: str) -> Optional[Path]:
    """Locate ``$MERQURY`` (share/merqury) for a merqury.sh in a conda env."""
    path = Path(exe)
    candidates = [path.parent.parent / "share" / "merqury"]
    prefix = os.environ.get("CONDA_PREFIX")
    if prefix:
        candidates.append(Path(prefix) / "share" / "merqury")
    for cand in candidates:
        if (cand / "util" / "util.sh").is_file():
            return cand
    return None


def run_cmd(
    cmd: Sequence[str],
    *,
    cwd: Optional[Path] = None,
    log_path: Optional[Path] = None,
    env: Optional[Dict[str, str]] = None,
    timeout: Optional[int] = None,
) -> Tuple[int, str]:
    """Run a command, tee output to *log_path*, return (returncode, tail)."""
    printable = " ".join(str(c) for c in cmd)
    print(f"[qc] $ {printable}", flush=True)
    run_env = dict(os.environ)
    if env:
        run_env.update(env)
    tail = ""
    if log_path is not None:
        log_path = Path(log_path)
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("w", encoding="utf-8") as fh:
            fh.write(f"# {printable}\n# cwd={cwd}\n")
            fh.flush()
            try:
                proc = subprocess.run(
                    list(cmd),
                    cwd=str(cwd) if cwd else None,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    env=run_env,
                    timeout=timeout,
                )
            except subprocess.TimeoutExpired:
                fh.write("\n# TIMEOUT\n")
                return 124, "timed out"
            fh.write(proc.stdout or "")
            tail = (proc.stdout or "")[-4000:]
        return proc.returncode, tail
    try:
        proc = subprocess.run(
            list(cmd),
            cwd=str(cwd) if cwd else None,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            env=run_env,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return 124, "timed out"
    return proc.returncode, (proc.stdout or "")[-4000:]


# --------------------------------------------------------------------------- #
# parsers
# --------------------------------------------------------------------------- #

NUM_RE = re.compile(r"-?\d+(?:[.,]\d+)?")


def _num(value: Any) -> Optional[float]:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("%", "")
    if not text or text in ("-", "—", "N/A", "NA"):
        return None
    try:
        return float(text)
    except ValueError:
        m = NUM_RE.search(text)
        if not m:
            return None
        try:
            return float(m.group(0).replace(",", ""))
        except ValueError:
            return None


QUAST_KEYS: Dict[str, str] = {
    "# contigs": "contigs",
    "Total length": "total_bp",
    "Largest contig": "largest_bp",
    "GC (%)": "gc_pct",
    "N50": "n50",
    "N90": "n90",
    "auN": "auN",
    "L50": "l50",
    "# N's per 100 kbp": "ns_per_100kbp",
    "Genome fraction (%)": "genome_fraction_pct",
    "Duplication ratio": "duplication_ratio",
    "# misassemblies": "misassemblies",
    "# misassembled contigs": "misassembled_contigs",
    "Misassembled contigs length": "misassembled_bp",
    "# local misassemblies": "local_misassemblies",
    "# mismatches per 100 kbp": "mismatches_per_100kbp",
    "# indels per 100 kbp": "indels_per_100kbp",
    "NGA50": "nga50",
    "NG50": "ng50",
    "LG50": "lg50",
}


QUAST_INT_KEYS = {
    "contigs", "total_bp", "largest_bp", "n50", "n90", "l50", "ng50", "nga50", "lg50",
    "misassemblies", "misassembled_contigs", "misassembled_bp", "local_misassemblies",
}


def parse_quast_report(path: Path) -> Dict[str, Any]:
    """QUAST report.tsv -> normalised dict (unknown rows kept under quast_raw)."""
    out: Dict[str, Any] = {}
    raw: Dict[str, Any] = {}
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()
    except OSError:
        return out
    for line in lines:
        parts = line.split("\t")
        if len(parts) < 2:
            continue
        key = parts[0].strip()
        value = parts[1].strip()
        if not key or key == "Assembly":
            continue
        raw[key] = value
        mapped = QUAST_KEYS.get(key)
        if not mapped:
            continue
        num = _num(value)
        if num is not None and mapped in QUAST_INT_KEYS:
            num = int(round(num))
        out[mapped] = num if num is not None else value
    if raw:
        out["quast_raw_keys"] = len(raw)
    return out


BUSCO_RE = re.compile(
    r"C:([\d.]+)%\[S:([\d.]+)%,D:([\d.]+)%\],F:([\d.]+)%,M:([\d.]+)%,n:(\d+)"
)


def parse_busco_summary(path: Path) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    try:
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return out
    m = BUSCO_RE.search(text)
    if m:
        out["complete"] = float(m.group(1))
        out["single"] = float(m.group(2))
        out["duplicated"] = float(m.group(3))
        out["fragmented"] = float(m.group(4))
        out["missing"] = float(m.group(5))
        out["n"] = int(m.group(6))
    lin = re.search(r"lineage dataset is:\s*(\S+)", text)
    if lin:
        out["lineage"] = lin.group(1)
    mode = re.search(r"BUSCO was run in mode:\s*(\S+)", text)
    if mode:
        out["mode"] = mode.group(1)
    return out


def parse_merqury(work_dir: Path, prefix: str) -> Dict[str, Any]:
    """
    Parse merqury outputs.

    ``<prefix>.qv``                  : asm  errors  bases  QV  error_rate
    ``<prefix>.completeness.stats``  : asm  group  found  total  pct
    """
    out: Dict[str, Any] = {}
    qv_file = Path(work_dir) / f"{prefix}.qv"
    if qv_file.is_file():
        try:
            lines = qv_file.read_text(encoding="utf-8").splitlines()
        except OSError:
            lines = []
        for line in lines:
            parts = line.split()
            if len(parts) >= 4:
                qv = _num(parts[3])
            elif len(parts) == 1:
                qv = _num(parts[0])
            else:
                qv = None
            if qv is not None and 0 < qv < 1000:
                out["qv"] = round(qv, 2)
                break
    comp = Path(work_dir) / f"{prefix}.completeness.stats"
    if comp.is_file():
        try:
            lines = comp.read_text(encoding="utf-8").splitlines()
        except OSError:
            lines = []
        for line in lines:
            parts = line.split()
            if len(parts) >= 5:
                found, total, pct = _num(parts[2]), _num(parts[3]), _num(parts[4])
            elif len(parts) >= 4:
                found, total, pct = _num(parts[1]), _num(parts[2]), _num(parts[3])
            else:
                continue
            if pct is None:
                continue
            out["kmer_completeness"] = round(pct, 2)
            out["kmer_found"] = found
            out["kmer_total"] = total
            break
    return out


def parse_telo_info(path: Path) -> Tuple[List[Tuple[str, int, int, str]], Dict[str, Any]]:
    """
    quarTeT TeloExplorer ``<prefix>.telo.info``:

        # Telomere repeat monomer: TTTAGGG
        # Both telomere found: 20
        # Chrid  chrlen  status  leftnum  leftdirection  rightnum  rightdirection
        Chr01  566000000  both  2500  +  1800  +
    """
    rows: List[Tuple[str, int, int, str]] = []
    metrics: Dict[str, Any] = {}
    try:
        lines = Path(path).read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return rows, metrics
    monomer = ""
    for line in lines:
        if not line.strip():
            continue
        if line.startswith("#"):
            m = re.search(r"monomer:\s*([ACGTacgtNn]+)", line)
            if m:
                monomer = m.group(1).upper()
            for key, name in (
                ("Both telomere found", "both"),
                ("Only one telomere found", "one_side"),
                ("No telomere found", "none"),
            ):
                if key in line:
                    num = _num(line.split(":")[-1])
                    if num is not None:
                        metrics[name] = int(num)
            continue
        parts = line.split("\t")
        if len(parts) < 7:
            parts = line.split()
        if len(parts) < 7:
            continue
        chrom = parts[0]
        try:
            chrom_len = int(float(parts[1]))
            left_num = int(float(parts[3]))
            right_num = int(float(parts[5]))
        except (ValueError, IndexError):
            continue
        unit = max(1, len(monomer) or 7)
        if left_num > 0:
            rows.append((chrom, 0, min(chrom_len, left_num * unit), f"telomere_L_{left_num}x"))
        if right_num > 0:
            start = max(0, chrom_len - right_num * unit)
            rows.append((chrom, start, chrom_len, f"telomere_R_{right_num}x"))
    metrics["monomer"] = monomer or None
    metrics["ends"] = len(rows)
    metrics["chromosomes"] = len({r[0] for r in rows})
    return rows, metrics


def parse_centromere_candidates(candidates_dir: Path) -> Tuple[List[Tuple[str, int, int, str]], Dict[str, Any]]:
    """
    quarTeT CentroMiner ``Candidates/<prefix>.<chr>.candidate``:

        # Chr  start  end  length  TRlength  TRcoverage
        #    subTR  period  subTRlength  subTRcoverage  pattern
        Chr01  12000000  13500000  1500001  1200000  80.0%
        <tab>TR_00001 ...

    Candidates are sorted by TRcoverage (best first); we take the top one per
    chromosome because quarTeT recommends manual voting.
    """
    rows: List[Tuple[str, int, int, str]] = []
    metrics: Dict[str, Any] = {"files": 0, "candidates_total": 0, "picked": 0}
    cand_dir = Path(candidates_dir)
    if not cand_dir.is_dir():
        return rows, metrics
    for path in sorted(cand_dir.glob("*.candidate")):
        metrics["files"] = int(metrics["files"]) + 1
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        picked = False
        for line in lines:
            if not line.strip() or line.startswith("#") or line.startswith("\t"):
                continue
            parts = line.split("\t")
            if len(parts) < 3:
                parts = line.split()
            if len(parts) < 3:
                continue
            try:
                chrom = parts[0]
                start = int(float(parts[1]))
                end = int(float(parts[2]))
            except ValueError:
                continue
            if end <= start:
                continue
            metrics["candidates_total"] = int(metrics["candidates_total"]) + 1
            if picked:
                continue
            cov = parts[5].strip() if len(parts) > 5 else ""
            rows.append((chrom, start - 1, end, f"centromere_candidate_{cov}".strip("_")))
            metrics["picked"] = int(metrics["picked"]) + 1
            picked = True
    return rows, metrics


TE_CLASS_RE = re.compile(r"(?:Classification|Name)=([^;]+)")


def summarize_te_gff3(
    gff3: Path,
    out_bg: Path,
    *,
    window: int = 100_000,
    genome_bp: int = 0,
) -> Dict[str, Any]:
    """TE GFF3 -> windowed coverage fraction bedGraph + summary metrics."""
    window = max(1000, int(window or 100_000))
    covered: Dict[str, Dict[int, int]] = {}
    classes: Dict[str, int] = {}
    te_bp = 0
    n = 0
    try:
        fh = Path(gff3).open(encoding="utf-8", errors="replace")
    except OSError:
        return {"te_features": 0}
    with fh:
        for line in fh:
            if not line.strip() or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) < 5:
                continue
            try:
                start = int(parts[3]) - 1
                end = int(parts[4])
            except ValueError:
                continue
            if end <= start:
                continue
            chrom = parts[0]
            n += 1
            te_bp += end - start
            attrs = parts[8] if len(parts) > 8 else ""
            m = TE_CLASS_RE.search(attrs)
            if m:
                cls = m.group(1).strip().split("/")[0].strip()
            else:
                cls = parts[2].strip() or "TE"
            classes[cls] = classes.get(cls, 0) + (end - start)
            wins = covered.setdefault(chrom, {})
            w0 = start // window
            w1 = (end - 1) // window
            for w in range(w0, w1 + 1):
                left = max(start, w * window)
                right = min(end, (w + 1) * window)
                if right > left:
                    wins[w] = wins.get(w, 0) + (right - left)
    out_bg = Path(out_bg)
    out_bg.parent.mkdir(parents=True, exist_ok=True)
    with out_bg.open("w", encoding="utf-8") as fh:
        for chrom in covered:
            wins = covered[chrom]
            for w in sorted(wins):
                frac = min(1.0, wins[w] / float(window))
                if frac <= 0:
                    continue
                fh.write(f"{chrom}\t{w * window}\t{(w + 1) * window}\t{frac:.4f}\n")
    top = sorted(classes.items(), key=lambda kv: kv[1], reverse=True)[:8]
    metrics: Dict[str, Any] = {
        "te_features": n,
        "te_bp": te_bp,
        "te_pct": round(te_bp * 100.0 / genome_bp, 2) if genome_bp > 0 else None,
        "window": window,
        "classes": [{"name": k, "bp": v} for k, v in top],
    }
    return metrics


def contiguity_from_sizes(sizes: Dict[str, int]) -> Dict[str, Any]:
    """N50/L50/auN/总长/contig 数 —— 无 QUAST 时的兜底。"""
    lengths = sorted((int(v) for v in sizes.values() if int(v) > 0), reverse=True)
    total = sum(lengths)
    if not lengths:
        return {"contigs": 0, "total_bp": 0}
    cum = 0
    n50 = l50 = 0
    for i, length in enumerate(lengths, 1):
        cum += length
        if cum >= total / 2:
            n50, l50 = length, i
            break
    aun = sum(l * l for l in lengths) / total if total else 0
    return {
        "contigs": len(lengths),
        "total_bp": total,
        "largest_bp": lengths[0],
        "n50": n50,
        "l50": l50,
        "auN": round(aun, 1),
        "from_chrom_sizes": True,
    }


def coverage_from_beds(
    zero_bed: Optional[Path],
    low_bed: Optional[Path],
    genome_bp: int,
) -> Dict[str, Any]:
    """Zero/low coverage totals from the BEDs we already wrote (no extra pass)."""
    out: Dict[str, Any] = {}
    for label, path in (("zero", zero_bed), ("low", low_bed)):
        if not path or not Path(path).is_file():
            continue
        bp = 0
        try:
            with Path(path).open(encoding="utf-8") as fh:
                for line in fh:
                    if not line.strip() or line.startswith(("#", "track", "browser")):
                        continue
                    parts = line.split("\t")
                    if len(parts) < 3:
                        continue
                    try:
                        bp += max(0, int(parts[2]) - int(parts[1]))
                    except ValueError:
                        continue
        except OSError:
            continue
        out[f"{label}_bp"] = bp
        if genome_bp > 0:
            out[f"{label}_pct"] = round(bp * 100.0 / genome_bp, 3)
    return out


# --------------------------------------------------------------------------- #
# runners
# --------------------------------------------------------------------------- #


def run_quast(
    assembly: Path,
    qc_root: Path,
    logs: Path,
    *,
    threads: int = 8,
    reference: Optional[Path] = None,
    large: bool = True,
    min_contig: int = 500,
) -> Tuple[Optional[Dict[str, Any]], Step]:
    step = _step("quast")
    exe = tool_path("quast")
    if not exe:
        return None, _skip(step, "未找到 quast.py（conda install -c bioconda quast）")
    out_dir = Path(qc_root) / "quast"
    out_dir.mkdir(parents=True, exist_ok=True)
    cmd: List[str] = script_cmd(exe) + ["-o", str(out_dir), "-t", str(threads)]
    if large:
        cmd.append("--large")
    if min_contig:
        cmd += ["--min-contig", str(min_contig)]
    if reference is not None:
        cmd += ["-r", str(reference)]
    cmd.append(str(assembly))
    step.tool = exe
    step.command = " ".join(cmd)
    started = time.time()
    code, tail = run_cmd(cmd, log_path=Path(logs) / "quast.log")
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "quast.log")
    report = out_dir / "report.tsv"
    if code != 0:
        step.status = "failed"
        step.error = tail[-800:] or f"exit {code}"
        return None, step
    if not report.is_file():
        step.status = "failed"
        step.error = "report.tsv 未生成"
        return None, step
    metrics = parse_quast_report(report)
    step.status = "ok"
    step.version = tool_version(exe)
    return metrics or None, step


def run_busco(
    assembly: Path,
    qc_root: Path,
    logs: Path,
    *,
    threads: int = 8,
    lineage: str = "embryophyta_odb10",
    mode: str = "genome",
) -> Tuple[Optional[Dict[str, Any]], Step]:
    step = _step("busco")
    exe = tool_path("busco")
    if not exe:
        return None, _skip(step, "未找到 busco（conda install -c bioconda busco）")
    work = Path(qc_root) / "busco"
    work.mkdir(parents=True, exist_ok=True)
    name = "asmlens_busco"
    cmd = script_cmd(exe) + [
        "-i", str(Path(assembly).resolve()),
        "-o", name,
        "-m", mode,
        "-l", lineage,
        "-c", str(max(1, threads)),
    ]
    step.tool = exe
    step.command = " ".join(cmd)
    started = time.time()
    code, tail = run_cmd(cmd, cwd=work, log_path=Path(logs) / "busco.log")
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "busco.log")
    summaries = sorted(work.rglob("short_summary*.txt"))
    if not summaries:
        if code != 0:
            step.status = "failed"
            step.error = tail[-800:] or f"exit {code}"
        else:
            step.status = "failed"
            step.error = "未找到 short_summary*.txt"
        return None, step
    metrics = parse_busco_summary(summaries[-1])
    if not metrics:
        step.status = "failed"
        step.error = "BUSCO 摘要无法解析"
        return None, step
    metrics["lineage"] = metrics.get("lineage") or lineage
    step.status = "ok"
    step.version = tool_version(exe)
    return metrics, step


def run_merqury(
    assembly: Path,
    reads: Sequence[Path],
    qc_root: Path,
    logs: Path,
    *,
    k: int = 21,
    threads: int = 8,
) -> Tuple[Optional[Dict[str, Any]], Step]:
    step = _step("merqury")
    if not reads:
        return None, _skip(step, "没有 reads（QV 需要原始读段建 k-mer 库）")
    merqury = tool_path("merqury")
    meryl = shutil.which("meryl")
    if not merqury:
        return None, _skip(step, "未找到 merqury.sh（或设置 $MERQURY）")
    if not meryl:
        return None, _skip(step, "未找到 meryl（Merqury 依赖 meryl 建库）")
    work = Path(qc_root) / "merqury"
    work.mkdir(parents=True, exist_ok=True)
    prefix = "asmlens"
    db = work / f"{prefix}.meryl"
    spread = merqury_home(merqury)
    env = {"MERQURY": str(spread)} if spread else None
    step.tool = merqury
    started = time.time()
    if not db.is_dir():
        cmd = [meryl, f"k={int(k)}", "count", "output", str(db)] + [str(Path(r).resolve()) for r in reads]
        code, tail = run_cmd(cmd, cwd=work, log_path=Path(logs) / "meryl.log", env=env)
        if code != 0:
            step.seconds = time.time() - started
            step.status = "failed"
            step.error = tail[-800:] or f"meryl exit {code}"
            step.log = str(Path(logs) / "meryl.log")
            return None, step
    cmd = [merqury, str(db), str(Path(assembly).resolve()), prefix]
    step.command = " ".join(cmd)
    code, tail = run_cmd(cmd, cwd=work, log_path=Path(logs) / "merqury.log", env=env)
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "merqury.log")
    metrics = parse_merqury(work, prefix)
    if not metrics:
        step.status = "failed"
        step.error = (tail[-800:] or f"exit {code}") + " / 未找到 .qv 或 .completeness.stats"
        return None, step
    metrics["k"] = int(k)
    step.status = "ok"
    step.version = tool_version(merqury)
    return metrics, step


def locate_craq_root(base: Path) -> Optional[Path]:
    base = Path(base)
    candidates = [base, base / "runAQI_out", base / "Output" / "runAQI_out"]
    for cand in candidates:
        if (cand / "locER_out").is_dir() or (cand / "strER_out").is_dir():
            return cand
    for cand in base.rglob("runAQI_out"):
        if cand.is_dir():
            return cand
    for cand in base.rglob("out_final.CRE.bed"):
        return cand.parent.parent
    return None


def run_craq(
    assembly: Path,
    sms_bam: Path,
    qc_root: Path,
    logs: Path,
    *,
    threads: int = 8,
    ngs_bam: Optional[Path] = None,
) -> Tuple[Optional[Path], Step]:
    step = _step("craq")
    exe = tool_path("craq")
    if not exe:
        return None, _skip(step, "未找到 craq（git clone JiaoLaboratory/CRAQ 并加入 PATH）")
    out_dir = Path(qc_root) / f"craq_{int(time.time())}"
    # CRAQ refuses to run if its -D directory already exists, so create only the
    # parent and let CRAQ create out_dir itself.
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    sms_bam = Path(sms_bam)
    # CRAQ docs require <bam>.bai; htslib is happy with .csi, but add a .bai when
    # possible (fails harmlessly on >512 Mb chromosomes, which can only use CSI).
    if not Path(str(sms_bam) + ".bai").is_file() and Path(str(sms_bam) + ".csi").is_file():
        samtools = shutil.which("samtools")
        if samtools:
            run_cmd([samtools, "index", str(sms_bam)], log_path=Path(logs) / "craq_index.log")
    cmd = [
        exe,
        "-g", str(Path(assembly).resolve()),
        "-sms", str(sms_bam.resolve()),
        "-t", str(max(1, threads)),
        "-D", str(out_dir),
    ]
    if ngs_bam is not None:
        cmd += ["-ngs", str(Path(ngs_bam).resolve())]
    step.tool = exe
    step.command = " ".join(cmd)
    started = time.time()
    code, tail = run_cmd(cmd, cwd=out_dir.parent, log_path=Path(logs) / "craq.log")
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "craq.log")
    root = locate_craq_root(out_dir)
    if root is None:
        step.status = "failed"
        step.error = (tail[-800:] or "") + " / 未找到 CRAQ 输出（locER_out/strER_out）"
        return None, step
    step.status = "ok"
    step.version = tool_version(exe)
    step.note = f"CRAQ 输出: {root}"
    return root, step


def run_telomere(
    assembly: Path,
    tracks_dir: Path,
    qc_root: Path,
    logs: Path,
    *,
    clade: str = "plant",
    min_repeat_times: int = 100,
    prefix: str = "asmlens_telo",
) -> Tuple[Optional[Path], Dict[str, Any], Step]:
    step = _step("telomere")
    return None, {}, _skip("telomere", "quartet 已停用；使用 AsmLens 自带端粒结果")
    exe = tool_path("telomere")
    if not exe:
        return None, {}, _skip(step, "未找到 quartet（conda install -c bioconda quartet-bio）")
    work = Path(qc_root) / "telomere"
    work.mkdir(parents=True, exist_ok=True)
    cmd = script_cmd(exe) + [
        "TeloExplorer",
        "-i", str(Path(assembly).resolve()),
        "-c", clade,
        "-m", str(max(1, min_repeat_times)),
        "-p", prefix,
        "--noplot",
    ]
    step.tool = exe
    step.command = " ".join(cmd)
    started = time.time()
    code, tail = run_cmd(cmd, cwd=work, log_path=Path(logs) / "telomere.log")
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "telomere.log")
    info = work / f"{prefix}.telo.info"
    if not info.is_file():
        step.status = "failed"
        step.error = (tail[-800:] or f"exit {code}") + " / 未生成 .telo.info"
        return None, {}, step
    rows, metrics = parse_telo_info(info)
    metrics["tool"] = "quarTeT TeloExplorer"
    metrics["info_file"] = str(info)
    step.status = "ok"
    step.version = tool_version(exe)
    if not rows:
        step.note = "未检测到端粒重复"
        return None, metrics, step
    tracks_dir = Path(tracks_dir)
    tracks_dir.mkdir(parents=True, exist_ok=True)
    bed = tracks_dir / "query_telomere.bed"
    with bed.open("w", encoding="utf-8") as fh:
        for chrom, start, end, name in rows:
            fh.write(f"{chrom}\t{start}\t{end}\t{name}\t0\n")
    return bed, metrics, step


def run_centromere(
    assembly: Path,
    tracks_dir: Path,
    qc_root: Path,
    logs: Path,
    *,
    threads: int = 8,
    te_gff: Optional[Path] = None,
    prefix: str = "asmlens_cen",
) -> Tuple[Optional[Path], Dict[str, Any], Step]:
    step = _step("centromere")
    return None, {}, _skip("centromere", "quartet 已停用；着丝粒预测暂不采用")
    exe = tool_path("centromere")
    if not exe:
        return None, {}, _skip(step, "未找到 quartet（conda install -c bioconda quartet-bio）")
    work = Path(qc_root) / "centromere"
    work.mkdir(parents=True, exist_ok=True)
    cmd = script_cmd(exe) + [
        "CentroMiner",
        "-i", str(Path(assembly).resolve()),
        "-t", str(max(1, threads)),
        "-p", prefix,
        "--noplot",
    ]
    if te_gff is not None and Path(te_gff).is_file():
        cmd += ["--TE", str(Path(te_gff).resolve())]
    step.tool = exe
    step.command = " ".join(cmd)
    started = time.time()
    code, tail = run_cmd(cmd, cwd=work, log_path=Path(logs) / "centromere.log")
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "centromere.log")
    cand_dir = work / "Candidates"
    if not cand_dir.is_dir():
        step.status = "failed"
        step.error = (tail[-800:] or f"exit {code}") + " / 未生成 Candidates/"
        return None, {}, step
    rows, metrics = parse_centromere_candidates(cand_dir)
    metrics["tool"] = "quarTeT CentroMiner"
    metrics["candidates_dir"] = str(cand_dir)
    metrics["note"] = "CentroMiner 输出的是候选区间，建议结合 Hi-C/共线性人工确认"
    step.status = "ok"
    step.version = tool_version(exe)
    if not rows:
        step.note = "未得到着丝粒候选（可能需要 --TE 注释或调整 -l）"
        return None, metrics, step
    tracks_dir = Path(tracks_dir)
    tracks_dir.mkdir(parents=True, exist_ok=True)
    bed = tracks_dir / "query_centromere.bed"
    with bed.open("w", encoding="utf-8") as fh:
        for chrom, start, end, name in rows:
            fh.write(f"{chrom}\t{start}\t{end}\t{name}\t0\n")
    return bed, metrics, step


def run_snp_density(
    delta: Path,
    tracks_dir: Path,
    *,
    window: int = 50_000,
    threads: int = 8,
) -> Tuple[Optional[Dict[str, Any]], Step]:
    """
    Count SNPs with MUMmer ``show-snps`` and write per-window density bedGraphs.

    ``show-snps -THr`` columns: refPos refBase qryBase qryPos ... refTag qryTag.
    Produces both a reference-axis and an assembly-axis track.
    """
    step = _step("snp")
    step.group = "synteny"
    exe = shutil.which("show-snps")
    if not exe:
        return None, _skip(step, "未找到 show-snps（MUMmer4）")
    if not Path(delta).is_file():
        return None, _skip(step, "缺少过滤后的 .delta")
    step.tool = exe
    step.command = f"show-snps -THr {delta}"
    started = time.time()
    try:
        proc = subprocess.run(
            [exe, "-THr", str(delta)],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=1800,
        )
    except Exception as exc:  # noqa: BLE001
        step.seconds = time.time() - started
        step.status = "failed"
        step.error = str(exc)
        return None, step
    step.seconds = time.time() - started
    if proc.returncode != 0:
        step.status = "failed"
        step.error = (proc.stderr or "")[-800:] or f"exit {proc.returncode}"
        return None, step

    buckets: Dict[str, Dict[int, int]] = {}
    total = 0
    for line in (proc.stdout or "").splitlines():
        parts = line.split("\t")
        if len(parts) < 12:
            continue
        try:
            ref_pos = int(parts[0])
            qry_pos = int(parts[3])
        except ValueError:
            continue
        ref_chrom, qry_chrom = parts[10], parts[11]
        total += 1
        for chrom, pos, axis in (
            (ref_chrom, ref_pos, "ref"),
            (qry_chrom, qry_pos, "query"),
        ):
            if not chrom or pos <= 0:
                continue
            key = f"{axis}|{chrom}"
            buckets.setdefault(key, {})
            win = (pos - 1) // window
            buckets[key][win] = buckets[key].get(win, 0) + 1

    tracks_dir = Path(tracks_dir)
    tracks_dir.mkdir(parents=True, exist_ok=True)
    written: Dict[str, str] = {}
    for axis in ("ref", "query"):
        prefix = "ref" if axis == "ref" else "query"
        path = tracks_dir / f"{prefix}_snp_density.bedgraph"
        with path.open("w", encoding="utf-8") as fh:
            for key, wins in buckets.items():
                a, chrom = key.split("|", 1)
                if a != axis:
                    continue
                for win in sorted(wins):
                    fh.write(
                        f"{chrom}\t{win * window}\t{(win + 1) * window}\t{wins[win]}\n"
                    )
        written[prefix] = str(path)

    metrics = {
        "snp": total,
        "window": window,
        "tool": "MUMmer show-snps",
        "tracks": written,
    }
    step.status = "ok"
    step.version = tool_version(exe)
    step.note = f"{total} SNPs, window={window} bp"
    return metrics, step


def run_repeat(
    assembly: Path,
    tracks_dir: Path,
    qc_root: Path,
    logs: Path,
    *,
    threads: int = 8,
    species: str = "others",
    genome_bp: int = 0,
    window: int = 100_000,
) -> Tuple[Optional[Path], Dict[str, Any], Step]:
    step = _step("repeat")
    exe = tool_path("repeat")
    if not exe:
        return None, {}, _skip(step, "未找到 EDTA.pl（conda install -c bioconda edta）")
    work = Path(qc_root) / "repeat"
    work.mkdir(parents=True, exist_ok=True)
    link = work / Path(assembly).name
    if not link.exists():
        try:
            link.symlink_to(Path(assembly).resolve())
        except OSError:
            shutil.copy2(assembly, link)
    cmd = [
        exe,
        "--genome", str(link),
        "--species", species,
        "--anno", "1",
        "--threads", str(max(1, threads)),
        "--force", "1",
    ]
    step.tool = exe
    step.command = " ".join(cmd)
    started = time.time()
    code, tail = run_cmd(cmd, cwd=work, log_path=Path(logs) / "edta.log")
    step.seconds = time.time() - started
    step.log = str(Path(logs) / "edta.log")
    gff = None
    for cand in list(work.glob("*.mod.EDTA.TEanno.gff3")) + list(
        Path(assembly).parent.glob("*.mod.EDTA.TEanno.gff3")
    ):
        if cand.is_file():
            gff = cand
            break
    if gff is None:
        step.status = "failed"
        step.error = (tail[-800:] or f"exit {code}") + " / 未找到 *.mod.EDTA.TEanno.gff3"
        return None, {}, step
    bedgraph = Path(tracks_dir) / "query_te_density.bedgraph"
    metrics = summarize_te_gff3(gff, bedgraph, window=window, genome_bp=genome_bp)
    metrics["tool"] = "EDTA"
    metrics["gff3"] = str(gff)
    metrics["note"] = "按窗口统计 TE 覆盖比例（重叠区间可能略高估，已按 100% 截断）"
    step.status = "ok"
    step.version = tool_version(exe)
    if not metrics.get("te_features"):
        step.note = "TE 注释为空（gff3 中没有可用区间）"
        return None, metrics, step
    return bedgraph, metrics, step


# --------------------------------------------------------------------------- #
# report
# --------------------------------------------------------------------------- #


def build_qc(
    *,
    assembly: str,
    reference: Optional[str],
    steps: Sequence[Step],
    sections: Dict[str, Any],
) -> Dict[str, Any]:
    """Assemble the qc.json payload (only non-empty sections)."""
    payload: Dict[str, Any] = {
        "schema": 1,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "assembly": assembly,
        "reference": reference,
        "steps": [s.as_dict() for s in steps],
    }
    for key, value in sections.items():
        if value:
            payload[key] = value
    ok = sum(1 for s in steps if s.status == "ok")
    payload["summary"] = {
        "steps_total": len(steps),
        "steps_ok": ok,
        "steps_skipped": sum(1 for s in steps if s.status == "skipped"),
        "steps_failed": sum(1 for s in steps if s.status == "failed"),
    }
    return payload


def write_qc(project_dir: Path, payload: Dict[str, Any]) -> Path:
    path = Path(project_dir) / "qc.json"
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def print_summary(payload: Dict[str, Any]) -> None:
    print("[qc] ── 质量概览 ──", flush=True)
    cont = payload.get("contiguity") or {}
    if cont:
        print(
            "[qc] 连续性: N50={} contigs={} total={} gaps={}".format(
                _fmt_bp(cont.get("n50")),
                cont.get("contigs", "—"),
                _fmt_bp(cont.get("total_bp")),
                cont.get("gaps", "—"),
            ),
            flush=True,
        )
    bus = (payload.get("completeness") or {}).get("busco") or {}
    if bus:
        print(
            "[qc] 完整性: C={}% (S={} D={}) F={}% M={}% [{}]".format(
                bus.get("complete", "—"),
                bus.get("single", "—"),
                bus.get("duplicated", "—"),
                bus.get("fragmented", "—"),
                bus.get("missing", "—"),
                bus.get("lineage", "—"),
            ),
            flush=True,
        )
    acc = payload.get("accuracy") or {}
    if acc:
        print(
            "[qc] 准确性: QV={} k-mer completeness={}%".format(
                acc.get("qv", "—"), acc.get("kmer_completeness", "—")
            ),
            flush=True,
        )
    syn = (payload.get("synteny") or {}).get("syri") or {}
    if syn:
        print(
            "[qc] 结构: " + " ".join(f"{k.upper()}={v}" for k, v in syn.items()),
            flush=True,
        )
    err = (payload.get("assembly_errors") or {}).get("craq") or {}
    if err:
        print(
            "[qc] 组装错误: "
            + " ".join(f"{k.upper()}={v}" for k, v in err.items() if k != "aqi"),
            flush=True,
        )
    cen = payload.get("centromere") or {}
    if cen:
        print(
            "[qc] 着丝粒候选: {} 个（{} 条染色体）".format(
                cen.get("candidates_total", "—"), cen.get("files", "—")
            ),
            flush=True,
        )
    tel = payload.get("telomere") or {}
    if tel:
        print(
            "[qc] 端粒: {} 个末端 / {} 条染色体".format(
                tel.get("ends", "—"), tel.get("chromosomes", "—")
            ),
            flush=True,
        )
    rep = payload.get("repeats") or {}
    if rep:
        print(
            "[qc] 重复序列: {}{}".format(
                f"{rep.get('te_pct')}%" if rep.get("te_pct") is not None else "—",
                f"（{rep.get('te_features')} 个区间）" if rep.get("te_features") else "",
            ),
            flush=True,
        )
    skipped = [s["name"] for s in payload.get("steps", []) if s["status"] == "skipped"]
    failed = [s["name"] for s in payload.get("steps", []) if s["status"] == "failed"]
    if skipped:
        print(f"[qc] 跳过: {', '.join(skipped)}", flush=True)
    if failed:
        print(f"[qc] 失败: {', '.join(failed)}（详见 logs/qc/）", flush=True)


def _fmt_bp(value: Any) -> str:
    num = _num(value)
    if num is None:
        return "—"
    num = float(num)
    for unit, limit in (("Gb", 1e9), ("Mb", 1e6), ("kb", 1e3)):
        if num >= limit:
            return f"{num / limit:.2f} {unit}"
    return f"{int(num)} bp"
