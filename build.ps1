# ============================================================
#  TRS Wallpaper Engine — one-shot build script
#  Publishes the self-contained app and compiles the installer.
# ============================================================
param(
    [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$proj = Join-Path $root "src\TRSWallpaperEngine\TRSWallpaperEngine.csproj"

Write-Host "==> Packing wallpapers into embedded zip..." -ForegroundColor Cyan
$zip = Join-Path $root "src\TRSWallpaperEngine\Wallpapers.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
    (Join-Path $root "wallpapers"), $zip,
    [System.IO.Compression.CompressionLevel]::Optimal, $false)
Write-Host ("    Wallpapers.zip: {0:N0} KB" -f ((Get-Item $zip).Length/1KB)) -ForegroundColor DarkGray

Write-Host "==> Publishing single-file self-contained Release (win-x64)..." -ForegroundColor Cyan
if (Test-Path "$root\publish") { Remove-Item "$root\publish" -Recurse -Force }
# RID, self-contained, single-file and embedded wallpapers are all configured in the .csproj.
dotnet publish $proj -c Release -o "$root\publish"
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed" }

$exe = Get-Item "$root\publish\TRSWallpaper.exe" -ErrorAction SilentlyContinue
if ($exe) { Write-Host ("    Single exe: {0:N0} MB" -f ($exe.Length/1MB)) -ForegroundColor DarkGray }

if ($SkipInstaller) { Write-Host "Done (installer skipped)." -ForegroundColor Green; return }

# Locate ISCC (Inno Setup 6) in the common install locations.
$iscc = @(
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
    "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
    "C:\Program Files\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $iscc) {
    Write-Warning "Inno Setup (ISCC.exe) not found. Install with: winget install JRSoftware.InnoSetup"
    Write-Host "Published app is in: $root\publish" -ForegroundColor Green
    return
}

Write-Host "==> Compiling installer..." -ForegroundColor Cyan
& $iscc "$root\installer\TRSWallpaperEngine.iss"
if ($LASTEXITCODE -ne 0) { throw "ISCC failed" }

Write-Host "`nDone. Installer: $root\dist\TRS-Wallpaper-Engine-Setup.exe" -ForegroundColor Green
