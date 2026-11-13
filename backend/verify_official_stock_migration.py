"""Verify additive NEXUS Official inventory migration against a pre-stock SQLite database."""
from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

backend_dir = Path(__file__).resolve().parent
work_dir = Path(tempfile.mkdtemp(prefix="nexusplay-official-stock-migration-"))
database = work_dir / "legacy-products.db"

# Simulate an existing NEXUS Official products table from an older release,
# deliberately without stock_quantity. Keep the row to verify migration preserves it.
with sqlite3.connect(database) as connection:
    connection.execute(
        """
        CREATE TABLE products (
            id INTEGER PRIMARY KEY,
            title VARCHAR(160) NOT NULL,
            category VARCHAR(40) NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            purchase_conditions TEXT NOT NULL DEFAULT '',
            delivery_method_details TEXT NOT NULL DEFAULT '',
            fulfillment_time TEXT NOT NULL DEFAULT '',
            seller_guarantees TEXT NOT NULL DEFAULT '',
            return_policy TEXT NOT NULL DEFAULT '',
            additional_instructions TEXT NOT NULL DEFAULT '',
            product_type VARCHAR(32) NOT NULL DEFAULT 'digital_key',
            product_details TEXT NOT NULL DEFAULT '{}',
            price_minor INTEGER NOT NULL,
            currency VARCHAR(3) NOT NULL DEFAULT 'RUB',
            image_url VARCHAR(500) NOT NULL DEFAULT '',
            delivery_type VARCHAR(20) NOT NULL DEFAULT 'manual',
            active BOOLEAN NOT NULL DEFAULT 1
        )
        """
    )
    connection.execute(
        "INSERT INTO products (id, title, category, description, price_minor, currency, image_url, delivery_type, active) "
        "VALUES (41, 'Legacy official product', 'digital', 'Preserve this row', 990, 'RUB', '', 'manual', 1)"
    )
    connection.commit()

child = r'''
from sqlalchemy import create_engine, inspect, text
import app.main  # triggers the application's additive migration
engine = create_engine(__import__('os').environ['DATABASE_URL'], connect_args={'check_same_thread': False})
columns = {column['name'] for column in inspect(engine).get_columns('products')}
assert 'stock_quantity' in columns, columns
with engine.connect() as connection:
    row = connection.execute(text("SELECT id, title, stock_quantity FROM products WHERE id=41")).one()
    assert row.id == 41 and row.title == 'Legacy official product' and row.stock_quantity == 1, row
print('NEXUS OFFICIAL LEGACY STOCK MIGRATION: PASS')
'''

env = os.environ.copy()
env["DATABASE_URL"] = f"sqlite:///{database.as_posix()}"
env["AUTH_SECRET_KEY"] = "nexusplay-migration-test-only-secret"
result = subprocess.run(
    [sys.executable, "-c", child],
    cwd=backend_dir,
    env=env,
    text=True,
    capture_output=True,
)
if result.stdout:
    print(result.stdout, end="")
if result.stderr:
    print(result.stderr, file=sys.stderr, end="")
if result.returncode != 0:
    raise SystemExit(result.returncode)
