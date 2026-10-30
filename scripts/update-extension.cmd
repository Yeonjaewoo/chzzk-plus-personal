@echo off
setlocal
title Cheese Plus Updater

set "SCRIPT=%~dp0update-extension.ps1"
if not exist "%SCRIPT%" (
  echo [X] update-extension.ps1 was not found next to this file.
  echo     Download both update-extension.cmd and update-extension.ps1.
  echo.
  pause
  exit /b 1
)

:: 인터넷 다운로드로 인한 차단 해제 (Zone.Identifier 제거)
powershell.exe -NoProfile -Command "Unblock-File -LiteralPath '%SCRIPT%'" 2>nul

chcp 65001 >nul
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
