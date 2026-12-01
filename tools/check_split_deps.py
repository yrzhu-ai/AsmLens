"""Check that a split-out frontend module's injected dependencies match app.js.

Each module under ``web/js/`` (ui.js, tracks.js, overview.js, ...) reads its
dependencies through ``d.<key>`` and receives them from ``app.js`` via
``<Alias>.install({...})``. A key that is used but not installed is a runtime
``undefined`` waiting to happen; a key that is installed but unused is dead wiring.
The same goes for the module's exports: every ``Alias.<fn>()`` call in app.js must
be exported by the module.

Usage::

    python tools/check_split_deps.py                    # all registered modules
    python tools/check_split_deps.py web/js/tracks.js Tracks

Exit code 0 means every used key is installed and vice versa.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
APP = REPO / "web" / "app.js"

# module file -> (install() alias used in app.js, name the module publishes on window)
MODULES = [
    ("web/js/ui.js", "UI", "AsmLensUI"),
    ("web/js/tracks.js", "Tracks", "AsmLensTracks"),
    ("web/js/overview.js", "Overview", "AsmLensOverview"),
    ("web/js/coverage.js", "Coverage", "AsmLensCoverage"),
    ("web/js/circos.js", "Circos", "AsmLensCircos"),
    ("web/js/export.js", "Export", "AsmLensExport"),
]


def check(module: str, alias: str, global_name: str) -> list[str]:
    src = (REPO / module).read_text(encoding="utf-8")
    app = APP.read_text(encoding="utf-8")
    used = set(re.findall(r"\bd\.([A-Za-z_]\w*)", src))
    m = re.search(rf"{alias}\.install\(\{{(.*?)\n  \}}\);", app, re.S)
    if not m:
        return [f"{alias}.install(...) not found in app.js"]
    installed = set(re.findall(r"^\s*([A-Za-z_]\w*)[,:]", m.group(1), re.M))

    problems = []
    for key in sorted(used - installed):
        problems.append(f"{module}: d.{key} used but not installed ({alias}.install)")
    for key in sorted(installed - used):
        problems.append(f"{module}: {key} installed but never used (d.{key})")

    # exports: every Alias.fn(...) call in app.js must exist on the module object
    exp = re.search(rf"global\.{global_name} = \{{(.*?)\n  \}};", src, re.S)
    exported = set()
    if exp:
        body = re.sub(r"//.*", "", exp.group(1))
        exported = {t for t in re.split(r"[\s,]+", body) if re.fullmatch(r"[A-Za-z_]\w*", t)}
    called = set(re.findall(rf"\b{alias}\.([A-Za-z_]\w*)", app)) - {"install"}
    for fn in sorted(called - exported):
        problems.append(f"{module}: {alias}.{fn}() called in app.js but not exported")

    if not problems:
        print(f"ok {module}: {len(used)} deps, all installed and used; "
              f"{len(exported)} exports cover app.js calls")
    return problems


def main(argv: list[str]) -> int:
    if len(argv) >= 3:
        targets = [(argv[0], argv[1], argv[2])]
    elif len(argv) >= 2:
        match = [m for m in MODULES if m[0] == argv[0]]
        targets = match or [(argv[0], argv[1], f"AsmLens{argv[1]}")]
    else:
        targets = MODULES
    problems: list[str] = []
    for module, alias, global_name in targets:
        problems += check(module, alias, global_name)
    for p in problems:
        print("FAIL", p)
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
