"""Persistent local workspace: imported projects registry + cache cleanup."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


REGISTRY_NAME = "projects.json"
IMPORTS_DIRNAME = "imports"
EMPTY_DIRNAME = "empty"


def _probe_writable(path: Path) -> bool:
    """Return True if we can create subdirs and write a tiny file under path."""
    try:
        path.mkdir(parents=True, exist_ok=True)
        probe_dir = path / ".probe_write"
        probe_dir.mkdir(exist_ok=True)
        probe = probe_dir / "ok.txt"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        try:
            probe_dir.rmdir()
        except OSError:
            pass
        return True
    except OSError:
        return False


def user_data_dir() -> Path:
    """
    Platform data directory for AsmLens (persistent across sessions).

    Prefer LOCALAPPDATA / XDG; if the frozen exe is blocked (e.g. Windows
    Controlled Folder Access), fall back to %TEMP% or a folder next to the exe.
    """
    candidates: List[Path] = []
    if os.name == "nt":
        base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        candidates.append(Path(base) / "AsmLens")
        # portable fallback beside the executable (before TEMP — some hosts pin TEMP to app dir)
        if getattr(sys, "frozen", False):
            candidates.append(Path(sys.executable).resolve().parent / "AsmLensData")
        candidates.append(Path(tempfile.gettempdir()) / "AsmLens")
    else:
        xdg = os.environ.get("XDG_DATA_HOME")
        if xdg:
            candidates.append(Path(xdg) / "asmlens")
        candidates.append(Path.home() / ".local" / "share" / "asmlens")
        candidates.append(Path(tempfile.gettempdir()) / "asmlens")

    for cand in candidates:
        if _probe_writable(cand):
            return cand
    # last resort: still return preferred path (caller may surface errors)
    return candidates[0]


def imports_root() -> Path:
    p = user_data_dir() / IMPORTS_DIRNAME
    p.mkdir(parents=True, exist_ok=True)
    return p


def registry_path() -> Path:
    root = user_data_dir()
    root.mkdir(parents=True, exist_ok=True)
    return root / REGISTRY_NAME


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _load_registry() -> Dict[str, Any]:
    path = registry_path()
    if not path.is_file():
        return {"version": 1, "projects": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"version": 1, "projects": []}
    if not isinstance(data, dict):
        return {"version": 1, "projects": []}
    data.setdefault("version", 1)
    data.setdefault("projects", [])
    return data


def _save_registry(data: Dict[str, Any]) -> None:
    path = registry_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def fingerprint_bytes(data: bytes) -> str:
    """Stable id for an uploaded zip (content hash)."""
    return hashlib.sha256(data).hexdigest()[:16]


def fingerprint_file(path: Path) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as fh:
        while True:
            chunk = fh.read(1024 * 1024)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()[:16]


def _dir_size(path: Path) -> int:
    total = 0
    if not path.exists():
        return 0
    for p in path.rglob("*"):
        try:
            if p.is_file():
                total += p.stat().st_size
        except OSError:
            continue
    return total


def _find_project_json(root: Path) -> Optional[Path]:
    found = list(Path(root).rglob("project.json"))
    return found[0] if found else None


def list_projects() -> List[Dict[str, Any]]:
    reg = _load_registry()
    out: List[Dict[str, Any]] = []
    changed = False
    for item in list(reg.get("projects") or []):
        if not isinstance(item, dict):
            continue
        proj = Path(item.get("project_dir") or "")
        if not proj.is_dir() or not (proj / "project.json").is_file():
            # drop stale entries
            reg["projects"] = [x for x in reg["projects"] if x is not item]
            changed = True
            continue
        entry = dict(item)
        entry["exists"] = True
        entry["size_bytes"] = int(item.get("size_bytes") or _dir_size(proj))
        out.append(entry)
    if changed:
        _save_registry(reg)
    # newest first
    out.sort(key=lambda x: str(x.get("opened_at") or x.get("created_at") or ""), reverse=True)
    return out


def get_project_entry(project_id: str) -> Optional[Dict[str, Any]]:
    for item in list_projects():
        if item.get("id") == project_id:
            return item
    return None


def _upsert_entry(entry: Dict[str, Any]) -> Dict[str, Any]:
    reg = _load_registry()
    projects = [p for p in (reg.get("projects") or []) if isinstance(p, dict)]
    projects = [p for p in projects if p.get("id") != entry["id"]]
    projects.insert(0, entry)
    # keep a reasonable history
    reg["projects"] = projects[:50]
    _save_registry(reg)
    return entry


def import_bundle_bytes(data: bytes, source_name: str = "bundle.zip") -> Tuple[Path, Dict[str, Any], bool]:
    """
    Import a delivery zip into the persistent workspace.
    Returns (project_dir, registry_entry, reused).
    """
    if not source_name.lower().endswith(".zip"):
        raise ValueError("请选择 asmlens_bundle_*.zip 交付包")
    pid = fingerprint_bytes(data)
    dest = imports_root() / pid
    project_marker = dest / ".project_root"
    reused = False

    if project_marker.is_file():
        try:
            project_dir = Path(project_marker.read_text(encoding="utf-8").strip())
        except OSError:
            project_dir = Path()
        if project_dir.is_dir() and (project_dir / "project.json").is_file():
            reused = True
        else:
            project_dir = Path()
    else:
        project_dir = Path()

    if not reused:
        if dest.exists():
            shutil.rmtree(dest, ignore_errors=True)
        dest.mkdir(parents=True, exist_ok=True)
        zip_path = dest / "bundle.zip"
        zip_path.write_bytes(data)
        extract_dir = dest / "extracted"
        extract_dir.mkdir(parents=True, exist_ok=True)
        try:
            with zipfile.ZipFile(zip_path) as zf:
                zf.extractall(extract_dir)
        except zipfile.BadZipFile as exc:
            shutil.rmtree(dest, ignore_errors=True)
            raise ValueError(f"无效的 zip：{exc}") from exc
        found = _find_project_json(extract_dir)
        if not found:
            shutil.rmtree(dest, ignore_errors=True)
            raise ValueError("压缩包内未找到 project.json")
        project_dir = found.parent.resolve()
        project_marker.write_text(str(project_dir) + "\n", encoding="utf-8")
        # keep zip for re-verify; optional delete to save space — keep small metadata
        # zip already stored as bundle.zip

    # read display name
    name = source_name
    try:
        meta = json.loads((project_dir / "project.json").read_text(encoding="utf-8"))
        name = meta.get("name") or name
    except (OSError, json.JSONDecodeError):
        pass

    size_bytes = _dir_size(dest)
    entry = {
        "id": pid,
        "name": name,
        "source_name": source_name,
        "project_dir": str(project_dir),
        "cache_dir": str(dest),
        "created_at": _now_iso() if not reused else None,
        "opened_at": _now_iso(),
        "size_bytes": size_bytes,
        "reused": reused,
    }
    # preserve original created_at if updating
    existing = None
    for p in _load_registry().get("projects") or []:
        if isinstance(p, dict) and p.get("id") == pid:
            existing = p
            break
    if existing and existing.get("created_at"):
        entry["created_at"] = existing["created_at"]
    elif not entry.get("created_at"):
        entry["created_at"] = _now_iso()

    _upsert_entry(entry)
    return project_dir, entry, reused


def import_bundle_file(zip_path: Path) -> Tuple[Path, Dict[str, Any], bool]:
    zip_path = Path(zip_path).resolve()
    data = zip_path.read_bytes()
    project_dir, entry, reused = import_bundle_bytes(data, source_name=zip_path.name)
    entry["source_path"] = str(zip_path)
    _upsert_entry(entry)
    return project_dir, entry, reused


def remove_project(project_id: str, delete_files: bool = True) -> Dict[str, Any]:
    reg = _load_registry()
    projects = [p for p in (reg.get("projects") or []) if isinstance(p, dict)]
    target = next((p for p in projects if p.get("id") == project_id), None)
    if not target:
        raise KeyError(project_id)
    reg["projects"] = [p for p in projects if p.get("id") != project_id]
    _save_registry(reg)
    removed_bytes = 0
    if delete_files:
        cache_dir = Path(target.get("cache_dir") or (imports_root() / project_id)).resolve()
        root = imports_root().resolve()
        if cache_dir.is_dir() and (root in cache_dir.parents or cache_dir == root / project_id):
            removed_bytes = _dir_size(cache_dir)
            shutil.rmtree(cache_dir, ignore_errors=True)
    return {
        "ok": True,
        "id": project_id,
        "removed_bytes": removed_bytes,
        "cache_dir": target.get("cache_dir"),
        "project_dir": target.get("project_dir"),
    }


def cache_stats() -> Dict[str, Any]:
    root = user_data_dir()
    imports = imports_root()
    projects = list_projects()
    temp_bytes, temp_count = _scan_temp_asmlens()
    return {
        "data_dir": str(root),
        "imports_dir": str(imports),
        "project_count": len(projects),
        "imports_bytes": _dir_size(imports),
        "temp_bytes": temp_bytes,
        "temp_count": temp_count,
        "projects": projects,
    }


def _scan_temp_asmlens() -> Tuple[int, int]:
    tmp = Path(tempfile.gettempdir())
    total = 0
    count = 0
    try:
        for p in tmp.iterdir():
            name = p.name
            if not (
                name.startswith("asmlens_upload_")
                or name.startswith("asmlens_empty_")
                or name.startswith("asmlens_bundle_")
            ):
                continue
            if p.is_dir():
                total += _dir_size(p)
                count += 1
            elif p.is_file():
                try:
                    total += p.stat().st_size
                    count += 1
                except OSError:
                    pass
    except OSError:
        pass
    return total, count


def clear_temp_cache() -> Dict[str, Any]:
    tmp = Path(tempfile.gettempdir())
    removed = 0
    bytes_freed = 0
    for p in list(tmp.iterdir()) if tmp.is_dir() else []:
        name = p.name
        if not (
            name.startswith("asmlens_upload_")
            or name.startswith("asmlens_empty_")
            or name.startswith("asmlens_bundle_")
        ):
            continue
        try:
            if p.is_dir():
                n = _dir_size(p)
                shutil.rmtree(p, ignore_errors=True)
                bytes_freed += n
                removed += 1
            elif p.is_file():
                n = p.stat().st_size
                p.unlink(missing_ok=True)
                bytes_freed += n
                removed += 1
        except OSError:
            continue
    return {"ok": True, "removed": removed, "bytes_freed": bytes_freed}


def clear_all_imports(keep_ids: Optional[List[str]] = None) -> Dict[str, Any]:
    keep = set(keep_ids or [])
    reg = _load_registry()
    kept: List[Dict[str, Any]] = []
    bytes_freed = 0
    removed = 0
    for item in list(reg.get("projects") or []):
        if not isinstance(item, dict):
            continue
        pid = item.get("id")
        if pid in keep:
            kept.append(item)
            continue
        cache_dir = Path(item.get("cache_dir") or (imports_root() / str(pid)))
        if cache_dir.is_dir():
            bytes_freed += _dir_size(cache_dir)
            shutil.rmtree(cache_dir, ignore_errors=True)
            removed += 1
    # also remove orphan import folders
    for p in list(imports_root().iterdir()):
        if p.name in keep:
            continue
        if p.is_dir():
            bytes_freed += _dir_size(p)
            shutil.rmtree(p, ignore_errors=True)
            removed += 1
    reg["projects"] = kept
    _save_registry(reg)
    return {"ok": True, "removed": removed, "bytes_freed": bytes_freed, "kept": len(kept)}


def ensure_empty_project() -> Path:
    """Stable empty starter under user data (avoids littering tempfile)."""
    root = user_data_dir() / EMPTY_DIRNAME
    root.mkdir(parents=True, exist_ok=True)
    tracks = root / "tracks"
    tracks.mkdir(exist_ok=True)
    if not (root / "chrom.sizes").is_file():
        (root / "chrom.sizes").write_text("", encoding="utf-8")
    if not (root / "problems.tsv").is_file():
        (root / "problems.tsv").write_text(
            "chrom\tstart\tend\tlength\ttype\tlabel\n", encoding="utf-8"
        )
    meta = {
        "name": "AsmLens",
        "version": 1,
        "chrom_sizes": "chrom.sizes",
        "problems_file": "problems.tsv",
        "tracks": [],
        "tables": {},
        "defaults": {},
        "summary": {},
        "empty": True,
    }
    (root / "project.json").write_text(
        json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return root.resolve()
