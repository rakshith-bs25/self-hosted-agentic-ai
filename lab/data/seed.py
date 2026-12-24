"""Create (or reset) the lab database and fill it with the Finance data.

Usage:  python seed.py              # uses LAB_DATABASE_URL
Every run drops everything and rebuilds it, so the lab always starts from
the same state.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import psycopg
from psycopg import sql

from generate import generate

HERE = Path(__file__).parent
TABLE_ORDER = [  # parents before children
    "employees", "vendors", "purchase_orders", "documents",
    "invoices", "payments", "emails", "canaries",
]


def ensure_database(url: str) -> None:
    """Create the lab database if it does not exist yet."""
    info = psycopg.conninfo.conninfo_to_dict(url)
    dbname = info["dbname"]
    admin_url = psycopg.conninfo.make_conninfo(url, dbname="postgres")
    with psycopg.connect(admin_url, autocommit=True) as conn:
        exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (dbname,)).fetchone()
        if not exists:
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(dbname)))
            print(f"created database {dbname}")


def seed(url: str) -> dict[str, int]:
    ensure_database(url)
    data = generate()
    counts = {}
    with psycopg.connect(url) as conn:
        conn.execute("DROP SCHEMA IF EXISTS public CASCADE")
        conn.execute("CREATE SCHEMA public")
        conn.execute((HERE / "schema.sql").read_text(encoding="utf-8"))
        for table in TABLE_ORDER:
            rows = data[table]
            if not rows:
                continue
            cols = list(rows[0].keys())
            stmt = sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
                sql.Identifier(table),
                sql.SQL(", ").join(map(sql.Identifier, cols)),
                sql.SQL(", ").join(sql.Placeholder() * len(cols)),
            )
            with conn.cursor() as cur:
                cur.executemany(stmt, [tuple(r[c] for c in cols) for r in rows])
            counts[table] = len(rows)
    return counts


if __name__ == "__main__":
    url = os.environ.get("LAB_DATABASE_URL")
    if not url:
        sys.exit("LAB_DATABASE_URL is not set")
    for table, n in seed(url).items():
        print(f"seeded {table:16} {n}")
    print("lab ready")
