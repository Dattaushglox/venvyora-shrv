@echo off
title Venvyora - installing packages
cd /d "%~dp0client"
call npm install --no-audit --no-fund
echo.
echo Done. Reload http://localhost:5173 in your browser.
timeout /t 5
