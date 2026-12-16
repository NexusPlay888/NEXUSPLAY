#!/usr/bin/env bash
# NEXUSPLAY — локальный запуск (macOS / Linux). Запуск: bash run-local.sh [demo]
set -e
cd "$(dirname "$0")"

command -v python3 >/dev/null || { echo "[!] Нужен Python 3.11+ (https://www.python.org/downloads/)"; exit 1; }
command -v npm >/dev/null     || { echo "[!] Нужен Node.js 18+ (https://nodejs.org)"; exit 1; }

echo "[1/4] Настройка backend..."
[ -d backend/.venv ] || python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -q --upgrade pip
backend/.venv/bin/python -m pip install -q -r backend/requirements.txt
backend/.venv/bin/python tools/setup_local_env.py
[ "$1" = "demo" ] && backend/.venv/bin/python tools/seed_demo_data.py --yes

echo "[2/4] Установка frontend..."
( cd frontend && { [ -d node_modules ] || npm ci; } )

echo "[3/4] Запуск backend:  http://localhost:8000  (документация: /docs)"
( cd backend && exec .venv/bin/python -m uvicorn app.main:app --reload --port 8000 ) &
BACK=$!
trap 'kill $BACK 2>/dev/null' EXIT INT TERM

echo "[4/4] Запуск сайта:    http://localhost:5173   (остановить: Ctrl+C)"
cd frontend && npm run dev -- --port 5173 --strictPort
