@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title PrivateBGM Setup

where.exe node >nul 2>&1
if errorlevel 1 (
  echo [PrivateBGM] Node.js was not found.
  echo Install Node.js 22 LTS or newer, then reopen this setup.
  echo Download: https://nodejs.org/
  if not defined PRIVATEBGM_NO_PAUSE pause
  exit /b 1
)

node.exe "%~dp0setup\setup.cjs" %*
set "SETUP_EXIT=%ERRORLEVEL%"
echo.
if not "%SETUP_EXIT%"=="0" (
  echo [PrivateBGM] Setup did not finish. Read the error above and run this file again.
) else (
  echo [PrivateBGM] Setup finished.
)
if not defined PRIVATEBGM_NO_PAUSE pause
exit /b %SETUP_EXIT%
