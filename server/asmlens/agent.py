"""
Agent interface for AsmLens: JSON-in / JSON-out commands an LLM agent can call.

Why a separate layer
--------------------
A chat agent should never have to "remember" CLI flags or scrape human output.
Every command here prints **one JSON object** on stdout (logs go to stderr / files)
and is safe to call repeatedly:

    asmlens agent describe                 # capability manifest (what/why/limits)
    asmlens agent scan --root /data        # find FASTA/reads/BAM/CRAQ/QV/projects
    asmlens agent ssh-check                # key presence + commands to set one up
    asmlens agent plan --spec job.json     # validate + resolve QC steps (no compute)
    asmlens agent run  --spec job.json     # execute; writes out/agent_job.json
    asmlens agent status --out DIR         # poll job state + log tail
    asmlens agent bundle --out DIR         # newest zip path/size/sha256 for download

Security rules baked in
-----------------------
* This module never asks for, stores or prints a password, a private key or its
  content. Authentication is delegated to the user's own OpenSSH setup.
* ``ssh-check`` only reports whether a key exists and prints the commands the
  *user* should run; the public key is shown, the private key never is.
* ``run`` refuses to overwrite an existing ``out/agent_job.json`` that is still
  running, so an agent cannot accidentally start two pipelines in one directory.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from . import __version__, qc_tools

JOB_FILENAME = "agent_job.json"
SPEC_VERSION = 1

# Directories that are never interesting for data discovery.
SKIP_DIRS = {
    ".git", ".hg", ".svn", ".cache", ".conda", ".snakemake", "__pycache__",
    "node_modules", "site-packages", "work", "tmp", "temp", ".Trash", "dist", "build",
}

FASTA_SUFFIXES = (".fa", ".fasta", ".fna", ".fas", ".fa.gz", ".fasta.gz", ".fna.gz")
READ_SUFFIXES = (".fq", ".fastq", ".fq.gz", ".fastq.gz", ".fastq.gzip")
BAM_SUFFIXES = (".bam",)


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _ok(payload: Dict[str, Any], **extra: Any) -> Dict[str, Any]:
    out = {"ok": True}
    out.update(payload)
    out.update(extra)
    return out


def _err(message: str, **extra: Any) -> Dict[str, Any]:
    out = {"ok": False, "error": str(message)}
    out.update(extra)
    return out


def _utf8_stdout() -> None:
    """
    Force UTF-8 on stdout.

    On a zh-CN Windows box Python falls back to cp936 when stdout is a pipe, so an
    agent reading the JSON as UTF-8 would get mojibake / a decode error.
    """
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001  (console streams may refuse reconfiguration)
        pass


def emit(payload: Dict[str, Any]) -> int:
    """Print a single JSON object; exit code 0 on ok, 2 otherwise."""
    _utf8_stdout()
    print(json.dumps(payload, indent=2, ensure_ascii=False))
    return 0 if payload.get("ok") else 2


def _size_mb(path: Path) -> Optional[float]:
    try:
        return round(path.stat().st_size / (1024 * 1024), 2)
    except OSError:
        return None


def sha256_file(path: Path, chunk: int = 1024 * 1024) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as fh:
        while True:
            block = fh.read(chunk)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


# --------------------------------------------------------------------------- #
# describe
# --------------------------------------------------------------------------- #


def describe(with_versions: bool = True) -> Dict[str, Any]:
    """Machine-readable manifest: commands, spec schema, QC steps, caveats."""
    tools = qc_tools.availability()
    if with_versions:
        versions = {}
        for step, path in tools.items():
            if step in ("coverage",):
                versions["samtools"] = qc_tools.tool_version(shutil.which("samtools"))
                versions["minimap2"] = qc_tools.tool_version(shutil.which("minimap2"))
            if path:
                versions[step] = qc_tools.tool_version(path)
    else:
        versions = {}

    steps = []
    for row in qc_tools.plan_rows(
        {step: True for step in qc_tools.STEP_GROUP}, tools
    ):
        steps.append(
            {
                "step": row["step"],
                "group": row["group"],
                "label": row["label"],
                "cost": row["cost"],
                "tool": row["tool"],
                "tool_found": bool(row["tool"]),
                "default_on": row["group"] in qc_tools.DEFAULT_GROUPS.split(","),
            }
        )

    return _ok(
        {
            "name": "AsmLens",
            "version": __version__,
            "protocol": {
                "spec_version": SPEC_VERSION,
                "transport": "stdout: one JSON object; logs: files under OUT/logs",
                "exit_code": "0 = ok, 2 = not ok (see .error)",
            },
            "commands": {
                "describe": "asmlens agent describe [--no-versions]",
                "scan": "asmlens agent scan [--root DIR ...] [--depth N] [--max-files N]",
                "ssh-check": "asmlens agent ssh-check",
                "plan": "asmlens agent plan --spec SPEC.json",
                "run": "asmlens agent run --spec SPEC.json [--background]",
                "status": "asmlens agent status --out OUT_DIR",
                "bundle": "asmlens agent bundle --out OUT_DIR",
                "report": "asmlens report --project PROJECT_DIR --out REPORT_DIR [--lang zh|en|both] [--docx]",
            },
            "spec_schema": {
                "query": "path (required) assembly FASTA",
                "ref": "path|null reference FASTA",
                "reads": {"hifi": ["path"], "clr": [], "ont": [], "illumina": []},
                "bam": {"query": ["path"], "ref": ["path"]},
                "craq_dir": "path|null existing CRAQ runAQI_out (skips running CRAQ)",
                "qv_bed": "path|null low-QV BED",
                "qv_tsv": "path|null windowed QV table",
                "out": "path (required) output directory",
                "threads": "int (default 8)",
                "name": "string project display name",
                "qc": "csv groups or null (= default groups)",
                "skip": "csv steps/groups to skip",
                "repeat": "bool run EDTA (slow, default false)",
                "busco_lineage": "string (default embryophyta_odb10)",
                "merqury_k": "int (default 21)",
                "clade": "plant|animal|other (telomere motif)",
                "repeat_species": "string EDTA --species",
                "align_mode": "minimap2|nucmer|null (auto)",
                "min_length": "int", "low_max_depth": "int", "depth_window": "int",
                "mapq": "int", "keep_bam": "bool", "map_reads_to_ref": "bool",
            },
            "qc_groups": qc_tools.GROUP_STEPS,
            "default_groups": qc_tools.DEFAULT_GROUPS,
            "steps": steps,
            "tools": tools,
            "tool_versions": versions,
            "outputs": {
                "project": "OUT/project (viewable by the desktop app)",
                "bundle": "OUT/asmlens_bundle_*.zip (send this to the desktop)",
                "qc": "OUT/project/qc.json (metrics for the report/UI)",
                "logs": "OUT/logs and OUT/logs/qc",
                "job": "OUT/agent_job.json (state for status)",
            },
            "guards": [
                "never pass passwords or private keys in a spec or chat message",
                "ask the user before starting a run whose steps include cost=slow",
                "do not delete or overwrite an existing OUT unless the user confirms",
                "one running job per OUT directory; use a new OUT for a new run",
            ],
        }
    )


# --------------------------------------------------------------------------- #
# scan
# --------------------------------------------------------------------------- #


def _walk(root: Path, depth: int, budget: Dict[str, int]):
    """Depth-limited walk; yields ("dir"|"file", path), skipping obvious noise."""
    root = root.resolve()
    base_depth = len(root.parts)
    for dirpath, dirnames, filenames in os.walk(root):
        current = Path(dirpath)
        level = len(current.parts) - base_depth
        dirnames[:] = [
            d for d in sorted(dirnames)
            if d not in SKIP_DIRS and not d.startswith(".") and level < depth
        ]
        budget["dirs"] -= 1
        if budget["dirs"] <= 0:
            return
        yield "dir", current
        for name in sorted(filenames):
            budget["files"] -= 1
            if budget["files"] <= 0:
                return
            yield "file", current / name


def _looks_like_craq(path: Path) -> bool:
    try:
        names = {p.name for p in path.iterdir() if p.is_dir()}
    except OSError:
        return False
    return bool(names & {"locER_out", "strER_out", "runAQI_out"})


def _looks_like_project(path: Path) -> bool:
    return (path / "project.json").is_file()


def scan(
    roots: Optional[Sequence[str]] = None,
    *,
    depth: int = 3,
    max_files: int = 20000,
    max_dirs: int = 4000,
) -> Dict[str, Any]:
    """Find candidate inputs on this machine (paths + sizes, no content reads)."""
    root_list = [Path(r) for r in (roots or [os.getcwd()])]
    budget = {"files": int(max_files), "dirs": int(max_dirs)}
    found: Dict[str, List[Dict[str, Any]]] = {
        "fasta": [], "reads": [], "bam": [], "craq_dirs": [], "qv": [], "projects": [],
    }
    seen_dirs: set = set()

    for root in root_list:
        if not root.is_dir():
            continue
        for kind, path in _walk(root, depth, budget):
            if kind == "dir":
                if path in seen_dirs:
                    continue
                if _looks_like_craq(path):
                    seen_dirs.add(path)
                    found["craq_dirs"].append({"path": str(path)})
                if _looks_like_project(path):
                    seen_dirs.add(path)
                    name = None
                    try:
                        name = json.loads(
                            (path / "project.json").read_text(encoding="utf-8")
                        ).get("name")
                    except (OSError, json.JSONDecodeError):
                        pass
                    found["projects"].append({"path": str(path), "name": name})
                continue

            low = path.name.lower()
            size = _size_mb(path)
            entry = {"path": str(path), "size_mb": size, "modified": None}
            try:
                entry["modified"] = datetime.fromtimestamp(
                    path.stat().st_mtime
                ).isoformat(timespec="seconds")
            except OSError:
                pass
            if low.endswith(FASTA_SUFFIXES):
                entry["hint"] = _fasta_hint(path.name)
                found["fasta"].append(entry)
            elif low.endswith(READ_SUFFIXES):
                found["reads"].append(entry)
            elif low.endswith(BAM_SUFFIXES):
                entry["indexed"] = (
                    Path(str(path) + ".bai").is_file()
                    or Path(str(path) + ".csi").is_file()
                )
                found["bam"].append(entry)
            elif low.endswith(".bed") and ("qv" in low or "merqury" in low):
                found["qv"].append(entry)
            elif low.endswith((".tsv", ".txt")) and "qv" in low:
                found["qv"].append(entry)

    # one CRAQ entry per tree: keep the deepest match (runAQI_out over its parent)
    craq_entries = found["craq_dirs"]
    if craq_entries:
        paths = [Path(entry["path"]) for entry in craq_entries]
        found["craq_dirs"] = [
            entry
            for entry, path in zip(craq_entries, paths)
            if not any(path != other and path in other.parents for other in paths)
        ]

    disk = {}
    for root in root_list:
        try:
            usage = shutil.disk_usage(root)
        except OSError:
            continue
        disk[str(root)] = {
            "free_gb": round(usage.free / (1024 ** 3), 1),
            "total_gb": round(usage.total / (1024 ** 3), 1),
        }

    truncated = budget["files"] <= 0 or budget["dirs"] <= 0
    return _ok(
        {
            "roots": [str(r) for r in root_list],
            "depth": depth,
            "truncated": truncated,
            "counts": {k: len(v) for k, v in found.items()},
            "data": found,
            "disk": disk,
            "tools": qc_tools.availability(),
            "next": (
                "让用户从 fasta 里指定 query / ref，从 reads 或 bam 里指定测序数据，"
                "然后写 spec JSON 并调用 agent plan"
            ),
        }
    )


def _fasta_hint(name: str) -> str:
    low = name.lower()
    if any(k in low for k in ("ref", "reference", "genome_ref", "tair", "hd")):
        return "likely_reference"
    if any(k in low for k in ("asm", "assembly", "query", "hifiasm", "ctg", "contig")):
        return "likely_assembly"
    return "fasta"


# --------------------------------------------------------------------------- #
# ssh-check (never touches private key content)
# --------------------------------------------------------------------------- #


def ssh_check() -> Dict[str, Any]:
    ssh = shutil.which("ssh")
    keygen = shutil.which("ssh-keygen")
    home = Path.home()
    keys = sorted(
        str(p) for p in (home / ".ssh").glob("*.pub")
    ) if (home / ".ssh").is_dir() else []
    config = home / ".ssh" / "config"
    pub_preview = None
    if keys:
        try:
            pub_preview = Path(keys[0]).read_text(encoding="utf-8").strip()[:120]
        except OSError:
            pub_preview = None
    return _ok(
        {
            "ssh_installed": bool(ssh),
            "ssh_keygen_installed": bool(keygen),
            "public_keys": keys,
            "ssh_config_present": config.is_file(),
            "first_public_key": pub_preview,
            "how_to_setup": [
                "# 1) 在本机生成专用密钥（不要在聊天里输入密码/私钥）",
                'ssh-keygen -t ed25519 -f "$HOME/.ssh/asmlens_ed25519" -C "asmlens"',
                "# 2) 把公钥装到服务器（会提示输入一次服务器密码，属于 SSH 自己的交互）",
                'type "$HOME/.ssh/asmlens_ed25519.pub" | ssh USER@HOST "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"',
                "# 3) 写进 ~/.ssh/config，之后所有命令都不用再输密码",
                "Host asmlens-server",
                "  HostName HOST",
                "  User USER",
                "  IdentityFile ~/.ssh/asmlens_ed25519",
                "  ServerAliveInterval 30",
                "# 4) 验证（应直接返回主机名，无密码提示）",
                'ssh asmlens-server "hostname && asmlens --version"',
            ],
            "rules": [
                "永远不要把私钥内容、密码、token 放进 spec 或聊天消息",
                "不要用 sshpass / 明文密码；用密钥 + ssh-agent",
                "扫描/运行/下载都通过 ssh/asmlens 命令完成，由用户本机的 OpenSSH 负责认证",
            ],
        }
    )


# --------------------------------------------------------------------------- #
# spec -> RunConfig
# --------------------------------------------------------------------------- #


def _to_list(value: Any) -> List[str]:
    if not value:
        return []
    if isinstance(value, (str, os.PathLike)):
        return [str(value)]
    return [str(v) for v in value]


def _listish(value: Any) -> Any:
    """
    Ignore mappings when falling back to a "shorthand" field.

    ``"bam": {"query": [], "ref": []}`` is the documented shape, but the fallback
    also accepts ``"bam": ["a.bam"]``; without this guard the nested dict would be
    iterated and its keys would become fake paths.
    """
    return [] if isinstance(value, dict) else value


def _as_list(value: Any) -> List[Path]:
    return [Path(p) for p in _to_list(value)]


def _load_spec(path: Optional[str]) -> Dict[str, Any]:
    if not path:
        raise ValueError("缺少 --spec <job.json>")
    path = str(path)
    if path == "-":
        return json.load(sys.stdin)
    return json.loads(Path(path).read_text(encoding="utf-8"))


def normalize_spec(spec: Dict[str, Any]) -> Dict[str, Any]:
    """Fill defaults and coerce types; unknown keys are reported by validate()."""
    reads = spec.get("reads") or {}
    bams = spec.get("bam") or {}
    out = {
        "query": spec.get("query") or spec.get("q"),
        "ref": spec.get("ref") or spec.get("reference"),
        "reads": {
            "hifi": _to_list(reads.get("hifi") or spec.get("hifi")),
            "clr": _to_list(reads.get("clr") or spec.get("clr")),
            "ont": _to_list(reads.get("ont") or spec.get("ont")),
            "illumina": _to_list(reads.get("illumina") or spec.get("illumina")),
        },
        "bam": {
            "query": _to_list(
                bams.get("query")
                or _listish(spec.get("bam_query"))
                or _listish(spec.get("bam"))
            ),
            "ref": _to_list(bams.get("ref") or _listish(spec.get("ref_bam"))),
        },
        "craq_dir": spec.get("craq_dir") or spec.get("craq"),
        "qv_bed": spec.get("qv_bed") or spec.get("qv"),
        "qv_tsv": spec.get("qv_tsv"),
        "out": spec.get("out") or spec.get("out_dir") or "asmlens_out",
        "threads": int(spec.get("threads") or 8),
        "name": spec.get("name") or "AsmLens run",
        "qc": spec.get("qc"),
        "skip": spec.get("skip") or "",
        "repeat": bool(spec.get("repeat") or False),
        "busco_lineage": spec.get("busco_lineage") or "embryophyta_odb10",
        "merqury_k": int(spec.get("merqury_k") or 21),
        "clade": spec.get("clade") or "plant",
        "repeat_species": spec.get("repeat_species") or "others",
        "align_mode": spec.get("align_mode"),
        "min_length": int(spec.get("min_length") or 100),
        "low_max_depth": int(spec.get("low_max_depth") or 5),
        "depth_window": int(spec.get("depth_window") or 1000),
        "mapq": int(spec.get("mapq") or 20),
        "keep_bam": bool(spec.get("keep_bam") or False),
        "map_reads_to_ref": bool(spec.get("map_reads_to_ref", True)),
        "max_qv": float(spec.get("max_qv") or 30.0),
    }
    return out


KNOWN_KEYS = {
    "query", "q", "ref", "reference", "reads", "hifi", "clr", "ont", "illumina",
    "bam", "bam_query", "ref_bam", "craq_dir", "craq", "qv_bed", "qv", "qv_tsv",
    "out", "out_dir", "threads", "name", "qc", "skip", "repeat", "busco_lineage",
    "merqury_k", "clade", "repeat_species", "align_mode", "min_length",
    "low_max_depth", "depth_window", "mapq", "keep_bam", "map_reads_to_ref",
    "max_qv",
}


def validate_spec(raw: Dict[str, Any]) -> Dict[str, Any]:
    spec = normalize_spec(raw)
    issues: List[Dict[str, str]] = []
    warnings: List[str] = []

    q = Path(str(spec["query"])) if spec["query"] else None
    if not q:
        issues.append({"field": "query", "message": "缺少组装 FASTA"})
    elif not q.is_file():
        issues.append({"field": "query", "message": f"文件不存在: {q}"})
    ref = Path(str(spec["ref"])) if spec["ref"] else None
    if ref and not ref.is_file():
        issues.append({"field": "ref", "message": f"文件不存在: {ref}"})

    for kind, paths in spec["reads"].items():
        for p in paths:
            if not Path(str(p)).is_file():
                issues.append({"field": f"reads.{kind}", "message": f"文件不存在: {p}"})
    for side, paths in spec["bam"].items():
        for p in paths:
            if not Path(str(p)).is_file():
                issues.append({"field": f"bam.{side}", "message": f"文件不存在: {p}"})

    if spec["craq_dir"] and not Path(str(spec["craq_dir"])).is_dir():
        issues.append({"field": "craq_dir", "message": f"目录不存在: {spec['craq_dir']}"})
    for key in ("qv_bed", "qv_tsv"):
        if spec[key] and not Path(str(spec[key])).is_file():
            issues.append({"field": key, "message": f"文件不存在: {spec[key]}"})

    has_reads = any(spec["reads"][k] for k in spec["reads"])
    has_bam = any(spec["bam"][k] for k in spec["bam"])
    if not has_reads and not has_bam:
        issues.append(
            {"field": "reads/bam", "message": "至少需要 reads 或 --bam 之一才能算覆盖"}
        )

    if spec["threads"] < 1:
        issues.append({"field": "threads", "message": "threads 必须 >= 1"})
    if spec["threads"] > 256:
        warnings.append("threads > 256，可能超过机器核数")

    out = Path(str(spec["out"]))
    if out.exists() and not out.is_dir():
        issues.append({"field": "out", "message": f"输出路径已存在且不是目录: {out}"})
    try:
        out.parent.mkdir(parents=True, exist_ok=True)
        probe = out.parent / f".asmlens_probe_{os.getpid()}"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
    except OSError:
        issues.append({"field": "out", "message": f"输出目录不可写: {out}"})
    if (out / JOB_FILENAME).is_file():
        warnings.append(f"{out} 已有历史 job 记录，将覆盖 agent_job.json")

    unknown = sorted(set(raw) - KNOWN_KEYS)
    if unknown:
        warnings.append(f"忽略未知字段: {', '.join(unknown)}")

    groups = qc_tools.resolve_groups(spec["qc"], spec["repeat"])
    enabled = qc_tools.resolve_steps(
        groups,
        spec["skip"],
        has_reference=ref is not None,
        has_reads=has_reads,
        have_bam=has_bam,
    )
    missing_tools = [
        step for step, on in enabled.items() if on and not qc_tools.tool_path(step)
    ]
    slow = [step for step, on in enabled.items() if on and qc_tools.STEP_COST.get(step) == "slow"]

    # coverage is not "skippable": the pipeline calls samtools before anything else.
    if enabled.get("coverage") and not qc_tools.tool_path("coverage"):
        issues.append(
            {
                "field": "tools.coverage",
                "message": "缺少 samtools：覆盖统计是必需步骤（conda install -c bioconda samtools）",
            }
        )

    return {
        "ok": not issues,
        "spec": {**spec, "query": str(q) if q else None, "ref": str(ref) if ref else None},
        "issues": issues,
        "warnings": warnings,
        "plan": {
            "groups": groups,
            "enabled_steps": [s for s, on in enabled.items() if on],
            "missing_tools": missing_tools,
            "slow_steps": slow,
            "rows": qc_tools.plan_rows(enabled, qc_tools.availability()),
        },
    }


def _absolutize(spec: Dict[str, Any]) -> Dict[str, Any]:
    """Make every input path absolute so a background child (different cwd) works."""
    out = dict(spec)
    for key in ("query", "ref", "craq_dir", "qv_bed", "qv_tsv", "out"):
        value = out.get(key)
        if value:
            out[key] = str(Path(str(value)).resolve())
    for group in ("reads", "bam"):
        out[group] = {
            kind: [str(Path(p).resolve()) for p in values]
            for kind, values in (spec.get(group) or {}).items()
        }
    return out


def plan(spec_path: Optional[str]) -> Dict[str, Any]:
    try:
        raw = _load_spec(spec_path)
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        return _err(f"无法读取 spec: {exc}")
    report = validate_spec(raw)
    if not report["ok"]:
        return _err("spec 校验失败", **{k: report[k] for k in ("issues", "warnings", "plan")})
    spec = report["spec"]
    cmd = [
        "asmlens", "-q", spec["query"],
        "-o", spec["out"], "-t", str(spec["threads"]),
    ]
    if spec["ref"]:
        cmd += ["-ref", spec["ref"]]
    for kind, flag in (("hifi", "-hifi"), ("clr", "-clr"), ("ont", "-ont"), ("illumina", "-Illumina")):
        if spec["reads"][kind]:
            cmd += [flag] + list(spec["reads"][kind])
    if spec["bam"]["query"]:
        cmd += ["--bam"] + list(spec["bam"]["query"])
    if spec["bam"]["ref"]:
        cmd += ["--ref-bam"] + list(spec["bam"]["ref"])
    if spec["craq_dir"]:
        cmd += ["--craq-dir", spec["craq_dir"]]
    if spec["qv_bed"]:
        cmd += ["--qv-bed", spec["qv_bed"]]
    if spec["qv_tsv"]:
        cmd += ["--qv-tsv", spec["qv_tsv"]]
    if spec["qc"]:
        cmd += ["--qc", spec["qc"]]
    if spec["skip"]:
        cmd += ["--skip", spec["skip"]]
    if spec["repeat"]:
        cmd.append("--repeat")
    if spec["align_mode"]:
        cmd += ["--align-mode", spec["align_mode"]]

    rows = report["plan"]["rows"]
    will_run = [r for r in rows if r["enabled"] and r["tool"]]
    will_skip = [r for r in rows if r["enabled"] and not r["tool"]]
    disabled = [r for r in rows if not r["enabled"]]
    plan_block = dict(report["plan"])
    plan_block.update({"will_run": will_run, "will_skip": will_skip, "disabled": disabled})

    return _ok(
        {
            "spec": spec,
            "plan": plan_block,
            "warnings": report["warnings"],
            "equivalent_command": " ".join(cmd),
            "will_run": will_run,
            "will_skip": will_skip,
            "disabled": disabled,
            "next": "确认后调用 asmlens agent run --spec <file>（slow 步骤请先征得用户同意）",
        }
    )


# --------------------------------------------------------------------------- #
# run / status / bundle
# --------------------------------------------------------------------------- #


def _job_path(out: Path) -> Path:
    return Path(out) / JOB_FILENAME


def _write_job(out: Path, payload: Dict[str, Any]) -> Path:
    path = _job_path(out)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)
    return path


def read_job(out: Path) -> Dict[str, Any]:
    path = _job_path(Path(out))
    if not path.is_file():
        raise FileNotFoundError(f"没有 job 记录: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def _build_config(spec: Dict[str, Any]):
    from .pipeline import RunConfig

    groups = qc_tools.resolve_groups(spec["qc"], spec["repeat"])
    enabled = qc_tools.resolve_steps(
        groups,
        spec["skip"],
        has_reference=bool(spec["ref"]),
        has_reads=any(spec["reads"][k] for k in spec["reads"]),
        have_bam=any(spec["bam"][k] for k in spec["bam"]),
    )
    align_mode = spec["align_mode"]
    if not align_mode:
        align_mode = "minimap2"
        if spec["ref"] and enabled.get("syri") and qc_tools.tool_path("syri"):
            align_mode = "nucmer"
    run_syri = bool(spec["ref"] and enabled.get("syri"))

    return RunConfig(
        query=Path(str(spec["query"])),
        threads=int(spec["threads"]),
        out_dir=Path(str(spec["out"])),
        ref=Path(str(spec["ref"])) if spec["ref"] else None,
        hifi=_as_list(spec["reads"]["hifi"]),
        clr=_as_list(spec["reads"]["clr"]),
        ont=_as_list(spec["reads"]["ont"]),
        illumina=_as_list(spec["reads"]["illumina"]),
        query_bam=_as_list(spec["bam"]["query"]),
        ref_bam=_as_list(spec["bam"]["ref"]),
        name=str(spec["name"]),
        min_length=int(spec["min_length"]),
        low_max_depth=int(spec["low_max_depth"]),
        depth_window=int(spec["depth_window"]),
        keep_bam=bool(spec["keep_bam"]),
        mapq=int(spec["mapq"]),
        align_mode=align_mode,
        run_syri=run_syri,
        map_reads_to_ref=bool(spec["map_reads_to_ref"]),
        craq_dir=Path(str(spec["craq_dir"])) if spec["craq_dir"] else None,
        qv_bed=Path(str(spec["qv_bed"])) if spec["qv_bed"] else None,
        qv_tsv=Path(str(spec["qv_tsv"])) if spec["qv_tsv"] else None,
        max_qv=float(spec["max_qv"]),
        qc_groups=",".join(groups),
        qc_skip=spec["skip"],
        busco_lineage=str(spec["busco_lineage"]),
        merqury_k=int(spec["merqury_k"]),
        clade=str(spec["clade"]),
        repeat_species=str(spec["repeat_species"]),
    )


def artifacts(out: Path) -> Dict[str, Any]:
    out = Path(out)
    project = out / "project"
    bundles = sorted(out.glob("asmlens_bundle_*.zip"))
    latest = bundles[-1] if bundles else None
    result: Dict[str, Any] = {
        "out": str(out),
        "project": str(project) if (project / "project.json").is_file() else None,
        "qc_json": str(project / "qc.json") if (project / "qc.json").is_file() else None,
        "bundle": None,
    }
    if latest is not None:
        result["bundle"] = {
            "path": str(latest),
            "size_mb": _size_mb(latest),
            "sha256": sha256_file(latest),
            "modified": datetime.fromtimestamp(latest.stat().st_mtime).isoformat(
                timespec="seconds"
            ),
        }
    return result


def _is_foreign_running_job(job: Optional[Dict[str, Any]]) -> bool:
    """
    True when another live job owns this OUT.

    The background parent writes a placeholder record before spawning the child,
    so the child itself must not refuse to start; it sets ASMLENS_JOB_CHILD=1.
    """
    if not job or job.get("state") != "running":
        return False
    return not os.environ.get("ASMLENS_JOB_CHILD")


def run(spec_path: Optional[str], *, background: bool = False) -> Dict[str, Any]:
    try:
        raw = _load_spec(spec_path)
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        return _err(f"无法读取 spec: {exc}")
    checked = validate_spec(raw)
    if not checked["ok"]:
        return _err(
            "spec 校验失败",
            **{k: checked[k] for k in ("issues", "warnings", "plan")},
        )
    spec = _absolutize(checked["spec"])
    out = Path(str(spec["out"]))
    try:
        out.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        return _err(f"无法创建输出目录: {exc}", out=str(out))
    if not out.is_dir():
        return _err("输出路径不是目录", out=str(out))

    existing = None
    try:
        existing = read_job(out)
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    if _is_foreign_running_job(existing):
        return _err(
            "该输出目录已有正在运行的 job",
            job=str(_job_path(out)),
            started_at=existing.get("started_at"),
            hint="换一个 out，或先确认旧进程是否已结束",
        )

    if background:
        return _run_background(spec_path, out, spec)

    job: Dict[str, Any] = {
        "state": "running",
        "pid": os.getpid(),
        "started_at": _now(),
        "finished_at": None,
        "spec": spec,
        "steps": [],
        "artifacts": None,
        "error": None,
    }
    _write_job(out, job)
    try:
        from .pipeline import run_pipeline

        result = run_pipeline(_build_config(spec))
        job["state"] = "done"
        job["finished_at"] = _now()
        job["pipeline"] = {k: str(v) for k, v in (result or {}).items()}
        job["artifacts"] = artifacts(out)
    except Exception as exc:  # noqa: BLE001
        job["state"] = "failed"
        job["finished_at"] = _now()
        job["error"] = f"{type(exc).__name__}: {exc}"
        _write_job(out, job)
        return _err(
            "流水线失败",
            job=str(_job_path(out)),
            error=job["error"],
            hint="查看 out/logs 下的日志；修复后重跑同一 spec",
        )
    _write_job(out, job)
    return _ok({"job": job, "job_file": str(_job_path(out))})


def _run_background(spec_path: Optional[str], out: Path, spec: Dict[str, Any]) -> Dict[str, Any]:
    if getattr(sys, "frozen", False):
        return _err(
            "背景模式需要 Python 环境（服务器端）；桌面 exe 请直接前台调用",
            out=str(out),
        )
    spec_file = out / "agent_spec.json"
    spec_file.write_text(
        json.dumps(spec, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    log = out / "logs" / "agent_run.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    cmd = [sys.executable, "-m", "asmlens", "agent", "run", "--spec", str(spec_file)]
    creationflags = 0
    kwargs: Dict[str, Any] = {}
    if os.name == "nt":
        creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    else:
        kwargs["start_new_session"] = True
    child_env = dict(os.environ)
    child_env["ASMLENS_JOB_CHILD"] = "1"
    with log.open("a", encoding="utf-8") as fh:
        proc = subprocess.Popen(
            cmd,
            stdout=fh,
            stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL,
            cwd=str(out),
            env=child_env,
            creationflags=creationflags,
            **kwargs,
        )
    _write_job(
        out,
        {
            "state": "queued",
            "pid": proc.pid,
            "started_at": _now(),
            "finished_at": None,
            "spec": spec,
            "background": True,
            "log": str(log),
            "command": " ".join(cmd),
            "artifacts": None,
            "error": None,
        },
    )
    return _ok(
        {
            "job_file": str(_job_path(out)),
            "pid": proc.pid,
            "log": str(log),
            "state": "queued",
            "next": f"轮询 asmlens agent status --out {out}",
        }
    )


def status(out: Optional[str]) -> Dict[str, Any]:
    if not out:
        return _err("缺少 --out <输出目录>")
    out_path = Path(str(out)).resolve()
    try:
        job = read_job(out_path)
    except FileNotFoundError:
        return _err("没有找到 agent_job.json", out=str(out_path))
    except json.JSONDecodeError as exc:
        return _err(f"agent_job.json 损坏: {exc}", out=str(out_path))

    log_tail: List[str] = []
    log_path = out_path / "logs" / "agent_run.log"
    if log_path.is_file():
        try:
            text = log_path.read_text(encoding="utf-8", errors="replace").splitlines()
            log_tail = text[-15:]
        except OSError:
            pass

    started = job.get("started_at")
    elapsed = None
    if started:
        try:
            elapsed = round(
                (datetime.now() - datetime.fromisoformat(started)).total_seconds(), 1
            )
        except ValueError:
            elapsed = None

    state = job.get("state")
    stale = bool(state == "running" and elapsed and elapsed > 6 * 3600)
    return _ok(
        {
            "out": str(out_path),
            "state": state,
            "stale": stale,
            "elapsed_seconds": elapsed,
            "started_at": started,
            "finished_at": job.get("finished_at"),
            "error": job.get("error"),
            "artifacts": job.get("artifacts") if state == "done" else None,
            "current_artifacts": (
                artifacts(out_path) if state == "done" and not job.get("artifacts") else None
            ),
            "log_tail": log_tail,
            "next": (
                "完成后调用 asmlens agent bundle --out <dir> 取下载信息"
                if state in ("done", "failed")
                else "继续轮询（建议 30–60 秒一次）"
            ),
        }
    )


def bundle(out: Optional[str]) -> Dict[str, Any]:
    if not out:
        return _err("缺少 --out <输出目录>")
    out_path = Path(str(out)).resolve()
    info = artifacts(out_path)
    if not info.get("bundle"):
        return _err(
            "还没有生成交付包",
            out=str(out_path),
            hint="先看 agent status；若未完成请继续等待",
        )
    info["next"] = (
        "用 scp/rsync 把 bundle.path 下载到本地，然后在桌面端点『文件 → 打开交付包』"
    )
    return _ok(info)


# --------------------------------------------------------------------------- #
# CLI dispatch
# --------------------------------------------------------------------------- #


@contextlib.contextmanager
def _stdout_to_stderr():
    """
    Keep stdout clean: the pipeline prints progress with ``print()``, but the
    agent contract is "stdout is exactly one JSON object".
    """
    real = sys.stdout
    sys.stdout = sys.stderr
    try:
        yield
    finally:
        sys.stdout = real


def cli(args: Any) -> int:
    action = getattr(args, "agent_command", None)
    if action == "describe":
        return emit(describe(with_versions=not getattr(args, "no_versions", False)))
    if action == "scan":
        return emit(
            scan(
                getattr(args, "root", None),
                depth=int(getattr(args, "depth", 3)),
                max_files=int(getattr(args, "max_files", 20000)),
            )
        )
    if action == "ssh-check":
        return emit(ssh_check())
    if action == "plan":
        return emit(plan(getattr(args, "spec", None)))
    if action == "run":
        with _stdout_to_stderr():
            payload = run(
                getattr(args, "spec", None),
                background=bool(getattr(args, "background", False)),
            )
        return emit(payload)
    if action == "status":
        return emit(status(getattr(args, "out", None)))
    if action == "bundle":
        return emit(bundle(getattr(args, "out", None)))
    return emit(_err(f"未知 agent 子命令: {action}"))
