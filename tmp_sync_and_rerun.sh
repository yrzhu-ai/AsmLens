#!/bin/bash
set -euo pipefail
H=/ampha/tenant/hebnu/private/user/amphasso5545279215
cd "$H"

echo "=== sync tree ==="
tar -xzf ~/AsmLens_sync.tar.gz -C "$H"
# editable install refresh
source "$H/bin/cgat-server-activate.sh" 2>/dev/null || true
if [ -d "$H/AsmLens" ]; then
  pip install -e "$H/AsmLens" --no-deps -q 2>/dev/null || true
fi
echo "asmlens: $(command -v asmlens || true)"
python -c "import asmlens,asmlens.api,asmlens.pipeline; print('asmlens', getattr(asmlens,'__version__', '?'), asmlens.__file__)"

echo "=== patch existing project ref.chrom.sizes ==="
P="$H/AsmLens/examples/test3_out/project"
python3 - <<'PY'
from pathlib import Path
import json
root = Path("/ampha/tenant/hebnu/private/user/amphasso5545279215/AsmLens/examples/test3_out/project")
fai = root / "ref.fa.fai"
sizes = {}
for line in fai.read_text().splitlines():
    if not line.strip():
        continue
    parts = line.split("\t")
    sizes[parts[0]] = int(parts[1])
out = root / "ref.chrom.sizes"
out.write_text("".join(f"{c}\t{n}\n" for c, n in sizes.items()), encoding="utf-8")
pj = root / "project.json"
d = json.loads(pj.read_text())
d["ref_chrom_sizes"] = "ref.chrom.sizes"
# bump so desktop knows it has ref
pj.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("wrote", out, "n=", len(sizes))
print("ref_chrom_sizes=", d.get("ref_chrom_sizes"))
PY

stamp=$(date +%Y%m%d_%H%M%S)
ZIP="$H/AsmLens/examples/test3_out/asmlens_bundle_${stamp}.zip"
echo "=== rebundle → $ZIP ==="
rm -f "$ZIP"
( cd "$P" && zip -r -q "$ZIP" . )
echo "$ZIP" > "$H/AsmLens/examples/test3_out/LATEST_BUNDLE.txt"
ls -lah "$ZIP"
ls -la "$P/ref.chrom.sizes"

echo "=== start full re-run (background) ==="
EX="$H/AsmLens/examples"
OUT="$EX/test3_out_v2"
LOG="$EX/test3_v2_nohup.log"
mkdir -p "$OUT"
# stop prior v2 if any
pkill -f "test3_out_v2" 2>/dev/null || true
nohup bash -lc "
  source $H/bin/cgat-server-activate.sh
  set -euo pipefail
  echo \"[\$(date '+%F %T')] START\"
  asmlens -q $EX/test3/query.fa \
    -ref $EX/test3/ref.fa \
    -hifi $EX/test3/hifi_30x.fastq.gz \
    -ont $EX/test3/ont_30x.fastq.gz \
    -t 16 \
    -o $OUT \
    --name 'Arabidopsis arth test3 v2' \
    --align-mode minimap2 \
    --keep-bam
  echo \"[\$(date '+%F %T')] DONE exit=\$?\"
" > "$LOG" 2>&1 &
echo "PID=$!"
sleep 2
tail -20 "$LOG" || true
ps -u "$USER" -o pid,etime,cmd | grep -Ei 'asmlens|minimap' | grep -v grep || true
