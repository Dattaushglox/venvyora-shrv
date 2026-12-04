@echo off
title Venvyora frontend
cd /d "%~dp0client"
where npm >nul 2>nul || (echo Node.js / npm not found. Install Node 20+ from https://nodejs.org & pause & exit /b 1)
echo Checking packages...
call npm install --no-audit --no-fund || (pause & exit /b 1)
echo.
echo  Starting Venvyora at http://localhost:5173  (close this window to stop)
echo.
call npm run dev
pause
