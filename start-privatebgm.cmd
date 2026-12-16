@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title PrivateBGM Launcher
set "POWERSHELL=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "PATH=%SystemRoot%\System32;C:\nvm4w\nodejs;%PATH%"
set "BACKEND_URL=http://127.0.0.1:8081/api/footprints?page=1&size=1"
set "FRONTEND_URL=http://127.0.0.1:5173"
set "BACKEND_STARTED=0"
set "FRONTEND_STARTED=0"
set "BACKEND_SCRIPT="

rem Locate the backend launcher without embedding its Chinese filename.
for %%F in ("*.ps1") do (
  findstr /l /c:"spring-boot:run" "%%~fF" >nul 2>&1
  if not errorlevel 1 set "BACKEND_SCRIPT=%%~fF"
)
if not defined BACKEND_SCRIPT (
  echo Backend launcher not found.
  if not defined PRIVATEBGM_NO_PAUSE pause
  exit /b 1
)

echo [1/4] Checking backend...
curl.exe -sS --max-time 2 -o NUL "%BACKEND_URL%" >nul 2>&1
if errorlevel 1 (
  set "BACKEND_STARTED=1"
  echo Starting backend in a new window...
  start "PrivateBGM Backend" /d "%~dp0" "%POWERSHELL%" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%BACKEND_SCRIPT%"
) else (
  echo Backend is already running.
)

echo [2/4] Checking frontend...
curl.exe -sS --max-time 2 -o NUL "%FRONTEND_URL%" >nul 2>&1
if errorlevel 1 (
  set "FRONTEND_STARTED=1"
  echo Starting frontend in a new window...
  start "PrivateBGM Frontend" /d "%~dp0frontend" "%ComSpec%" /k "npm.cmd run dev -- --bypass-lock"
) else (
  echo Frontend is already running.
)

if "%BACKEND_STARTED%"=="1" (
  echo [3/4] Waiting for backend...
  call :wait_for_url "%BACKEND_URL%" 90
  if errorlevel 1 goto backend_failed
)

if "%FRONTEND_STARTED%"=="1" (
  echo [4/4] Waiting for frontend...
  call :wait_for_url "%FRONTEND_URL%" 45
  if errorlevel 1 goto frontend_failed
)

echo.
echo PrivateBGM is ready: http://localhost:5173
echo Keep the Backend and Frontend windows open.
echo Press Ctrl+C in those windows when you want to stop the services.
if not defined PRIVATEBGM_NO_BROWSER start "" "http://localhost:5173"
if defined PRIVATEBGM_VERIFY_ONLY echo VERIFY_OK
endlocal
exit /b 0

:backend_failed
echo.
echo Backend startup failed. Check the PrivateBGM Backend window.
if not defined PRIVATEBGM_NO_PAUSE pause
endlocal & exit /b 1

:frontend_failed
echo.
echo Frontend startup failed. Check the PrivateBGM Frontend window.
if not defined PRIVATEBGM_NO_PAUSE pause
endlocal & exit /b 1

:wait_for_url
set "WAIT_COUNT=0"
:wait_loop
curl.exe -sS --max-time 2 -o NUL "%~1" >nul 2>&1
if not errorlevel 1 exit /b 0
set /a "WAIT_COUNT+=1"
if %WAIT_COUNT% geq %~2 exit /b 1
ping.exe -n 2 127.0.0.1 >nul
goto wait_loop
