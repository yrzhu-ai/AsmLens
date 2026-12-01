#!/bin/bash
set -euo pipefail
H=/ampha/tenant/hebnu/private/user/amphasso5545279215
P="$H/AsmLens/examples/test3_out/project"
echo "=== project dir ==="
ls -la "$P" | head -40
echo "=== ref / sizes ==="
ls -la "$P"/ref* "$P"/*.sizes "$P"/*.fai 2>&1 | head -40
echo "=== project.json keys ==="
python3 - <<PY
import json
from pathlib import Path
p = Path("$P/project.json")
d = json.loads(p.read_text())
for k in sorted(d):
    v = d[k]
    if isinstance(v, (list, dict)):
        print(k, type(v).__name__, len(v))
    else:
        print(k, v)
print("--- tracks ---")
for t in d.get("tracks") or []:
    print(t.get("id") or t.get("name"), t.get("path") or t.get("file"))
PY
echo "=== work bams ==="
ls -lah "$H/AsmLens/examples/test3_out/work/"*.bam 2>&1 | head -20
echo "=== bundle ==="
ls -lah "$H/AsmLens/examples/test3_out/"*.zip 2>&1
