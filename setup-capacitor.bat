@echo off
setlocal
color 0B
echo ============================================
echo   Noayan - Capacitor Android Setup
echo ============================================
echo.
echo   Requirements:
echo     - Node.js LTS  (https://nodejs.org)
echo     - Android Studio (https://developer.android.com/studio)
echo.
echo   This script will:
echo     1. Install Capacitor packages
echo     2. Create android/ project
echo     3. Sync web assets
echo.
echo   Just double-click to run. Takes ~2 min.
echo ============================================
echo.
pause

where node >nul 2>nul
if %errorlevel% NEQ 0 (
  echo [ERROR] Node.js not found. Install from https://nodejs.org then run this again.
  pause
  exit /b 1
)

echo.
echo [1/5] Creating package.json (if not exists)...
if not exist package.json (
  call npm init -y
)

echo.
echo [2/5] Installing Capacitor...
call npm i @capacitor/core @capacitor/cli @capacitor/android

if %errorlevel% NEQ 0 (
  echo [ERROR] npm install failed. Check your internet.
  pause
  exit /b 1
)

echo.
echo [3/5] Ensuring capacitor.config.json is correct...
if not exist capacitor.config.json (
  echo {
  echo   "appId": "com.noayan.app",
  echo   "appName": "Noayan",
  echo   "webDir": "."
  echo } > capacitor.config.json
)

echo.
echo [4/5] Adding Android platform...
call npx cap add android

if %errorlevel% NEQ 0 (
  echo [WARN] cap add android reported errors. Android folder may exist already. Continuing...
)

echo.
echo [5/5] Syncing web assets...
call npx cap sync android

echo.
echo ============================================
echo   DONE!
echo ============================================
echo.
echo   Next steps:
echo   1. Run:  npx cap open android
echo   2. Wait for Android Studio to load + Gradle sync
echo   3. Build -> Build Bundle(s)/APK(s) -> Build APK(s)
echo   4. Find APK at: android\app\build\outputs\apk\debug\app-debug.apk
echo.
echo   To copy to phone: plug USB or use WhatsApp/Telegram yourself.
echo ============================================

echo.
choice /C YN /M "Open Android Studio now? (Y/N)"
if %errorlevel%==1 (
  call npx cap open android
)

pause
endlocal
