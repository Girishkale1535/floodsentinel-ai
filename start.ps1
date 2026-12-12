# FloodSentinel AI - PowerShell Startup Script
$Host.UI.RawUI.WindowTitle = "FloodSentinel AI Platform"

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "       FloodSentinel AI - Flood Prediction & Evacuation" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

$VenvPython = Join-Path $ScriptDir "backend\.venv\Scripts\python.exe"
$PyVenvCfg = Join-Path $ScriptDir "backend\.venv\pyvenv.cfg"
$PythonExe = $null

if (Test-Path $VenvPython) {
    try {
        & $VenvPython -c "pass" 2>$null
        if ($LASTEXITCODE -eq 0) {
            $PythonExe = $VenvPython
        }
    } catch {}
}

if (-not $PythonExe -and (Test-Path $PyVenvCfg)) {
    $homeLine = Get-Content $PyVenvCfg | Where-Object { $_ -match '^\s*home\s*=' } | Select-Object -First 1
    if ($homeLine) {
        $homeDir = ($homeLine -split '=', 2)[1].Trim()
        $basePy = Join-Path $homeDir "python.exe"
        if (Test-Path $basePy) {
            $PythonExe = $basePy
        }
    }
}

if ($PythonExe) {
    & $PythonExe "run.py"
} else {
    python "run.py"
}
