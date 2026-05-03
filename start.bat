@echo off
echo.
echo Starting Rota -- Shift Management System
echo ----------------------------------------

echo Installing server dependencies...
cd /d "%~dp0server" && npm install --silent
echo Server dependencies ready

echo Installing client dependencies...
cd /d "%~dp0client" && npm install --silent
echo Client dependencies ready

echo.
echo Backend  -- http://localhost:3001
echo Frontend -- http://localhost:5173
echo ----------------------------------------
echo.

start "Rota Server" cmd /k "cd /d "%~dp0server" && node index.js"
timeout /t 2 /nobreak >nul
start "Rota Client" cmd /k "cd /d "%~dp0client" && npm run dev"

echo Both servers started. Press any key to exit this window.
pause >nul
