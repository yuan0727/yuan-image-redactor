$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$release = Join-Path $root "release/html"

if (-not (Test-Path $dist)) {
  throw "Missing dist folder. Run npm run build first."
}

Remove-Item -Recurse -Force $release -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $release | Out-Null
Copy-Item -Recurse -Force (Join-Path $dist "*") $release

Get-ChildItem -Path $root -File -Filter "*.md" | Where-Object { $_.Name -ne "README.md" } | Copy-Item -Destination $release -Force

Write-Host "Web release copied to $release"
