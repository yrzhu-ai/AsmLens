#!/bin/bash
set -euo pipefail
HOME=/ampha/tenant/hebnu/private/user/amphasso5545279215
echo OK
ls -la "$HOME/AsmLens/examples/test3_out/project.json" 2>&1 || true
echo "---log---"
tail -12 "$HOME/AsmLens/examples/test3_nohup.log" 2>&1 || true
echo "---ps---"
ps -u "$USER" -o pid,etime,cmd 2>/dev/null | grep -Ei 'asmlens|minimap|samtools' || true
echo "---ref files---"
ls -la "$HOME/AsmLens/examples/test3_out/ref.chrom.sizes" "$HOME/AsmLens/examples/test3_out/ref.fa.fai" 2>&1 || true
python3 - <<'PY'
import json
from pathlib import Path
p = Path("/ampha/tenant/hebnu/private/user/amphasso5545279215/AsmLens/examples/test3_out/project.json")
if p.is_file():
    d = json.loads(p.read_text())
    print("ref_chrom_sizes", d.get("ref_chrom_sizes"))
    print("query_chrom_sizes", d.get("query_chrom_sizes") or d.get("chrom_sizes"))
    tracks = d.get("tracks") or []
    print("n_tracks", len(tracks))
    for t in tracks[:20]:
        name = t.get("name") or t.get("id") or t
        print(" track", name)
else:
    print("no project.json")
PY
