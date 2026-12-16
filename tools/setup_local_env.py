#!/usr/bin/env python3
"""Создаёт backend/.env для локального запуска. Существующий .env никогда не перезаписывается."""
import pathlib
import secrets

root = pathlib.Path(__file__).resolve().parent.parent
example = root / "backend" / ".env.example"
target = root / "backend" / ".env"

if target.exists():
    print("backend/.env уже существует — не трогаю.")
    raise SystemExit(0)

lines = []
for line in example.read_text(encoding="utf-8").splitlines():
    if line.startswith("AUTH_SECRET_KEY="):
        line = "AUTH_SECRET_KEY=" + secrets.token_urlsafe(48)
    lines.append(line)

target.write_text("\n".join(lines) + "\n", encoding="utf-8")
print("Создан backend/.env с новым AUTH_SECRET_KEY.")
