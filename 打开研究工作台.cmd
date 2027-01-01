@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    start "" "%~dp0output\FrontierPhysics-Studio.html"
    exit /b
)
set "TEMP=%~dp0.runtime\tmp"
if not exist "%TEMP%" mkdir "%TEMP%"
set "TMP=%TEMP%"
set "TMPDIR=%TEMP%"
set "OPENBLAS_NUM_THREADS=1"
set "PYTHONUTF8=1"
set "PYTHONDONTWRITEBYTECODE=1"
".venv\Scripts\python.exe" -B "lab\frontierphysics-builder\studio\launch.py"
if errorlevel 1 pause
