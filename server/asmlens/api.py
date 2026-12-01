"""FastAPI server for AsmLens projects."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import APP_NAME, APP_NAME_ZH, GITHUB_REPO, UPDATE_CHECK_URL, __version__
from . import binpack
from .project import (
    count_problems,
    list_problems,
    load_project,
    query_bed,
    query_bedgraph,
    read_chrom_sizes,
    resolve_problem_types,
    track_path,
)
from . import workspace


def web_dir() -> Path:
    """Locate web assets (repo checkout or PyInstaller freeze)."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        cand = Path(sys._MEIPASS) / "web"
        if cand.is_dir():
            return cand
    # repo_root/web — package lives in server/asmlens
    return Path(__file__).resolve().parents[2] / "web"


def _parse_tag(tag: str) -> str:
    return str(tag or "").lstrip("vV").strip()


def _version_tuple(v: str) -> tuple:
    parts = []
    for chunk in _parse_tag(v).split("."):
        num = ""
        for ch in chunk:
            if ch.isdigit():
                num += ch
            else:
                break
        parts.append(int(num) if num else 0)
    while len(parts) < 3:
        parts.append(0)
    return tuple(parts[:3])


def pick_bedgraph_level(root: Path, meta: Dict[str, Any], span: int) -> Optional[Path]:
    """Choose the coarsest level that still gives ~2 bins per screen pixel."""
    levels = meta.get("levels") or []
    if not levels:
        return None
    target = 3000
    chosen = levels[-1]
    for item in levels:
        try:
            bin_size = int(item.get("level") or 0)
        except (TypeError, ValueError):
            continue
        if bin_size and span / bin_size <= target:
            chosen = item
            break
    path = Path(root) / str(chosen.get("file") or "")
    return path if path.is_file() else None


_BLOCK_CACHE: Dict[str, Any] = {}


def _project_blocks(root: Path) -> list:
    """Load query↔ref alignment blocks (PAF or coords) once per project."""
    key = str(root)
    paf = root / "ref_vs_query.paf"
    coords = root / "ref_vs_query.coords"
    src = paf if paf.is_file() else coords
    if not src.is_file():
        return []
    stamp = (str(src), src.stat().st_mtime_ns)
    if _BLOCK_CACHE.get("key") == key and _BLOCK_CACHE.get("stamp") == stamp:
        return _BLOCK_CACHE.get("blocks") or []
    from .align_genomes import coords_to_intervals, paf_to_intervals

    rows = paf_to_intervals(paf) if src == paf else coords_to_intervals(coords)
    blocks = [
        {
            "q_chrom": r["q_chrom"], "q_start": r["q_start"], "q_end": r["q_end"],
            "r_chrom": r["r_chrom"], "r_start": r["r_start"], "r_end": r["r_end"],
        }
        for r in rows
    ]
    _BLOCK_CACHE.update({"key": key, "stamp": stamp, "blocks": blocks})
    return blocks


def create_app(project_dir: Path) -> FastAPI:
    project_dir = Path(project_dir).resolve()
    app = FastAPI(title=APP_NAME, version=__version__)
    state: Dict[str, Any] = {"project_dir": project_dir}

    def project() -> Dict[str, Any]:
        return load_project(state["project_dir"])

    @app.get("/api/health")
    def health() -> Dict[str, str]:
        return {"status": "ok", "version": __version__}

    @app.get("/api/version")
    def get_version() -> Dict[str, Any]:
        return {
            "name": APP_NAME,
            "name_zh": APP_NAME_ZH,
            "version": __version__,
            "github": f"https://github.com/{GITHUB_REPO}",
            "meaning": (
                "AsmLens = Assembly Lens（组装透镜）："
                "像透镜一样聚焦查看基因组组装的问题区间（覆盖度/归因/CRAQ/QV），"
                "而不是整条基因组浏览器。"
            ),
        }

    @app.get("/api/updates/check")
    def check_updates() -> Dict[str, Any]:
        """Compare local version with GitHub latest release."""
        import json as _json
        import urllib.error
        import urllib.request

        out: Dict[str, Any] = {
            "current": __version__,
            "latest": None,
            "update_available": False,
            "html_url": None,
            "download_url": None,
            "name": None,
            "body": None,
            "error": None,
        }
        try:
            req = urllib.request.Request(
                UPDATE_CHECK_URL,
                headers={"Accept": "application/vnd.github+json", "User-Agent": f"AsmLens/{__version__}"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = _json.loads(resp.read().decode("utf-8"))
            latest = _parse_tag(data.get("tag_name") or "")
            out["latest"] = latest or None
            out["html_url"] = data.get("html_url")
            out["name"] = data.get("name")
            out["body"] = (data.get("body") or "")[:2000]
            assets = data.get("assets") or []
            # Prefer Windows zip/exe asset if present
            for asset in assets:
                name = str(asset.get("name") or "").lower()
                if name.endswith(".zip") or name.endswith(".exe"):
                    out["download_url"] = asset.get("browser_download_url")
                    break
            if not out["download_url"] and out["html_url"]:
                out["download_url"] = out["html_url"]
            if latest:
                out["update_available"] = _version_tuple(latest) > _version_tuple(__version__)
        except urllib.error.HTTPError as exc:
            out["error"] = f"GitHub HTTP {exc.code}"
        except Exception as exc:  # noqa: BLE001
            out["error"] = str(exc)
        return out

    @app.get("/api/project")
    def get_project() -> Dict[str, Any]:
        p = project()
        root = Path(p["_root"])
        # Tolerate hand-made / legacy projects with a missing, renamed or
        # malformed chrom.sizes — an exception here would blank the whole UI.
        def _read_sizes(path: Path) -> Dict[str, int]:
            try:
                return read_chrom_sizes(path)
            except (OSError, ValueError):
                return {}

        chrom_sizes_rel = p.get("chrom_sizes") or "chrom.sizes"
        sizes: Dict[str, int] = {}
        for cand in (
            root / chrom_sizes_rel,
            root / "chrom.sizes",
            root / "query.fa.fai",
            root / "ref.fa.fai",
        ):
            if not cand.is_file():
                continue
            sizes = _read_sizes(cand)
            if sizes:
                break
        from .project import parse_fai, write_chrom_sizes

        ref_sizes: Dict[str, int] = {}
        ref_rel = p.get("ref_chrom_sizes")
        if ref_rel:
            ref_path = root / ref_rel
            if ref_path.is_file():
                ref_sizes = _read_sizes(ref_path)
        if not ref_sizes and (root / "ref.chrom.sizes").is_file():
            ref_sizes = _read_sizes(root / "ref.chrom.sizes")
        if not ref_sizes and (root / "ref.fa.fai").is_file():
            try:
                ref_sizes = parse_fai(root / "ref.fa.fai")
            except (OSError, ValueError):
                ref_sizes = {}
            # backfill missing ref.chrom.sizes so desktop/bundles keep reference
            if ref_sizes:
                try:
                    write_chrom_sizes(root / "ref.chrom.sizes", ref_sizes)
                    if not p.get("ref_chrom_sizes"):
                        p["ref_chrom_sizes"] = "ref.chrom.sizes"
                        from .project import save_project
                        save_project(root, {k: v for k, v in p.items() if not str(k).startswith("_")})
                except OSError:
                    pass
        tracks = p.get("tracks", []) or []
        has_ref_track = any(
            (t.get("genome") == "ref")
            or str(t.get("kind") or "").endswith("_R")
            or str(t.get("id") or "").startswith("ref_")
            or "ref_" in str(t.get("id") or "")
            for t in tracks
        )
        return {
            "name": p.get("name"),
            "version": p.get("version"),
            "app_version": __version__,
            "empty": bool(p.get("empty")) or len(sizes) == 0,
            "tracks": tracks,
            "tables": p.get("tables", {}),
            "defaults": p.get("defaults", {}),
            "summary": p.get("summary", {}),
            "chromosomes": [{"id": c, "length": n} for c, n in sizes.items()],
            "ref_chromosomes": [{"id": c, "length": n} for c, n in ref_sizes.items()],
            "chrom_pairs": p.get("chrom_pairs") or {},
            "read_pack": p.get("read_pack") or {},
            "has_ref": len(ref_sizes) > 0 or has_ref_track,
            "problem_count": count_problems(p),
        }

    @app.get("/api/problems")
    def get_problems(
        chrom: Optional[str] = None,
        chroms: Optional[str] = None,
        type: Optional[str] = Query(None, alias="type"),
        types: Optional[str] = None,
        category: Optional[str] = None,
        limit: int = 5000,
    ) -> List[Dict[str, Any]]:
        """Fetch problems with optional chrom / type / category filters (streamed)."""
        chrom_set = None
        if chroms:
            chrom_set = {c.strip() for c in chroms.split(",") if c.strip()}
        elif chrom:
            chrom_set = {chrom}
        type_set = resolve_problem_types(type, types, category)
        return list_problems(
            project(),
            chroms=chrom_set,
            types=type_set,
            limit=max(1, min(limit, 100000)),
        )

    @app.get("/api/tables/{table_name}")
    def get_table(
        table_name: str,
        chrom: Optional[str] = None,
        chroms: Optional[str] = None,
        limit: int = 100000,
    ) -> List[Dict[str, Any]]:
        """Read a project TSV table (e.g. query_lowcov_map_to_ref)."""
        p = project()
        tables = p.get("tables") or {}
        rel = tables.get(table_name)
        if not rel:
            # allow direct filename under project root
            cand = Path(p["_root"]) / f"{table_name}.tsv"
            if not cand.is_file():
                raise HTTPException(404, f"Unknown table {table_name}")
            path = cand
        else:
            path = Path(p["_root"]) / rel
        if not path.is_file():
            raise HTTPException(404, f"Missing table file {path.name}")
        chrom_set = None
        if chroms:
            chrom_set = {c.strip() for c in chroms.split(",") if c.strip()}
        elif chrom:
            chrom_set = {chrom}
        rows: List[Dict[str, Any]] = []
        with path.open(encoding="utf-8") as fh:
            reader = csv.DictReader(fh, delimiter="\t")
            for row in reader:
                if chrom_set and row.get("chrom") not in chrom_set:
                    continue
                for key in ("start", "end", "length", "mapped_bp", "other_lowcov_bp",
                            "primary_other_start", "primary_other_end"):
                    if key in row and row[key] not in (None, ""):
                        try:
                            row[key] = int(float(row[key]))
                        except ValueError:
                            pass
                for key in ("mapped_frac", "primary_identity"):
                    if key in row and row[key] not in (None, ""):
                        try:
                            row[key] = float(row[key])
                        except ValueError:
                            pass
                if "mapped" in row:
                    row["mapped"] = str(row["mapped"]).lower() in ("1", "true", "yes")
                rows.append(row)
                if len(rows) >= limit:
                    break
        return rows

    @app.get("/api/summary")
    def get_summary() -> Dict[str, Any]:
        p = project()
        root = Path(p["_root"])
        if p.get("summary"):
            return p["summary"]
        sp = root / "summary.json"
        if sp.is_file():
            return json.loads(sp.read_text(encoding="utf-8"))
        return {}

    @app.get("/api/qc")
    def get_qc() -> Dict[str, Any]:
        """External QC report (qc.json) written by the analysis pipeline."""
        root = Path(state["project_dir"])
        path = root / "qc.json"
        if not path.is_file():
            return {"available": False, "qc": None}
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"available": False, "qc": None, "error": str(exc)}
        return {"available": True, "qc": data}

    @app.get("/api/agent/capabilities")
    def agent_capabilities(versions: bool = False) -> Dict[str, Any]:
        """Machine-readable capability manifest for the desktop chat / an agent."""
        from . import agent

        return agent.describe(with_versions=bool(versions))

    @app.get("/api/workspace")
    def get_workspace() -> Dict[str, Any]:
        """Persistent project list + cache stats."""
        stats = workspace.cache_stats()
        stats["current_path"] = str(state["project_dir"])
        return stats

    @app.post("/api/workspace/open/{project_id}")
    def open_saved_project(project_id: str) -> Dict[str, Any]:
        entry = workspace.get_project_entry(project_id)
        if not entry:
            raise HTTPException(404, f"未找到本地工程 {project_id}")
        project_dir = Path(entry["project_dir"])
        if not (project_dir / "project.json").is_file():
            raise HTTPException(404, "本地工程文件已丢失，请重新导入交付包")
        state["project_dir"] = project_dir.resolve()
        # bump opened_at
        entry["opened_at"] = workspace._now_iso()
        workspace._upsert_entry(entry)
        p = project()
        return {
            "ok": True,
            "id": project_id,
            "name": p.get("name") or entry.get("name"),
            "path": str(state["project_dir"]),
            "problem_count": count_problems(p),
            "reused": True,
        }

    @app.delete("/api/workspace/projects/{project_id}")
    def delete_saved_project(project_id: str) -> Dict[str, Any]:
        entry = workspace.get_project_entry(project_id)
        if not entry:
            raise HTTPException(404, f"未找到本地工程 {project_id}")
        cur = Path(state["project_dir"]).resolve()
        was_current = False
        try:
            was_current = Path(entry.get("project_dir") or "").resolve() == cur
        except OSError:
            was_current = False
        info = workspace.remove_project(project_id, delete_files=True)
        if was_current:
            state["project_dir"] = workspace.ensure_empty_project()
            info["switched_to_empty"] = True
        return info

    @app.post("/api/workspace/cache/clear")
    def clear_workspace_cache(mode: str = Query("temp")) -> Dict[str, Any]:
        """
        mode=temp  — remove tempfile asmlens_* leftovers
        mode=all   — remove all imported project caches (except keep_current)
        mode=orphans — same as clearing imports not in registry (handled in all)
        """
        mode = (mode or "temp").lower()
        if mode == "temp":
            return workspace.clear_temp_cache()
        if mode in ("all", "imports"):
            keep = []
            cur = Path(state["project_dir"]).resolve()
            for item in workspace.list_projects():
                try:
                    if Path(item["project_dir"]).resolve() == cur:
                        keep.append(item["id"])
                except (OSError, KeyError):
                    continue
            out = workspace.clear_all_imports(keep_ids=keep)
            out["kept_current"] = keep
            # also sweep temp
            tmp = workspace.clear_temp_cache()
            out["temp"] = tmp
            out["bytes_freed"] = int(out.get("bytes_freed") or 0) + int(tmp.get("bytes_freed") or 0)
            return out
        raise HTTPException(400, "mode 应为 temp 或 all")

    @app.post("/api/open_bundle")
    async def open_bundle(file: UploadFile = File(...)) -> Dict[str, Any]:
        """Import delivery zip into persistent workspace (reuse if already imported)."""
        name = file.filename or "bundle.zip"
        if not name.lower().endswith(".zip"):
            raise HTTPException(400, "请选择 asmlens_bundle_*.zip 交付包")
        data = await file.read()
        try:
            project_dir, entry, reused = workspace.import_bundle_bytes(data, source_name=name)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        state["project_dir"] = Path(project_dir).resolve()
        p = project()
        return {
            "ok": True,
            "id": entry.get("id"),
            "name": p.get("name") or entry.get("name"),
            "path": str(state["project_dir"]),
            "problem_count": count_problems(p),
            "reused": reused,
            "cache_dir": entry.get("cache_dir"),
        }

    @app.get("/api/tracks/{track_id}")
    def get_track(
        track_id: str,
        chrom: str,
        start: int = Query(0, ge=0),
        end: int = Query(..., gt=0),
        limit: int = 50000,
    ) -> Dict[str, Any]:
        p = project()
        try:
            path = track_path(p, track_id)
        except KeyError:
            raise HTTPException(404, f"Unknown track {track_id}")
        meta = next(t for t in p["tracks"] if t["id"] == track_id)
        if end <= start:
            raise HTTPException(400, "end must be > start")
        if meta.get("type") == "bedgraph":
            level_path = pick_bedgraph_level(Path(p["_root"]), meta, end - start)
            if level_path is not None:
                path = level_path
            feats = query_bedgraph(path, chrom, start, end, limit=limit)
        else:
            feats = query_bed(path, chrom=chrom, start=start, end=end, limit=limit)
        return {"track": meta, "features": feats}

    @app.get("/api/map_interval")
    def map_interval(
        chrom: str,
        start: int = Query(0, ge=0),
        end: int = Query(..., gt=0),
        frm: str = "query",
        to: str = "ref",
    ) -> Dict[str, Any]:
        """Map an interval through real alignment blocks (not proportional)."""
        p = project()
        blocks = _project_blocks(Path(p["_root"]))
        if frm == to or not blocks:
            return {"ok": False}
        src_key = "q" if frm == "query" else "r"
        dst_key = "r" if to == "ref" else "q"
        hits = []
        for b in blocks:
            if b[f"{src_key}_chrom"] != chrom:
                continue
            s0, s1 = b[f"{src_key}_start"], b[f"{src_key}_end"]
            ov0, ov1 = max(start, s0), min(end, s1)
            if ov1 <= ov0 or s1 <= s0:
                continue
            d0, d1 = b[f"{dst_key}_start"], b[f"{dst_key}_end"]
            span_s = s1 - s0
            span_d = d1 - d0
            t0 = d0 + (ov0 - s0) / span_s * span_d
            t1 = d0 + (ov1 - s0) / span_s * span_d
            hits.append((b[f"{dst_key}_chrom"], min(t0, t1), max(t0, t1)))
        if not hits:
            return {"ok": False}
        target_chrom = max({h[0] for h in hits}, key=lambda c: sum(1 for h in hits if h[0] == c))
        same = [h for h in hits if h[0] == target_chrom]
        return {
            "ok": True,
            "chrom": target_chrom,
            "start": int(min(h[1] for h in same)),
            "end": int(max(h[2] for h in same)),
            "blocks": len(same),
        }

    @app.get("/api/circos")
    def get_circos(genome: str = "query", level: int = 10000) -> Dict[str, Any]:
        """Whole-genome series for the circular plot (coverage bins)."""
        proj = state.get("project") or {}
        proj_dir = Path(state["project_dir"])
        bins_dir = proj_dir / "bins"
        sizes_key = "ref_chrom_sizes" if genome == "ref" else "chrom_sizes"
        sizes = proj.get(sizes_key) or {}
        if isinstance(sizes, str):
            try:
                sizes = read_chrom_sizes(proj_dir / sizes)
            except (OSError, ValueError):
                sizes = {}
        if not sizes:
            try:
                sizes = read_chrom_sizes(Path(state["project_dir"]) / ("ref.chrom.sizes" if genome == "ref" else "query.chrom.sizes"))
            except (OSError, ValueError):
                sizes = {}
        prefix = "ref" if genome == "ref" else "query"
        wanted = [f"{prefix}_coverage", f"{prefix}_coverage_hifi", f"{prefix}_coverage_ont"]
        out: Dict[str, Any] = {}
        for tid in wanted:
            idx = bins_dir / f"{tid}.json"
            if not idx.is_file():
                continue
            series = {}
            try:
                meta = json.loads(idx.read_text(encoding="utf-8"))
                lv = (meta.get("levels") or {}).get(str(level)) or {}
                bin_size = int(lv.get("bin") or level)
                lens = {c: int(v.get("count", 0)) * bin_size
                        for c, v in (lv.get("chroms") or {}).items()}
            except (OSError, ValueError):
                lens = {}
            for chrom, length in (lens or sizes or {}).items():
                try:
                    res = binpack.query_bins(idx, chrom=chrom, start=0, end=int(length), level=level)
                except (OSError, ValueError, KeyError):
                    res = None
                if res:
                    series[chrom] = res
            if series:
                out[tid] = series
        gc = {}
        for key in ("query", "ref"):
            f = proj_dir / "bins" / f"gc_{key}.json"
            if f.is_file():
                try:
                    gc[key] = json.loads(f.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    pass
        return {"ok": True, "genome": genome, "level": level, "tracks": out, "gc": gc, "lengths": sizes}

    @app.get("/api/bins")
    def get_bins(
        track: str,
        chrom: str,
        start: int = Query(0, ge=0),
        end: int = Query(..., gt=0),
        level: int = 0,
    ) -> Dict[str, Any]:
        """uint16 multi-resolution coverage bins (compact, seekable)."""
        p = project()
        meta = next((t for t in p["tracks"] if t["id"] == track), None)
        bins = (meta or {}).get("bins") or {}
        if not bins.get("index"):
            raise HTTPException(404, f"No bins for track {track}")
        from .binpack import query_bins

        res = query_bins(
            Path(p["_root"]) / bins["index"],
            chrom=chrom,
            start=start,
            end=end,
            level=level or None,
        )
        if not res:
            raise HTTPException(404, "No bins in range")
        return res

    @app.get("/api/reads")
    def get_reads(
        genome: str,
        read_type: str,
        chrom: str,
        start: int = Query(0, ge=0),
        end: int = Query(..., gt=0),
        max: int = 3000,
    ) -> Dict[str, Any]:
        """Real read alignments for IGV-style ribbons (compact pack, no BAM)."""
        p = project()
        pack = p.get("read_pack") or {}
        manifest = pack.get("manifest") or {}
        if not manifest.get("files"):
            return {"available": False, "reads": [], "track": None}
        from .readpack import query_reads

        reads = query_reads(
            Path(p["_root"]),
            manifest,
            genome=genome,
            read_type=read_type,
            chrom=chrom,
            start=start,
            end=end,
            max_reads=max,
        )
        return {
            "available": True,
            "reads": reads,
            "count": len(reads),
            "total": next(
                (
                    f["count"]
                    for f in manifest["files"]
                    if f["genome"] == genome and f["read_type"] == read_type and f["chrom"] == chrom
                ),
                0,
            ),
        }

    static = web_dir()
    if static.is_dir():
        # 先注册 / 再 mount /static，避免冻结环境下首页异常
        @app.get("/")
        def index() -> FileResponse:
            return FileResponse(
                static / "index.html",
                media_type="text/html; charset=utf-8",
            )

        app.mount("/static", StaticFiles(directory=str(static)), name="static")
    else:
        @app.get("/")
        def index_missing() -> Dict[str, str]:
            return {"error": f"web assets missing: {static}"}

    return app
