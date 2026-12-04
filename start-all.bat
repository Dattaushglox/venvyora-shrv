@echo off
title Venvyora - web, API and ML
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js not found. Install Node 20+ from https://nodejs.org & pause & exit /b 1)

echo.
echo  [1/3] Node packages (fast after the first run)...
call npm install --no-audit --no-fund || goto err
call npm --prefix server install --no-audit --no-fund || goto err
call npm --prefix client install --no-audit --no-fund || goto err

echo  [2/3] Config files...
if not exist server\.env copy server\.env.example server\.env >nul
if not exist client\.env copy client\.env.example client\.env >nul

echo  [3/3] Python ML service...
if exist "ml-service\.venv\.installed" goto ml_ok
where python >nul 2>nul || goto ml_skip
echo        Creating the Python environment - first run only, takes a few minutes...
python -m venv ml-service\.venv || goto ml_skip
"ml-service\.venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r ml-service\requirements.txt || goto ml_skip
echo ok> "ml-service\.venv\.installed"

:ml_ok
echo.
echo  Starting web (http://localhost:5173), API (5000) and ML (8000). Close this window to stop.
echo.
call npm run dev
goto end

:ml_skip
echo.
echo  ML service skipped: Python 3.10+ not found, or its packages failed to install.
echo  Everything else runs; statement imports use the in-browser fallback.
echo  Starting web (http://localhost:5173) and API (5000). Close this window to stop.
echo.
call npm run dev:noml
goto end

:err
echo.
echo  Something failed above. Read the error, then run this file again.

:end
pause
