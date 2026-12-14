$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$ReleaseDir = Join-Path $RootDir "release"
$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"

Write-Host "1. Building frontend production bundle..." -ForegroundColor Cyan
Push-Location $FrontendDir
npm.cmd run build
Pop-Location

Write-Host "2. Generating app_icon.ico from favicon.png..." -ForegroundColor Cyan
$FaviconPng = Join-Path $FrontendDir "public\favicon.png"
$IconPath = Join-Path $BackendDir "app_icon.ico"
& $PythonExe -c "from PIL import Image; img = Image.open(r'$FaviconPng').convert('RGBA'); img.save(r'$IconPath', format='ICO', sizes=[(16,16),(32,32),(48,48),(64,64),(128,128)])"

Write-Host "3. Packaging CorrespondIQ.exe via PyInstaller..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null
$FrontendDist = Join-Path $FrontendDir "dist"

Push-Location $BackendDir
& $PythonExe -m PyInstaller `
    --noconfirm `
    --clean `
    --onefile `
    --name CorrespondIQ `
    --icon $IconPath `
    --distpath $ReleaseDir `
    --paths $BackendDir `
    --add-data "$FrontendDist;frontend_dist" `
    --hidden-import uvicorn.logging `
    --hidden-import uvicorn.loops.auto `
    --hidden-import uvicorn.protocols.http.auto `
    --hidden-import uvicorn.lifespan.on `
    --exclude-module tkinter `
    --exclude-module matplotlib `
    --exclude-module pytest `
    desktop_launcher.py
Pop-Location

$OutExe = Join-Path $ReleaseDir "CorrespondIQ.exe"
$SizeMb = [math]::Round((Get-Item $OutExe).Length / 1MB, 2)
Write-Host "Built $OutExe ($SizeMb MB)" -ForegroundColor Green
