#!/bin/bash
OUT=/share/home/yrzhu/20260914/Utafun_v1x/genomesyn2_utafun_v3_vs_ref1m
echo "WRAP=$(cat "$OUT/WRAPPER_LOG.txt" 2>/dev/null || true)"
echo "LOG=$(cat "$OUT/LATEST_LOG.txt" 2>/dev/null || true)"
ps -u "$USER" -o pid,etime,cmd | grep -E 'tmp_utafun_genomesyn2|genomesyn2_utafun_v3|GenomeSyn2 --align|minimap2 -t 16 -cx asm5' | grep -v grep || echo "no_job_proc"
echo "--- log tail ---"
LOG=$(cat "$OUT/LATEST_LOG.txt" 2>/dev/null || true)
if [ -n "$LOG" ]; then tail -25 "$LOG"; fi
ls -lah "$OUT/output/minimap2" 2>/dev/null | head
if [ -f "$OUT/EXIT_CODE.txt" ]; then echo "EXIT=$(cat "$OUT/EXIT_CODE.txt")"; fi
ls "$OUT/output"/*.svg "$OUT/output"/*.pdf 2>/dev/null | head || true
