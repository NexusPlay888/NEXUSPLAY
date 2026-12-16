@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
rem NEXUSPLAY - локальный запуск (Windows). Двойной клик или: run-local.bat demo

set "PY=python"
where python >nul 2>nul || set "PY=py -3"
%PY% --version >nul 2>nul || (echo [!] Не найден Python 3.11+. Установите: https://www.python.org/downloads/ ^(отметьте Add Python to PATH^) & pause & exit /b 1)
where npm >nul 2>nul || (echo [!] Не найден Node.js 18+. Установите: https://nodejs.org & pause & exit /b 1)

echo [1/4] Настройка backend...
if not exist "backend\.venv\Scripts\python.exe" %PY% -m venv backend\.venv
"backend\.venv\Scripts\python.exe" -m pip install -q --upgrade pip
"backend\.venv\Scripts\python.exe" -m pip install -q -r backend\requirements.txt || (echo [!] Не удалось установить зависимости backend & pause & exit /b 1)
"backend\.venv\Scripts\python.exe" tools\setup_local_env.py
if /i "%~1"=="demo" "backend\.venv\Scripts\python.exe" tools\seed_demo_data.py --yes

echo [2/4] Установка frontend...
if not exist "frontend\node_modules" (pushd frontend & call npm ci & popd)

echo [3/4] Запуск backend:  http://localhost:8000
start "NEXUSPLAY backend" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"

echo [4/4] Запуск сайта:    http://localhost:5173
start "NEXUSPLAY frontend" /D "%~dp0frontend" cmd /k "npm run dev -- --port 5173 --strictPort"

timeout /t 8 >nul
start "" http://localhost:5173
echo Готово. Закройте два чёрных окна, чтобы остановить сервер.
pause
