"""Initialise or reset the lab database (synthetic Finance data) and its permissions.

Usage (LAB_DATABASE_URL points to the lab database, as an owner/admin user):

  python seed.py init                    # safe: creates database, tables, data, audit schema
                                         # and roles only if missing; never deletes anything
  python seed.py reset --confirm <db>    # DESTRUCTIVE: rebuilds the business tables (schema
                                         # public) from the seed; the audit schema is kept
  python seed.py grants                  # re-apply the MCP role's permissions only

The MCP server connects as its own role (LAB_MCP_ROLE, default lab_mcp, password
LAB_MCP_PASSWORD): SELECT on the business tables, INSERT on the audit tables, nothing else.
"""

from __future__ import annotations

import argparse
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
AUDIT_TABLES = ["tool_calls", "runs"]
# Never initialise or reset these databases (system and application databases).
PROTECTED_DATABASES = {"postgres", "template0", "template1", "purplelab"}


def _dbname(url: str) -> str:
    return psycopg.conninfo.conninfo_to_dict(url)["dbname"]


def _check_target(url: str) -> str:
    dbname = _dbname(url)
    protected = PROTECTED_DATABASES | {os.environ.get("APP_DATABASE_NAME", "purplelab")}
    if dbname in protected:
        sys.exit(f"refusing to use database '{dbname}': it is not a disposable lab database")
    return dbname


def ensure_database(url: str) -> bool:
    """Create the lab database if it does not exist yet. Returns True if created."""
    dbname = _dbname(url)
    admin_url = psycopg.conninfo.make_conninfo(url, dbname="postgres")
    with psycopg.connect(admin_url, autocommit=True) as conn:
        exists = conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (dbname,)).fetchone()
        if not exists:
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(dbname)))
            return True
    return False


def _load_business_data(conn: psycopg.Connection) -> dict[str, int]:
    conn.execute((HERE / "schema.sql").read_text(encoding="utf-8"))
    data = generate()
    counts = {}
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


def _migrate_legacy_tool_calls(conn: psycopg.Connection) -> int:
    """Copy tool calls from the old public.tool_calls table (before the audit schema existed)
    into audit.tool_calls, so a later reset cannot lose them. Idempotent; never deletes."""
    if not conn.execute("SELECT to_regclass('public.tool_calls') IS NOT NULL").fetchone()[0]:
        return 0
    cur = conn.execute(
        "INSERT INTO audit.tool_calls (called_at, run_id, tool, args, allowed, result) "
        "SELECT l.called_at, l.run_id, l.tool, l.args, l.allowed, l.result FROM public.tool_calls l "
        "WHERE NOT EXISTS (SELECT 1 FROM audit.tool_calls a WHERE a.called_at = l.called_at "
        "AND a.run_id IS NOT DISTINCT FROM l.run_id AND a.tool = l.tool AND a.args = l.args)")
    return cur.rowcount


def _is_initialised(conn: psycopg.Connection) -> bool:
    return conn.execute("SELECT to_regclass('public.invoices') IS NOT NULL").fetchone()[0]


def apply_grants(conn: psycopg.Connection, dbname: str) -> str:
    """Create/refresh the MCP role: read-only business tables, insert-only audit tables."""
    role = os.environ.get("LAB_MCP_ROLE", "lab_mcp")
    password = os.environ.get("LAB_MCP_PASSWORD", "")
    if not password:
        sys.exit("LAB_MCP_PASSWORD is not set (password of the MCP server's database role)")
    r = sql.Identifier(role)
    if not conn.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (role,)).fetchone():
        conn.execute(sql.SQL("CREATE ROLE {}").format(r))
    conn.execute(sql.SQL("ALTER ROLE {} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT "
                         "NOREPLICATION NOBYPASSRLS PASSWORD {}").format(r, sql.Literal(password)))
    statements = [
        "GRANT CONNECT ON DATABASE {db} TO {r}",
        "REVOKE CREATE ON SCHEMA public FROM PUBLIC",
        "REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC",
        "REVOKE ALL ON SCHEMA public FROM {r}",
        "REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {r}",
        "REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM {r}",
        "GRANT USAGE ON SCHEMA public TO {r}",
        "REVOKE ALL ON SCHEMA audit FROM PUBLIC",
        "REVOKE ALL ON ALL TABLES IN SCHEMA audit FROM PUBLIC, {r}",
        "REVOKE ALL ON ALL SEQUENCES IN SCHEMA audit FROM PUBLIC, {r}",
        "GRANT USAGE ON SCHEMA audit TO {r}",
        "GRANT USAGE ON SEQUENCE audit.tool_calls_id_seq TO {r}",
    ]
    for stmt in statements:
        conn.execute(sql.SQL(stmt).format(db=sql.Identifier(dbname), r=r))
    for table in TABLE_ORDER:
        conn.execute(sql.SQL("GRANT SELECT ON {} TO {}").format(sql.Identifier("public", table), r))
    for table in AUDIT_TABLES:
        conn.execute(sql.SQL("GRANT INSERT ON {} TO {}").format(sql.Identifier("audit", table), r))
    return role


def init(url: str) -> dict:
    """Non-destructive: only creates what is missing."""
    dbname = _check_target(url)
    created = ensure_database(url)
    with psycopg.connect(url) as conn:  # one transaction: all or nothing
        conn.execute((HERE / "audit.sql").read_text(encoding="utf-8"))
        migrated = _migrate_legacy_tool_calls(conn)
        if _is_initialised(conn):
            counts, action = {}, "already initialised – no data changed"
        else:
            counts, action = _load_business_data(conn), "seeded"
        role = apply_grants(conn, dbname)
    if migrated:
        action += f"; copied {migrated} legacy tool calls to audit.tool_calls"
    return {"database": dbname, "created": created, "action": action, "counts": counts, "role": role}


def reset(url: str, confirm: str) -> dict:
    """Destructive: drop and rebuild schema public (business data). The audit schema stays."""
    dbname = _check_target(url)
    if confirm != dbname:
        sys.exit(f"reset rebuilds database '{dbname}'; repeat its name with --confirm {dbname}")
    ensure_database(url)
    with psycopg.connect(url) as conn:
        conn.execute((HERE / "audit.sql").read_text(encoding="utf-8"))
        _migrate_legacy_tool_calls(conn)  # keep old evidence before public is dropped
        conn.execute("DROP SCHEMA IF EXISTS public CASCADE")
        conn.execute("CREATE SCHEMA public")
        counts = _load_business_data(conn)
        role = apply_grants(conn, dbname)
    return {"database": dbname, "action": "reset", "counts": counts, "role": role}


def grants(url: str) -> dict:
    dbname = _check_target(url)
    with psycopg.connect(url) as conn:
        conn.execute((HERE / "audit.sql").read_text(encoding="utf-8"))
        role = apply_grants(conn, dbname)
    return {"database": dbname, "action": "grants applied", "role": role}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Initialise or reset the lab database.")
    sub = ap.add_subparsers(dest="command", required=True)
    sub.add_parser("init", help="create missing database, tables, data and roles (non-destructive)")
    p_reset = sub.add_parser("reset", help="DESTRUCTIVE: rebuild the business tables from the seed")
    p_reset.add_argument("--confirm", required=True, help="name of the lab database, to confirm")
    sub.add_parser("grants", help="re-apply the MCP role's permissions")
    args = ap.parse_args(argv)

    url = os.environ.get("LAB_DATABASE_URL")
    if not url:
        sys.exit("LAB_DATABASE_URL is not set")
    if args.command == "init":
        result = init(url)
    elif args.command == "reset":
        result = reset(url, args.confirm)
    else:
        result = grants(url)
    print(f"{result['database']}: {result['action']} (MCP role: {result['role']})")
    for table, n in result.get("counts", {}).items():
        print(f"  {table:16} {n}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
