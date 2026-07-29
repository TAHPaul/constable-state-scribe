@echo off
:: One-time setup. Run this once on each Windows PC before using State Scribe.
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================
echo   State Scribe -- Windows Installation
echo ============================================
echo.

:: Check Python is available
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found.
    echo.
    echo Please install Python 3.11 or later from:
    echo   https://www.python.org/downloads/
    echo.
    echo IMPORTANT: tick "Add Python to PATH" during installation.
    echo After installing Python, run this script again.
    echo.
    pause
    exit /b 1
)

for /f "tokens=2" %%v in ('python --version 2^>^&1') do echo Python %%v found.

:: Create virtual environment if not already present
if not exist ".venv\Scripts\python.exe" (
    echo Creating virtual environment...
    python -m venv .venv
    if errorlevel 1 (
        echo ERROR: Could not create virtual environment.
        pause
        exit /b 1
    )
) else (
    echo Virtual environment already exists -- skipping.
)

:: Install / upgrade dependencies
echo Installing dependencies ^(requires internet^)...
.venv\Scripts\pip install --quiet --upgrade pip
.venv\Scripts\pip install --quiet -r requirements.txt
if errorlevel 1 (
    echo.
    echo ERROR: Could not install dependencies.
    echo Make sure this computer is connected to the internet and try again.
    pause
    exit /b 1
)

:: Remind user to set up config.toml
if not exist "config.toml" (
    echo.
    echo --------------------------------------------
    echo   ACTION REQUIRED: create config.toml
    echo --------------------------------------------
    echo   Copy config.toml.example to config.toml
    echo   and set image_root to the path of your
    echo   HIROX images before starting the app.
    echo.
)

echo.
echo ============================================
echo   Installation complete.
echo   Run start-windows.bat to launch the app.
echo.
echo   From now on the app updates itself when
echo   you start it -- no need to reinstall.
echo ============================================
pause
