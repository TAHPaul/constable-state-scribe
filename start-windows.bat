@echo off
:: Launch State Scribe. Double-click this shortcut to start the app.
cd /d "%~dp0"

:: Check prerequisites
if not exist "config.toml" (
    echo ERROR: config.toml not found.
    echo.
    echo Copy config.toml.example to config.toml and set image_root to the
    echo path of your HIROX images, then try again.
    pause
    exit /b 1
)

if not exist ".venv\Scripts\uvicorn.exe" (
    echo ERROR: Virtual environment not found.
    echo.
    echo Please run install-windows.bat first.
    pause
    exit /b 1
)

echo ============================================
echo   State Scribe is starting...
echo   Your browser will open automatically.
echo.
echo   Keep this window open while you work.
echo   Close this window to stop the server.
echo ============================================
echo.

:: Open browser after the server has had time to start (background, non-blocking)
start /b cmd /c "timeout /t 3 /nobreak > nul && start """" http://localhost:8000"

:: Run server in foreground (closing this window stops it)
.venv\Scripts\uvicorn server.main:app --host 127.0.0.1 --port 8000
