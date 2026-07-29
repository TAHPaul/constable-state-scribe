@echo off
:: Launch State Scribe. Double-click this shortcut to start the app.
::
:: Deliberately a thin stub: all real work lives in launch.ps1, which updates the tool
:: to the latest published release and then starts the server. Batch files are read
:: line-by-line as they execute, so a .bat that replaces itself during an update
:: misbehaves. Keeping this file tiny and stable avoids that, and the call plus its
:: error handling sit on ONE line because cmd reads a whole line before running it.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "launch.ps1" & pause
