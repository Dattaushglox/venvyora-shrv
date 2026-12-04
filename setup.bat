@echo off
REM One-time setup on Windows. Double-click or run from the venvyora folder.
echo.
echo  == Venvyora setup (Midnight Syntax) ==
echo.

call npm run setup || goto :err

echo.
echo  -- Python ML service venv --
cd ml-service
python -m venv .venv || goto :err
call .venv\Scripts\python -m pip install --upgrade pip
call .venv\Scripts\python -m pip install -r requirements.txt || goto :err
cd ..

if not exist client\.env copy client\.env.example client\.env >nul
if not exist server\.env copy server\.env.example server\.env >nul

echo.
echo  Done. Next:
echo    1. Fill server\.env (at least one LLM key) and client\.env (Supabase) - or leave client\.env blank for demo mode
echo    2. Run supabase\schema.sql in the Supabase SQL editor
echo    3. npm run dev     then open http://localhost:5173
echo.
pause
exit /b 0

:err
echo.
echo  Setup failed - read the error above.
pause
exit /b 1
