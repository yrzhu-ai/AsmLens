#!/usr/bin/env bash
set -euo pipefail
source ~/miniconda3/etc/profile.d/conda.sh
conda activate base
cd /mnt/d/cursor_workspace/AsmLens

# Rewrite last commit message without opening an editor
git -c core.editor=true commit --amend -F - <<'EOF'
Add desktop lowcov filters, pipeline skill, and Windows packaging

Default coverage view to zero-coverage with min length; add agent skill for server runs; include Windows packaging for exe zip release.
EOF

echo "HEAD message:"
git log -1 --format='%s'

echo "Pushing..."
git push -u origin HEAD

ZIP=/mnt/d/cursor_workspace/AsmLens/dist/AsmLens-windows-x64.zip
if gh release view v1.0.1 >/dev/null 2>&1; then
  echo "Release exists; uploading asset..."
  gh release upload v1.0.1 "$ZIP" --clobber
else
  echo "Creating release v1.0.1..."
  gh release create v1.0.1 "$ZIP" \
    --title "AsmLens 1.0.1" \
    --notes-file - <<'EOF'
## Windows desktop
- Download **AsmLens-windows-x64.zip**, unzip, run AsmLens.exe
- Open a delivery zip via 文件 → 打开交付包

## Highlights
- Coverage filters: default zero-coverage only with min length ≥1000 bp (adjustable)
- Hierarchical loading for large genomes
- Cursor skill: `.cursor/skills/asmlens-pipeline` for server pipeline runs
EOF
fi

gh release view v1.0.1
git status -sb | head -10
