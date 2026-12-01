"""
Paper-ready statistics report for an AsmLens project.

Inputs are the files that already exist in a delivery bundle:
``project.json``, ``chrom.sizes`` / ``ref.chrom.sizes``, ``problems.tsv``,
the two low-coverage attribution TSVs and ``qc.json``.

Outputs (all UTF-8; CSV uses BOM so Excel on Windows shows Chinese correctly):

    report.md            human-readable report
    report.html          self-contained HTML (no external assets)
    report.docx          optional, only when python-docx is installed
    tables/*.csv         one CSV per table, ready to paste into a paper
    methods_zh.txt       methods paragraph (Chinese)
    methods_en.txt       methods paragraph (English)

Everything degrades gracefully: a project without ``qc.json`` still gets the
contiguity / coverage / problem tables and a shorter methods paragraph.
"""

from __future__ import annotations

import csv
import html
import json
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .project import PROJECT_FILENAME, iter_problems, load_project, read_chrom_sizes
from .qc_tools import contiguity_from_sizes

TYPE_ZH: Dict[str, str] = {
    "ZERO_COV": "零覆盖",
    "LOW_COV": "覆盖偏低",
    "ZERO_Q": "组装零覆盖",
    "LOW_Q": "组装覆盖偏低",
    "ZERO_R": "参考零覆盖",
    "LOW_R": "参考覆盖偏低",
    "CRAQ_LOWCOV": "CRAQ 覆盖异常",
    "CRE": "CRAQ 区域错误",
    "CSE": "CRAQ 结构错误",
    "CRH": "CRAQ 区域杂合",
    "CSH": "CRAQ 结构杂合",
    "LOW_QV": "低 QV 区间",
    "ATTR_Q": "组装映射问题",
    "ATTR_R": "参考映射问题",
    "SYRI_SYN": "SyRI 共线",
    "SYRI_INV": "SyRI 倒位",
    "SYRI_TRANS": "SyRI 易位",
    "SYRI_DUP": "SyRI 重复",
    "SYRI_NOTAL": "SyRI 无比对",
    "SYRI_INVTR": "SyRI 倒位易位",
    "SYRI_INVDP": "SyRI 倒位重复",
    "SYRI_CPG": "SyRI 拷贝增加",
    "SYRI_CPL": "SyRI 拷贝丢失",
    "SYRI_TDM": "SyRI 串联重复",
    "SYRI_HDR": "SyRI 高分歧区",
    "COLLINEAR": "共线",
    "INV": "倒位",
    "TRANS": "易位",
    "DUP": "重复",
    "NOTAL": "无比对",
    "GAP_Q": "组装 Gap",
    "GAP_R": "参考 Gap",
}

STATUS_ZH = {
    "both_lowcov": "两边均低覆盖",
    "mapped_not_lowcov": "可映射且对侧正常",
    "unmapped": "无法映射",
}


# --------------------------------------------------------------------------- #
# collect
# --------------------------------------------------------------------------- #


def _fmt_bp(value: Any) -> str:
    try:
        num = float(value)
    except (TypeError, ValueError):
        return "—"
    if num <= 0:
        return "—"
    for unit, limit in (("Gb", 1e9), ("Mb", 1e6), ("kb", 1e3)):
        if num >= limit:
            return f"{num / limit:.2f} {unit}"
    return f"{int(num)} bp"


def _pct(part: float, whole: float) -> str:
    if not whole:
        return "—"
    return f"{part * 100.0 / whole:.3f}%"


def _type_label(key: str) -> str:
    zh = TYPE_ZH.get(key)
    return f"{zh}（{key}）" if zh else key


def _read_attribution(path: Path) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    if not Path(path).is_file():
        return rows
    try:
        with Path(path).open(encoding="utf-8") as fh:
            reader = csv.DictReader(fh, delimiter="\t")
            for row in reader:
                rows.append(row)
    except (OSError, csv.Error):
        return []
    return rows


def _summarize_attribution(rows: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    buckets: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        status = (row.get("status") or "").strip()
        if not status:
            continue
        item = buckets.setdefault(status, {"status": status, "count": 0, "bp": 0})
        item["count"] += 1
        try:
            item["bp"] += max(0, int(float(row.get("length") or 0)))
        except (TypeError, ValueError):
            pass
    order = {"both_lowcov": 0, "mapped_not_lowcov": 1, "unmapped": 2}
    return sorted(buckets.values(), key=lambda x: order.get(x["status"], 9))


def collect(project_dir: Path, *, max_problems: int = 500_000) -> Dict[str, Any]:
    project_dir = Path(project_dir)
    proj = load_project(project_dir)
    root = Path(proj["_root"])

    sizes = read_chrom_sizes(root / (proj.get("chrom_sizes") or "chrom.sizes"))
    ref_rel = proj.get("ref_chrom_sizes")
    ref_sizes: Dict[str, int] = {}
    if ref_rel and (root / ref_rel).is_file():
        ref_sizes = read_chrom_sizes(root / ref_rel)
    genome_bp = sum(sizes.values())
    ref_bp = sum(ref_sizes.values())

    asm_stats = contiguity_from_sizes(sizes)
    ref_stats = contiguity_from_sizes(ref_sizes) if ref_sizes else None

    problems: List[Dict[str, Any]] = []
    truncated = False
    for i, row in enumerate(iter_problems(proj, limit=max_problems + 1)):
        if i >= max_problems:
            truncated = True
            break
        problems.append(row)

    by_type: Dict[str, Dict[str, Any]] = {}
    by_genome: Dict[str, int] = {"query": 0, "ref": 0}
    for p in problems:
        kind = str(p.get("type") or "UNKNOWN")
        item = by_type.setdefault(kind, {"type": kind, "count": 0, "bp": 0})
        item["count"] += 1
        try:
            item["bp"] += int(p.get("length") or 0)
        except (TypeError, ValueError):
            pass
        side = "ref" if kind.endswith("_R") or kind in ("ATTR_R", "GAP_R") else "query"
        by_genome[side] += 1
    by_type_rows = sorted(by_type.values(), key=lambda x: x["count"], reverse=True)

    qc: Dict[str, Any] = {}
    qc_path = root / "qc.json"
    if qc_path.is_file():
        try:
            qc = json.loads(qc_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            qc = {}

    tables = proj.get("tables") or {}
    attr_q2r = _read_attribution(root / tables["query_lowcov_map_to_ref"]) if tables.get("query_lowcov_map_to_ref") else []
    attr_r2q = _read_attribution(root / tables["ref_lowcov_map_to_query"]) if tables.get("ref_lowcov_map_to_query") else []

    bundle: Dict[str, Any] = {}
    bundle_path = root / "bundle.json"
    if bundle_path.is_file():
        try:
            bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            bundle = {}

    longest = sorted(
        problems, key=lambda p: int(p.get("length") or 0), reverse=True
    )[:20]

    return {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "project_dir": str(root),
        "name": proj.get("name") or root.name,
        "app_version": proj.get("version"),
        "assembly": asm_stats,
        "reference": ref_stats,
        "genome_bp": genome_bp,
        "ref_bp": ref_bp,
        "problems": {
            "total": len(problems),
            "truncated": truncated,
            "by_type": by_type_rows,
            "by_genome": by_genome,
            "longest": [
                {
                    "chrom": p.get("chrom"),
                    "start": p.get("start"),
                    "end": p.get("end"),
                    "length": p.get("length"),
                    "type": p.get("type"),
                    "label": p.get("label"),
                }
                for p in longest
            ],
        },
        "qc": qc,
        "attribution": {
            "query_to_ref": _summarize_attribution(attr_q2r),
            "ref_to_query": _summarize_attribution(attr_r2q),
        },
        "bundle": bundle,
        "defaults": proj.get("defaults") or {},
        "tracks": proj.get("tracks") or [],
    }


# --------------------------------------------------------------------------- #
# methods text
# --------------------------------------------------------------------------- #


def _step_index(qc: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    out: Dict[str, Dict[str, Any]] = {}
    for step in qc.get("steps") or []:
        if isinstance(step, dict) and step.get("name"):
            out[str(step["name"])] = step
    return out


def methods_text(ctx: Dict[str, Any], lang: str = "zh") -> str:
    steps = _step_index(ctx.get("qc") or {})
    asm = ctx["assembly"]
    ref = ctx.get("reference")
    params = (ctx.get("bundle") or {}).get("params") or {}
    min_len = params.get("min_length") or 100
    low_depth = params.get("low_max_depth") or 5
    threads = (ctx.get("bundle") or {}).get("threads")
    tools_used: List[str] = []
    parts: List[str] = []

    def has(name: str) -> bool:
        return (steps.get(name) or {}).get("status") == "ok"

    if lang == "zh":
        head = (
            f"使用 AsmLens v{ctx.get('app_version') or '1.0'} 对组装 "
            f"{ctx.get('name') or ''} 进行质量评估"
            f"（组装总长 {_fmt_bp(asm.get('total_bp'))}，"
            f"{asm.get('contigs', 0)} 条序列，N50 {_fmt_bp(asm.get('n50'))}）"
        )
        if ref:
            head += f"，参考基因组总长 {_fmt_bp(ctx.get('ref_bp'))}"
        parts.append(head + "。")
        if has("coverage"):
            tools_used += ["minimap2", "samtools"]
            parts.append(
                "测序读段经 minimap2 比对到组装，使用 samtools depth -a 统计逐碱基深度；"
                f"深度为 0 记为完全缺失，深度 ≤{low_depth} 记为低覆盖，"
                f"最短区间阈值 {min_len} bp。"
            )
        if has("quast"):
            tools_used.append("QUAST")
            parts.append("连续性指标（N50、L50、contig 数、错拼数）使用 QUAST 统计。")
        if has("busco"):
            tools_used.append("BUSCO")
            lineage_name = ((ctx.get("qc") or {}).get("completeness") or {}).get("busco", {}).get("lineage")
            parts.append(
                f"基因空间完整性使用 BUSCO 评估（谱系 {lineage_name or 'odb'}）。"
            )
        if has("merqury"):
            tools_used += ["Merqury", "meryl"]
            k = ((ctx.get("qc") or {}).get("accuracy") or {}).get("k")
            parts.append(
                f"碱基准确性（QV）与 k-mer 完整性使用 Merqury 估计（k={k or 21}）。"
            )
        if has("syri"):
            tools_used += ["MUMmer4", "SyRI"]
            parts.append(
                "组装与参考之间的结构变异使用 nucmer 比对、delta-filter 过滤、"
                "SyRI 鉴定（倒位、易位、重复、无比对区等）。"
            )
        snp_total = ((ctx.get("qc") or {}).get("variants") or {}).get("snp")
        if snp_total is not None:
            parts.append(
                f"参考与组装之间的单核苷酸差异（SNP）使用 MUMmer show-snps 统计，共 {snp_total} 个，"
                "并按 50 kb 窗口汇总为 SNP 密度轨道。"
            )
        if has("craq"):
            tools_used.append("CRAQ")
            parts.append(
                "组装错误（区域错误 CRE、结构错误 CSE、区域/结构杂合 CRH/CSH）"
                "使用 CRAQ 基于读段比对与剪切信号检测。"
            )
        if has("telomere") or has("centromere"):
            tools_used.append("quarTeT")
            parts.append("端粒与着丝粒候选区间使用 quarTeT（TeloExplorer / CentroMiner）预测。")
        if has("repeat"):
            tools_used.append("EDTA")
            parts.append("重复序列注释与覆盖比例使用 EDTA 统计。")
        if ctx.get("attribution", {}).get("query_to_ref") or ctx.get("attribution", {}).get("ref_to_query"):
            parts.append(
                "低覆盖区间通过共线关系跨基因组映射，并按 both_lowcov（两侧均低覆盖）、"
                "mapped_not_lowcov（可映射且对侧正常，提示本侧组装问题）、"
                "unmapped（共线无法映射，提示结构变异或独有区）三类归因。"
            )
        if threads:
            parts.append(f"全部分析使用 {threads} 个线程。")
    else:
        head = (
            f"Assembly quality was evaluated with AsmLens v{ctx.get('app_version') or '1.0'} "
            f"(assembly size {_fmt_bp(asm.get('total_bp'))}, "
            f"{asm.get('contigs', 0)} sequences, N50 {_fmt_bp(asm.get('n50'))})"
        )
        if ref:
            head += f" against a reference of {_fmt_bp(ctx.get('ref_bp'))}"
        parts.append(head + ".")
        if has("coverage"):
            tools_used += ["minimap2", "samtools"]
            parts.append(
                "Reads were mapped with minimap2 and per-base depth was computed with "
                f"`samtools depth -a`; depth 0 was called missing and depth <={low_depth} "
                f"low coverage, with a minimum interval length of {min_len} bp."
            )
        if has("quast"):
            tools_used.append("QUAST")
            parts.append("Contiguity statistics (N50, L50, #contigs, misassemblies) were computed with QUAST.")
        if has("busco"):
            tools_used.append("BUSCO")
            lineage_name = ((ctx.get("qc") or {}).get("completeness") or {}).get("busco", {}).get("lineage")
            parts.append(f"Gene-space completeness was assessed with BUSCO (lineage {lineage_name or 'odb'}).")
        if has("merqury"):
            tools_used += ["Merqury", "meryl"]
            k = ((ctx.get("qc") or {}).get("accuracy") or {}).get("k")
            parts.append(f"Base accuracy (QV) and k-mer completeness were estimated with Merqury (k={k or 21}).")
        if has("syri"):
            tools_used += ["MUMmer4", "SyRI"]
            parts.append(
                "Structural variation between assembly and reference was identified with "
                "nucmer/delta-filter and SyRI (inversions, translocations, duplications, "
                "unaligned regions)."
            )
        if has("craq"):
            tools_used.append("CRAQ")
            parts.append(
                "Assembly errors (regional errors CRE, structural errors CSE, regional and "
                "structural heterozygosity CRH/CSH) were detected with CRAQ from read "
                "alignments and clipping signals."
            )
        if has("telomere") or has("centromere"):
            tools_used.append("quarTeT")
            parts.append("Telomeres and centromere candidates were predicted with quarTeT (TeloExplorer / CentroMiner).")
        if has("repeat"):
            tools_used.append("EDTA")
            parts.append("Repeat annotation and repeat coverage were summarised with EDTA.")
        if ctx.get("attribution", {}).get("query_to_ref") or ctx.get("attribution", {}).get("ref_to_query"):
            parts.append(
                "Low-coverage intervals were projected across genomes through collinear "
                "blocks and attributed as both_lowcov, mapped_not_lowcov (assembly-side "
                "problem) or unmapped (structural variation / unique region)."
            )
        if threads:
            parts.append(f"All analyses used {threads} threads.")

    tools_used = [t for t in dict.fromkeys(tools_used) if t]
    if tools_used:
        sep = "、" if lang == "zh" else ", "
        parts.append(("涉及工具：" if lang == "zh" else "Tools used: ") + sep.join(tools_used) + ".")
    return "\n\n".join(parts)


# --------------------------------------------------------------------------- #
# tables
# --------------------------------------------------------------------------- #


def build_tables(ctx: Dict[str, Any]) -> List[Dict[str, Any]]:
    """[{id, title, header, rows}] — reused by md/html/docx/csv."""
    asm = ctx["assembly"]
    ref = ctx.get("reference")
    qc = ctx.get("qc") or {}
    tables: List[Dict[str, Any]] = []

    t1_header = ["指标", "组装"] + (["参考"] if ref else [])
    t1_rows = [
        ["序列数", str(asm.get("contigs", "—"))] + ([str(ref.get("contigs", "—"))] if ref else []),
        ["总长 (bp)", str(asm.get("total_bp", "—"))] + ([str(ref.get("total_bp", "—"))] if ref else []),
        ["最长序列 (bp)", str(asm.get("largest_bp", "—"))] + ([str(ref.get("largest_bp", "—"))] if ref else []),
        ["N50 (bp)", str(asm.get("n50", "—"))] + ([str(ref.get("n50", "—"))] if ref else []),
        ["L50", str(asm.get("l50", "—"))] + ([str(ref.get("l50", "—"))] if ref else []),
        ["auN (bp)", str(asm.get("auN", "—"))] + ([str(ref.get("auN", "—"))] if ref else []),
    ]
    cont = qc.get("contiguity") or {}
    if cont.get("gaps") is not None:
        t1_rows.append(
            ["Gap (N) 数", str(cont.get("gaps"))] + (["—"] if ref else [])
        )
    if cont.get("gap_bp") is not None:
        t1_rows.append(
            ["Gap 总长 (bp)", str(cont.get("gap_bp"))] + (["—"] if ref else [])
        )
    if cont.get("gc_pct") is not None:
        t1_rows.append(["GC (%)", f"{cont.get('gc_pct')}"] + (["—"] if ref else []))
    tables.append({"id": "table1_assembly", "title": "表 1 组装连续性概况", "header": t1_header, "rows": t1_rows})

    by_type = ctx["problems"]["by_type"]
    t2_rows = []
    for item in by_type:
        t2_rows.append([
            _type_label(str(item["type"])),
            str(item["count"]),
            _fmt_bp(item["bp"]),
            _pct(float(item["bp"]), float(ctx.get("genome_bp") or 0)),
        ])
    tables.append(
        {
            "id": "table2_problem_regions",
            "title": "表 2 问题区间统计",
            "header": ["类型", "区间数", "总长度", "占组装比例"],
            "rows": t2_rows,
        }
    )

    attr_rows = []
    for label, key in (("组装→参考", "query_to_ref"), ("参考→组装", "ref_to_query")):
        for item in ctx["attribution"].get(key) or []:
            attr_rows.append([
                label,
                STATUS_ZH.get(item["status"], item["status"]),
                str(item["count"]),
                _fmt_bp(item["bp"]),
            ])
    if attr_rows:
        tables.append(
            {
                "id": "table3_lowcov_attribution",
                "title": "表 3 低覆盖区间跨基因组归因",
                "header": ["方向", "归因", "区间数", "总长度"],
                "rows": attr_rows,
            }
        )

    syn = (qc.get("synteny") or {}).get("syri") or {}
    if syn:
        total = sum(int(v) for v in syn.values())
        tables.append(
            {
                "id": "table4_syri",
                "title": "表 4 结构变异（SyRI）",
                "header": ["类型", "数量", "占比"],
                "rows": [
                    [str(k).upper(), str(v), _pct(float(v), float(total))]
                    for k, v in sorted(syn.items(), key=lambda kv: -int(kv[1]))
                ],
            }
        )

    craq = (qc.get("assembly_errors") or {}).get("craq") or {}
    if craq:
        tables.append(
            {
                "id": "table5_craq",
                "title": "表 5 组装错误（CRAQ）",
                "header": ["类型", "数量"],
                "rows": [[str(k).upper(), str(v)] for k, v in sorted(craq.items())],
            }
        )

    steps = qc.get("steps") or []
    if steps:
        rows = []
        for step in steps:
            rows.append([
                str(step.get("group") or ""),
                str(step.get("name") or ""),
                str(step.get("tool") or "—"),
                str(step.get("version") or "—"),
                str(step.get("status") or ""),
                f"{step.get('seconds') or 0}",
            ])
        tables.append(
            {
                "id": "table6_tools",
                "title": "表 6 工具、版本与运行状态",
                "header": ["组", "步骤", "工具", "版本", "状态", "耗时 (s)"],
                "rows": rows,
            }
        )

    cent = qc.get("centromere") or {}
    tel = qc.get("telomere") or {}
    rep = qc.get("repeats") or {}
    var = qc.get("variants") or {}
    misc = []
    if var.get("snp") is not None:
        misc.append(["SNP 数（MUMmer show-snps）", str(var.get("snp"))])
    if tel:
        misc.append(["端粒末端数", f"{tel.get('ends', '—')}（{tel.get('chromosomes', '—')} 条染色体）"])
    if cent:
        misc.append(["着丝粒候选数", f"{cent.get('candidates_total', '—')}（采用 {cent.get('picked', 0)}）"])
    if rep:
        misc.append(["重复序列占比", f"{rep.get('te_pct', '—')}%"])
    if misc:
        tables.append(
            {
                "id": "table7_t2t_repeats",
                "title": "表 7 端粒 / 着丝粒 / 重复序列",
                "header": ["指标", "数值"],
                "rows": misc,
            }
        )

    longest = ctx["problems"]["longest"]
    if longest:
        tables.append(
            {
                "id": "table8_longest_regions",
                "title": "表 8 最长的 20 个问题区间",
                "header": ["染色体", "起始 (1-based)", "终止", "长度 (bp)", "类型", "标签"],
                "rows": [
                    [
                        str(p.get("chrom") or ""),
                        str(p.get("start") or ""),
                        str(p.get("end") or ""),
                        str(p.get("length") or ""),
                        _type_label(str(p.get("type") or "")),
                        str(p.get("label") or ""),
                    ]
                    for p in longest
                ],
            }
        )
    return tables


# --------------------------------------------------------------------------- #
# renderers
# --------------------------------------------------------------------------- #


def _md_table(header: Sequence[str], rows: Sequence[Sequence[str]]) -> str:
    lines = ["| " + " | ".join(header) + " |"]
    lines.append("|" + "|".join(["---"] * len(header)) + "|")
    for row in rows:
        lines.append("| " + " | ".join(cell.replace("|", "\\|") for cell in row) + " |")
    return "\n".join(lines)


def render_markdown(ctx: Dict[str, Any], tables: Sequence[Dict[str, Any]], langs: Sequence[str]) -> str:
    out: List[str] = []
    out.append(f"# {ctx['name']} · 组装质量统计报告")
    out.append("")
    out.append(f"- 生成时间：{ctx['generated_at']}")
    out.append(f"- 工程目录：`{ctx['project_dir']}`")
    out.append(
        f"- 组装：{_fmt_bp(ctx['assembly'].get('total_bp'))}，"
        f"{ctx['assembly'].get('contigs', '—')} 条序列，N50 {_fmt_bp(ctx['assembly'].get('n50'))}"
    )
    if ctx.get("reference"):
        out.append(f"- 参考：{_fmt_bp(ctx.get('ref_bp'))}")
    out.append("")
    for table in tables:
        out.append(f"## {table['title']}")
        out.append("")
        out.append(_md_table(table["header"], table["rows"]) if table["rows"] else "（无数据）")
        out.append("")
    for lang in langs:
        out.append("## " + ("方法（中文）" if lang == "zh" else "Methods (English)"))
        out.append("")
        for para in methods_text(ctx, lang).split("\n\n"):
            out.append(para)
            out.append("")
    if ctx["problems"]["truncated"]:
        out.append("> 注：问题区间数量超过统计上限，表 2/表 8 为截断结果。")
    return "\n".join(out).rstrip() + "\n"


HTML_CSS = """
body{font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;margin:2rem auto;max-width:1100px;
color:#1a1f24;line-height:1.6;padding:0 1rem}
h1{font-size:1.5rem;border-bottom:2px solid #e3e9ee;padding-bottom:.4rem}
h2{font-size:1.1rem;margin-top:2rem;color:#0b6e99}
table{border-collapse:collapse;margin:.6rem 0 1.4rem;font-size:.86rem;width:100%}
th,td{border:1px solid #d5dde5;padding:.35rem .55rem;text-align:left}
th{background:#f4f7fa}
tr:nth-child(even) td{background:#fbfcfd}
.meta{color:#5c6b7a;font-size:.85rem}
.note{background:#fff8e1;border-left:3px solid #f1c40f;padding:.5rem .8rem;font-size:.85rem}
code{background:#f4f7fa;padding:.1rem .3rem;border-radius:3px}
"""


def render_html(ctx: Dict[str, Any], tables: Sequence[Dict[str, Any]], langs: Sequence[str]) -> str:
    e = html.escape
    parts: List[str] = []
    parts.append("<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">")
    parts.append(f"<title>{e(ctx['name'])} · 组装质量统计报告</title>")
    parts.append(f"<style>{HTML_CSS}</style></head><body>")
    parts.append(f"<h1>{e(ctx['name'])} · 组装质量统计报告</h1>")
    parts.append("<p class=\"meta\">")
    parts.append(f"生成时间：{e(ctx['generated_at'])}<br>")
    parts.append(f"工程目录：<code>{e(ctx['project_dir'])}</code><br>")
    parts.append(
        f"组装：{e(_fmt_bp(ctx['assembly'].get('total_bp')))}，"
        f"{ctx['assembly'].get('contigs', '—')} 条序列，"
        f"N50 {e(_fmt_bp(ctx['assembly'].get('n50')))}"
    )
    if ctx.get("reference"):
        parts.append(f"<br>参考：{e(_fmt_bp(ctx.get('ref_bp')))}")
    parts.append("</p>")

    if ctx["problems"]["truncated"]:
        parts.append("<p class=\"note\">问题区间数量超过统计上限，表格为截断结果。</p>")

    for table in tables:
        parts.append(f"<h2>{e(table['title'])}</h2>")
        if not table["rows"]:
            parts.append("<p class=\"meta\">（无数据）</p>")
            continue
        parts.append("<table><thead><tr>")
        parts.extend(f"<th>{e(str(h))}</th>" for h in table["header"])
        parts.append("</tr></thead><tbody>")
        for row in table["rows"]:
            parts.append("<tr>")
            parts.extend(f"<td>{e(str(cell))}</td>" for cell in row)
            parts.append("</tr>")
        parts.append("</tbody></table>")

    for lang in langs:
        title = "方法（中文）" if lang == "zh" else "Methods (English)"
        parts.append(f"<h2>{title}</h2>")
        for para in methods_text(ctx, lang).split("\n\n"):
            parts.append(f"<p>{e(para)}</p>")
    parts.append("</body></html>")
    return "".join(parts)


def write_csvs(tables: Sequence[Dict[str, Any]], out_dir: Path) -> List[str]:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    written: List[str] = []
    for table in tables:
        path = out_dir / f"{table['id']}.csv"
        with path.open("w", encoding="utf-8-sig", newline="") as fh:
            writer = csv.writer(fh)
            writer.writerow(list(table["header"]))
            for row in table["rows"]:
                writer.writerow(list(row))
        written.append(str(path))
    return written


def render_docx(
    ctx: Dict[str, Any],
    tables: Sequence[Dict[str, Any]],
    langs: Sequence[str],
    path: Path,
) -> Tuple[bool, Optional[str]]:
    """Optional DOCX; returns (written, reason_if_not)."""
    try:
        from docx import Document  # type: ignore
    except Exception:  # noqa: BLE001
        return False, "python-docx 未安装（pip install python-docx）"
    try:
        doc = Document()
        doc.add_heading(f"{ctx['name']} · 组装质量统计报告", level=0)
        doc.add_paragraph(
            f"生成时间：{ctx['generated_at']}\n工程目录：{ctx['project_dir']}\n"
            f"组装：{_fmt_bp(ctx['assembly'].get('total_bp'))}，"
            f"{ctx['assembly'].get('contigs', '—')} 条序列，"
            f"N50 {_fmt_bp(ctx['assembly'].get('n50'))}"
        )
        if ctx.get("reference"):
            doc.add_paragraph(f"参考：{_fmt_bp(ctx.get('ref_bp'))}")
        for table in tables:
            doc.add_heading(table["title"], level=1)
            if not table["rows"]:
                doc.add_paragraph("（无数据）")
                continue
            t = doc.add_table(rows=1, cols=len(table["header"]))
            t.style = "Table Grid"
            for i, head in enumerate(table["header"]):
                cell = t.rows[0].cells[i]
                cell.text = str(head)
                for paragraph in cell.paragraphs:
                    for run in paragraph.runs:
                        run.bold = True
            for row in table["rows"]:
                cells = t.add_row().cells
                for i, value in enumerate(row):
                    cells[i].text = str(value)
        for lang in langs:
            doc.add_heading("方法（中文）" if lang == "zh" else "Methods (English)", level=1)
            for para in methods_text(ctx, lang).split("\n\n"):
                doc.add_paragraph(para)
        path.parent.mkdir(parents=True, exist_ok=True)
        doc.save(str(path))
        return True, None
    except Exception as exc:  # noqa: BLE001
        return False, f"{type(exc).__name__}: {exc}"


# --------------------------------------------------------------------------- #
# entry point
# --------------------------------------------------------------------------- #


def generate(
    project_dir: Path,
    out_dir: Optional[Path] = None,
    *,
    langs: Sequence[str] = ("zh",),
    docx: bool = True,
) -> Dict[str, Any]:
    project_dir = Path(project_dir)
    if not (project_dir / PROJECT_FILENAME).is_file():
        raise FileNotFoundError(f"缺少 {PROJECT_FILENAME}: {project_dir}")
    out_dir = Path(out_dir) if out_dir else project_dir / "report"
    out_dir.mkdir(parents=True, exist_ok=True)

    ctx = collect(project_dir)
    tables = build_tables(ctx)
    written: List[str] = []

    md_path = out_dir / "report.md"
    md_path.write_text(render_markdown(ctx, tables, langs), encoding="utf-8")
    written.append(str(md_path))

    html_path = out_dir / "report.html"
    html_path.write_text(render_html(ctx, tables, langs), encoding="utf-8")
    written.append(str(html_path))

    written.extend(write_csvs(tables, out_dir / "tables"))

    for lang in langs:
        path = out_dir / f"methods_{lang}.txt"
        path.write_text(methods_text(ctx, lang) + "\n", encoding="utf-8")
        written.append(str(path))

    docx_written = False
    docx_reason = None
    if docx:
        docx_written, docx_reason = render_docx(ctx, tables, langs, out_dir / "report.docx")
        if docx_written:
            written.append(str(out_dir / "report.docx"))

    return {
        "ok": True,
        "project": str(project_dir),
        "out": str(out_dir),
        "files": written,
        "docx": docx_written,
        "docx_skipped_reason": docx_reason,
        "tables": [t["id"] for t in tables],
        "problem_total": ctx["problems"]["total"],
        "truncated": ctx["problems"]["truncated"],
        "qc_available": bool(ctx.get("qc")),
    }
