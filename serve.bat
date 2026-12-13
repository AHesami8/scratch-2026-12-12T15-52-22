@echo off
REM RhythmForge local server for Android testing
REM Requires Python 3 (https://python.org) or Node.js

set PORT=8080

echo ============================================
echo   RhythmForge - Local Test Server
echo ============================================
echo.

REM Show LAN IP so you can open it on your phone
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /C:"IPv4"') do (
  echo   Open on your phone:  http://%%a:%PORT%
)

echo.
echo   On this PC:          http://localhost:%PORT%
echo   Make sure phone and PC are on the SAME Wi-Fi.
echo   Press Ctrl+C to stop.
echo.

where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server %PORT%
  goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server %PORT%
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  npx --yes serve -l %PORT% .
  goto :eof
)

echo [ERROR] Python or Node.js not found.
echo Install Python 3 from https://python.org and run this file again.
pause
