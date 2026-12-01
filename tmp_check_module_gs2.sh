#!/bin/bash
set -euo pipefail
module show GenomeSyn2 2>&1 | head -40
echo "==== after module load ===="
module load GenomeSyn2
which GenomeSyn2 minimap2 perl
GenomeSyn2 -v 2>&1 | head -5
perl -MBio::SeqIO -MSVG -e 'print "perl Bio::SeqIO+SVG OK\n"'
echo "PATH entries (first 10):"
echo "$PATH" | tr ':' '\n' | head -10
