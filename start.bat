@echo off
TITLE FloodSentinel AI Platform
echo ================================================================
echo        FloodSentinel AI - Flood Prediction ^& Evacuation
echo ================================================================
echo.

cd /d "%~dp0"

IF EXIST "backend\.venv\Scripts\python.exe" (
    "backend\.venv\Scripts\python.exe" -c "pass" >nul 2>&1
    IF NOT ERRORLEVEL 1 (
        "backend\.venv\Scripts\python.exe" run.py
        goto :done
    )
)

IF EXIST "backend\.venv\pyvenv.cfg" (
    for /f "tokens=1,* delims==" %%A in ('findstr /b /i "home" "backend\.venv\pyvenv.cfg"') do (
        for /f "tokens=* delims= " %%C in ("%%B") do (
            IF EXIST "%%C\python.exe" (
                "%%C\python.exe" run.py
                goto :done
            )
        )
    )
)

python run.py

:done
pause
