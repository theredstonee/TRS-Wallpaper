param(
    [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$version = "1.4.2"
$publish = Join-Path $root "publish"
$dist = Join-Path $root "dist"
$assets = Join-Path $root "build\installer"

# App
if (Test-Path $publish) { Remove-Item $publish -Recurse -Force }
dotnet publish "$root\src\TRSLiveDesktop\TRSLiveDesktop.csproj" -c Release -o $publish
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed" }

# Portable
New-Item -ItemType Directory -Force $dist | Out-Null
$portable = Join-Path $dist "TRS-Live-Desktop-Portable-$version.zip"
Compress-Archive -Force -DestinationPath $portable -Path `
    "$publish\TRSLiveDesktop.exe", "$root\LICENSE", "$root\THIRD-PARTY-NOTICES.txt", "$root\licenses"

if ($SkipInstaller) { Write-Host "Done: $portable" -ForegroundColor Green; return }

# Intro
dotnet build "$root\installer\intro\TRSIntro.csproj" -c Release -o $assets
if ($LASTEXITCODE -ne 0) { throw "intro build failed" }
$render = Start-Process "$assets\TRSIntro.exe" -ArgumentList "--render", "`"$assets`"" -Wait -PassThru
if ($render.ExitCode -ne 0) { throw "wizard images failed" }

# Installer
$iscc = @(
    "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw "Inno Setup fehlt: winget install JRSoftware.InnoSetup" }

& $iscc /Qp "$root\installer\TRSLiveDesktop.iss"
if ($LASTEXITCODE -ne 0) { throw "ISCC failed" }

# Prüfsummen
$files = Get-ChildItem $dist -File | Where-Object { $_.Name -like "*-$version.*" }
$sums = $files | Get-FileHash -Algorithm SHA256 |
    ForEach-Object { "$($_.Hash.ToLower())  $(Split-Path $_.Path -Leaf)" }
[IO.File]::WriteAllText("$dist\SHA256SUMS.txt", ($sums -join "`n") + "`n")
Write-Host "Done: $dist" -ForegroundColor Green
