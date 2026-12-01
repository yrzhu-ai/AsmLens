#!/bin/bash
set -euo pipefail
chmod +x ~/tmp_utafun_genomesyn2.sh

OUT=/share/home/yrzhu/20260914/Utafun_v1x/genomesyn2_utafun_v3_vs_ref1m
mkdir -p "$OUT/logs"

# Stop only THIS job's previous processes (not other users' / Abaca jobs)
if [ -f "$OUT/JOB_PID.txt" ]; then
  old=$(cat "$OUT/JOB_PID.txt" || true)
  if [ -n "${old:-}" ] && kill -0 "$old" 2>/dev/null; then
    echo "stopping old wrapper PID=$old"
    kill "$old" 2>/dev/null || true
  fi
fi
# stop lingering GenomeSyn2/minimap2 for this OUT path only
pkill -f "genomesyn2_utafun_v3_vs_ref1m" 2>/dev/null || true
sleep 2

WRAP="$OUT/logs/wrapper_$(date +%Y%m%d_%H%M%S).log"
nohup bash ~/tmp_utafun_genomesyn2.sh > "$WRAP" 2>&1 &
PID=$!
echo "PID=$PID"
echo "WRAP=$WRAP"
echo "$PID" > "$OUT/JOB_PID.txt"
echo "$WRAP" > "$OUT/WRAPPER_LOG.txt"
sleep 20
echo "==== wrapper ===="
cat "$WRAP" || true
echo "==== ps (this job) ===="
ps -u "$USER" -o pid,etime,cmd | grep -F "genomesyn2_utafun_v3_vs_ref1m" | grep -v grep || true
ps -u "$USER" -o pid,etime,cmd | grep -E "tmp_utafun_genomesyn2" | grep -v grep || true
