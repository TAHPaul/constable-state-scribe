@echo off
:: Restore the previous version of State Scribe after a bad update.
:: Run this if the tool stops working right after it updated itself.
cd /d "%~dp0"

if not exist ".backup-previous\server\main.py" goto :nobackup
if not exist ".backup-previous\frontend\index.html" goto :nobackup

echo Restoring the previous version...

:: Keep the CURRENT version marker, not the backed-up one. The backup predates the bad
:: update, so restoring its marker would make the launcher download the same broken
:: release again on the next start. Holding the bad tag makes the launcher consider
:: itself up to date until a genuinely newer release is published.
set "BADTAG="
if exist ".installed-version" set /p BADTAG=<".installed-version"

:: Remove the code directories before restoring. xcopy only adds and overwrites, so
:: without this any file the bad release introduced would survive — a merge, not a
:: restore. The directories are recreated from the backup on the next line.
for %%d in (server frontend tests) do if exist "%%d" rd /s /q "%%d"

xcopy ".backup-previous" "." /E /H /Y /Q >nul
if errorlevel 1 (
    echo ERROR: restore failed. Run install-windows.bat to reinstall.
    pause
    exit /b 1
)

if defined BADTAG (
    <nul set /p="%BADTAG%" > ".installed-version"
)

echo.
echo Previous version restored. Start the app as usual.
echo It will update again once a newer version is published.
pause
exit /b 0

:nobackup
echo No usable previous version is available to restore.
echo.
echo .backup-previous is missing or incomplete. Run
echo install-windows.bat to reinstall from scratch.
pause
exit /b 1
