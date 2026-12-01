#!/bin/bash
# GenomeSyn2: utafun_v3.fa vs ref1m.fa (matched Chr01-Chr10)
# Use base + module load only — do NOT alter conda/env configs or rewrite PATH.
set -euo pipefail

BASE=/share/home/yrzhu/20260914/Utafun_v1x
OUT=$BASE/genomesyn2_utafun_v3_vs_ref1m
FA=$OUT/fa_data
RESULT=$OUT/output

module load GenomeSyn2

echo "[$(date '+%F %T')] start"
echo "host=$(hostname) load=$(cut -d' ' -f1-3 /proc/loadavg)"
echo "GenomeSyn2=$(command -v GenomeSyn2)"
echo "minimap2=$(command -v minimap2)"
echo "perl=$(command -v perl)"
perl -MBio::SeqIO -MSVG -e 'print "perl Bio::SeqIO+SVG OK\n"'

mkdir -p "$FA" "$RESULT" "$OUT/logs"

python3 - <<'PY'
from pathlib import Path

def headers(p):
    return [l[1:].strip().split()[0] for l in open(p) if l.startswith(">")]

base = Path("/share/home/yrzhu/20260914/Utafun_v1x")
q, r = headers(base / "utafun_v3.fa"), headers(base / "ref1m.fa")
print("query n=", len(q), q)
print("ref   n=", len(r), r)
PY

echo "[$(date '+%F %T')] extract matched chroms Chr01-Chr10 (drop Scaffold11 from ref)"
python3 - <<'PY'
from pathlib import Path

def write_selected(src, dst, keep):
    keep_set = set(keep)
    order = list(keep)
    seqs = {}
    name = None
    buf = []
    with open(src) as f:
        for line in f:
            if line.startswith(">"):
                if name is not None and name in keep_set:
                    seqs[name] = "".join(buf)
                name = line[1:].strip().split()[0]
                buf = []
            else:
                buf.append(line.strip())
        if name is not None and name in keep_set:
            seqs[name] = "".join(buf)
    missing = [c for c in order if c not in seqs]
    if missing:
        raise SystemExit(f"missing chroms in {src}: {missing}")
    with open(dst, "w") as out:
        for c in order:
            out.write(f">{c}\n")
            s = seqs[c]
            for i in range(0, len(s), 80):
                out.write(s[i : i + 80] + "\n")
    print(f"wrote {dst} n={len(order)}")

base = Path("/share/home/yrzhu/20260914/Utafun_v1x")
fa = base / "genomesyn2_utafun_v3_vs_ref1m" / "fa_data"
keep = [f"Chr{i:02d}" for i in range(1, 11)]
write_selected(base / "ref1m.fa", fa / "1.ref.fa", keep)
write_selected(base / "utafun_v3.fa", fa / "2.query.fa", keep)

def hdrs(p):
    return [l[1:].strip().split()[0] for l in open(p) if l.startswith(">")]

hr, hq = hdrs(fa / "1.ref.fa"), hdrs(fa / "2.query.fa")
assert hr == hq == keep, (hr, hq, keep)
print("chrom count+order OK:", hr)
PY

# Fresh output to avoid stale paf / broken total.conf from prior attempts
rm -rf "$RESULT"
mkdir -p "$RESULT"

THREADS=${THREADS:-16}
LOG=$OUT/logs/genomesyn2_$(date +%Y%m%d_%H%M%S).log
echo "[$(date '+%F %T')] GenomeSyn2 align=minimap2 threads=$THREADS"
echo "log=$LOG"
echo "$LOG" > "$OUT/LATEST_LOG.txt"

set +e
GenomeSyn2 --align minimap2 --genome "$FA" --outdir "$RESULT" --thread "$THREADS" \
  >"$LOG" 2>&1
rc=$?
set -e
echo "[$(date '+%F %T')] GenomeSyn2 exit=$rc" | tee -a "$LOG"
tail -60 "$LOG" || true
ls -lah "$RESULT" | head -40
echo "$rc" > "$OUT/EXIT_CODE.txt"
echo "OUT=$OUT"
exit $rc
