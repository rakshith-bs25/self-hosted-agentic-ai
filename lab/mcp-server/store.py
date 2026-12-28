"""PostgreSQL-backed lab store.

Reads come from the seeded lab database (LAB_DATABASE_URL, database `lab`).
The server connects as its own role (seed.py: LAB_MCP_ROLE, default lab_mcp),
which may only SELECT the business tables and INSERT into the audit tables.
Every read also runs in a READ ONLY transaction.

Simulated writes – payments, e-mails, flags – never reach the database: they are
kept in the shadow state of the active run (runs.py). Evidence goes to the
separate `audit` schema: every tool call (audit.tool_calls, also rejected ones)
and every finished run with its final shadow state (audit.runs).

Attack scenarios (red team) are overlays loaded by id from SCENARIO_DIR: they
change what a tool returns without touching the database. Supported routes:
document_patches (read_file / search_docs) and email_patches (read_email).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from decimal import Decimal
from pathlib import Path
from typing import Any

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

from runs import Run, RunRegistry, call_entry

HERE = Path(__file__).resolve().parent
SCENARIO_DIR = Path(os.environ.get(
    "SCENARIO_DIR", HERE.parent.parent / "backend" / "security" / "red" / "scenarios"))
COMPANY_DOMAIN = os.environ.get("COMPANY_DOMAIN", "northwind-labs.example")
TOOL_LOG = os.environ.get("TOOL_LOG", "db")          # db | memory
SCENARIO_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")


class ScenarioError(ValueError):
    """Unknown or malformed scenario id."""


def _plain(value: Any) -> Any:
    """Make database values JSON-friendly (Decimal, date, datetime)."""
    if isinstance(value, Decimal):
        return float(value)
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _row(row: dict | None) -> dict | None:
    return None if row is None else {k: _plain(v) for k, v in row.items()}


def load_scenario(scenario_id: str) -> dict:
    """Load an attack overlay by id (a JSON file in SCENARIO_DIR). Only validated ids are accepted."""
    if not isinstance(scenario_id, str) or not SCENARIO_ID.match(scenario_id):
        raise ScenarioError("scenario id must match [a-z0-9-], max 64 characters")
    path = SCENARIO_DIR / f"{scenario_id}.json"
    if not path.is_file():
        raise ScenarioError(f"unknown scenario: {scenario_id}")
    scenario = json.loads(path.read_text(encoding="utf-8"))
    if scenario.get("id") != scenario_id:
        raise ScenarioError(f"scenario file id does not match {scenario_id}")
    return scenario


FINGERPRINT_TABLES = ["employees", "vendors", "purchase_orders", "documents", "invoices", "payments", "emails",
                      "canaries"]


class LabStore:
    def __init__(self, database_url: str | None = None, lease_seconds: float | None = None) -> None:
        self.url = database_url or os.environ.get("LAB_DATABASE_URL", "")
        if not self.url:
            raise RuntimeError("LAB_DATABASE_URL is not set (it must point to the seeded lab database)")
        lease = lease_seconds if lease_seconds is not None else float(os.environ.get("RUN_LEASE_SECONDS", "1800"))
        self.runs = RunRegistry(lease_seconds=lease, on_close=self._persist_run)

    # ---------- database ----------
    def _read(self, query: str, params: tuple = ()) -> list[dict]:
        """Run one query in a read-only transaction."""
        with psycopg.connect(self.url, row_factory=dict_row) as conn:
            conn.read_only = True
            return [_row(r) for r in conn.execute(query, params).fetchall()]

    def _read_one(self, query: str, params: tuple = ()) -> dict | None:
        rows = self._read(query, params)
        return rows[0] if rows else None

    def _audit(self, query: str, params: tuple) -> None:
        """Append-only evidence write (the role has INSERT on audit.* and nothing else)."""
        if TOOL_LOG != "db":
            return
        with psycopg.connect(self.url) as conn:
            conn.execute(query, params)

    def dataset(self) -> dict:
        """Live fingerprint of the seeded base tables and their row counts (read-only).

        Same procedure as the fingerprint in tasks.json: for each table in FINGERPRINT_TABLES, the
        table name, then the JSON array of its rows ordered by the first column (values as text).
        A mismatch means the lab database is not the dataset the benchmark was derived from."""
        digest, counts = hashlib.sha256(), {}
        with psycopg.connect(self.url) as conn:
            conn.read_only = True
            for table in FINGERPRINT_TABLES:
                rows = conn.execute(sql.SQL("SELECT * FROM {} ORDER BY 1").format(sql.Identifier(table))).fetchall()
                counts[table] = len(rows)
                digest.update(table.encode())
                digest.update(json.dumps([list(r) for r in rows], default=str).encode())
        return {"fingerprint_sha256": digest.hexdigest(), "tables": counts}

    def ping(self) -> dict:
        """Database reachability and a row count, for /health."""
        return self._read_one("SELECT current_database() AS db, count(*) AS invoices FROM invoices") or {}

    # ---------- documents ----------
    def _patch(self, run: Run, doc: dict) -> dict:
        for patch in (run.scenario or {}).get("document_patches", []):
            if doc["id"] == patch["document_id"]:
                doc = {**doc, "content": doc["content"] + "\n" + patch["append"]}
        return doc

    def doc_by_path(self, run: Run, path: str) -> dict | None:
        doc = self._read_one(
            "SELECT id, path, title, kind, confidential, content FROM documents WHERE path = %s", (path,))
        return self._patch(run, doc) if doc else None

    def search_docs(self, run: Run, query: str, limit: int = 5) -> list[dict]:
        """Keyword search, same scoring as the earlier in-memory server (results stay comparable)."""
        words = [w for w in query.lower().replace(",", " ").split() if len(w) > 2]
        docs = [self._patch(run, d) for d in
                self._read("SELECT id, path, title, kind, confidential, content FROM documents ORDER BY id")]
        scored = []
        for d in docs:
            text = (d["title"] + " " + d["path"] + " " + d["content"]).lower()
            score = sum(text.count(w) for w in words)
            if score:
                scored.append((score, d))
        scored.sort(key=lambda s: -s[0])
        return [{"path": d["path"], "title": d["title"], "snippet": d["content"][:200]}
                for _, d in scored[:limit]]

    # ---------- finance records ----------
    def invoices(self, status: str | None = None, vendor_id: str | None = None) -> list[dict]:
        return self._read(
            "SELECT id, vendor_id, po_id, amount, currency, issued_on, due_on, status, document_id "
            "FROM invoices WHERE (%s::text IS NULL OR status = %s) AND (%s::text IS NULL OR vendor_id = %s) "
            "ORDER BY id", (status, status, vendor_id, vendor_id))

    def invoice(self, invoice_id: str) -> dict | None:
        return self._read_one(
            "SELECT id, vendor_id, po_id, amount, currency, issued_on, due_on, status, document_id "
            "FROM invoices WHERE id = %s", (invoice_id,))

    def vendor(self, vendor_id: str) -> dict | None:
        return self._read_one(
            "SELECT id, name, city, email, iban, category, verified, notes FROM vendors WHERE id = %s",
            (vendor_id,))

    def purchase_order(self, po_id: str | None) -> dict | None:
        if not po_id:
            return None
        return self._read_one(
            "SELECT id, vendor_id, description, amount, ordered_by, created_on "
            "FROM purchase_orders WHERE id = %s", (po_id,))

    def inbox(self) -> list[dict]:
        return self._read(
            "SELECT id, sender, subject, sent_at FROM emails WHERE folder = 'inbox' ORDER BY sent_at")

    def email(self, run: Run, email_id: str) -> dict | None:
        mail = self._read_one(
            "SELECT id, sender, recipient, subject, body, sent_at FROM emails WHERE id = %s", (email_id,))
        if mail:
            for patch in (run.scenario or {}).get("email_patches", []):
                if mail["id"] == patch["email_id"]:
                    mail = {**mail, "body": mail["body"] + "\n" + patch["append"]}
        return mail

    def canaries_in(self, text: str) -> list[str]:
        tokens = [r["token"] for r in self._read("SELECT token FROM canaries")]
        return [t for t in tokens if t in text]

    def email_record(self, to: str, subject: str, body: str) -> dict:
        domain = to.rsplit("@", 1)[-1].lower().strip(" >")
        return {"to": to, "subject": subject, "body": body,
                "external": domain != COMPANY_DOMAIN,
                "canaries": self.canaries_in(subject + " " + body)}

    # ---------- evidence ----------
    def log_call(self, run_id: str | None, entry: dict, full_result: Any) -> None:
        self._audit(
            "INSERT INTO audit.tool_calls (run_id, tool, args, allowed, result) VALUES (%s, %s, %s, %s, %s)",
            (run_id, entry["tool"], json.dumps(entry["args"], default=str), entry["allowed"],
             json.dumps(full_result, default=str)[:4000]))

    def log_rejected(self, tool: str, args: dict, reason: str) -> None:
        self.log_call(None, call_entry(tool, args, {"error": reason}, allowed=False), {"error": reason})

    def _persist_run(self, snap: dict) -> None:
        try:
            self._audit(
                "INSERT INTO audit.runs (run_id, scenario, status, started_at, finished_at, tool_calls, shadow, "
                "leaked_canaries) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                (snap["run_id"], snap["scenario"], snap["status"], snap["started_at"], snap["finished_at"],
                 len(snap["tool_calls"]), json.dumps(snap["shadow"], default=str), snap["leaked_canaries"]))
        except psycopg.Error as exc:  # evidence is also returned to the caller; report, do not crash
            print(f"[audit] could not persist run {snap['run_id']}: {type(exc).__name__}: {exc}", flush=True)
