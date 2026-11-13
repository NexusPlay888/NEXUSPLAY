"""Test additive v11.3.3 schema migration against a minimal legacy users table."""
from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent
work = Path(tempfile.mkdtemp(prefix="nexusplay-v1133-migration-"))
database = work / "legacy.db"
with sqlite3.connect(database) as connection:
    connection.execute(
        "CREATE TABLE marketplace_users ("
        "telegram_id BIGINT PRIMARY KEY, username VARCHAR(64), "
        "first_name VARCHAR(128) NOT NULL DEFAULT '', last_name VARCHAR(128), "
        "created_at DATETIME)"
    )
    connection.execute(
        "INSERT INTO marketplace_users (telegram_id, username, first_name) VALUES (123, 'old_id', 'Old User')"
    )

check = r'''
from sqlalchemy import inspect, text
from app.db import engine
import app.main
inspector = inspect(engine)
columns = {item["name"] for item in inspector.get_columns("marketplace_users")}
required = {"avatar_url", "public_nickname", "public_nickname_normalized", "bio"}
assert required <= columns, (required, columns)
assert inspector.has_table("user_rewards"), "user_rewards table was not created"
indexes = {item["name"] for item in inspector.get_indexes("marketplace_users")}
assert "uq_marketplace_users_public_nickname_normalized" in indexes, indexes
with engine.connect() as connection:
    row = connection.execute(text("SELECT telegram_id, username, public_nickname FROM marketplace_users WHERE telegram_id=123")).one()
    assert tuple(row) == (123, "old_id", None), tuple(row)
'''
env = os.environ.copy()
env["DATABASE_URL"] = f"sqlite:///{database.as_posix()}"
env["AUTH_SECRET_KEY"] = "test-only-secret-for-nexusplay-v1133-tests"
env.pop("NEXUS_DATABASE_URL", None)
result = subprocess.run(
    [sys.executable, "-c", check], cwd=root, env=env,
    text=True, capture_output=True,
)
if result.returncode != 0:
    print(result.stdout)
    print(result.stderr, file=sys.stderr)
    raise SystemExit(result.returncode)
print("NEXUSPLAY v11.3.3 LEGACY SCHEMA MIGRATION: PASS")
