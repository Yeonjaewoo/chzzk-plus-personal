@echo off
setlocal
chcp 65001 >nul
title Cheese Plus Updater

set "SCRIPT=%~dp0update-extension.ps1"
if not exist "%SCRIPT%" (
  echo [X] update-extension.ps1 was not found next to this file.
  echo     Download both update-extension.cmd and update-extension.ps1.
  echo.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%" %*
set "EXITCODE=%ERRORLEVEL%"

echo.
if not "%EXITCODE%"=="0" (
  echo [X] Update failed. Read the message above.
) else (
  echo [OK] Updater finished.
)
pause
exit /b %EXITCODE%
