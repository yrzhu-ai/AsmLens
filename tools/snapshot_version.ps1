param(
  [string]$Version = "",
  [string]$Note = ""
)
# Save the current dist\AsmLens build as a standalone, versioned snapshot.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $Version) { $Version = (Get-Content (Join-Path $root "VERSION") -Raw).Trim() }
$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$src = Join-Path $root "dist\AsmLens"
$dst = Join-Path $root "dist\versions\AsmLens-$Version-$stamp"
if (-not (Test-Path $src)) { throw "missing build: $src" }
New-Item -ItemType Directory -Force -Path $dst | Out-Null
robocopy $src $dst /E /NFL /NDL /NP /R:1 /W:1 | Out-Null
$commit = ""
try { $commit = (git -C $root rev-parse --short HEAD 2>$null) } catch {}
@"
version=$Version
built_at=$stamp
git=$commit
note=$Note
source=dist\AsmLens
"@ | Set-Content (Join-Path $dst "BUILD.txt") -Encoding UTF8
Write-Host "snapshot -> $dst"
