$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root "release/win"
$target = Join-Path $root "src-tauri/target/release"
$bundle = Join-Path $target "bundle"

Remove-Item -Recurse -Force $release -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $release | Out-Null

$artifactCopied = $false

$exe = Join-Path $target "yuan-image-redactor.exe"
if (Test-Path $exe) {
  Copy-Item -Force $exe $release
  $artifactCopied = $true
}

if (Test-Path $bundle) {
  Get-ChildItem -Path $bundle -Recurse -File -Include *.exe,*.msi,*.msix,*.zip | ForEach-Object {
    Copy-Item -Force $_.FullName $release
    $artifactCopied = $true
  }
}

if (-not $artifactCopied) {
  throw "No Windows artifacts were found under $target."
}

Get-ChildItem -Path $root -File -Filter "*.md" | Where-Object { $_.Name -ne "README.md" } | Copy-Item -Destination $release -Force

Write-Host "Windows release copied to $release"
