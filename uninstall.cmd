@echo off
copy /y "%~dp0uninstall.ps1" "%TEMP%\afterglow-uninstall.ps1" >nul
cd /d "%TEMP%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\afterglow-uninstall.ps1" %* & pause
