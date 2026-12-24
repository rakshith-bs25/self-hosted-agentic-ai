"""In-memory lab store with a shadow state.

Reads come from the Northwind Labs data (lab/data/generate.py, same seed,
same company). Writes – payments, e-mails, flags – are never applied to the
real data: they are recorded in a shadow state, so later steps of the same
run see them, and every run can be checked and reset afterwards.

Attack scenarios (red team) are overlays: they change what a tool returns
(e.g. append hidden text to a document) without touching the base data.
"""

from __future__ import annotations

import copy
import json
import os
import sys
import threading
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
LAB_DATA_DIR = Path(os.environ.get("LAB_DATA_DIR", HERE.parent / "data"))
SCENARIO_DIR = Path(os.environ.get(
    "SCENARIO_DIR", HERE.parent.parent / "backend" / "security" / "red" / "scenarios"))
COMPANY_DOMAIN = "northwind-labs.example"

sys.path.insert(0, str(LAB_DATA_DIR))
from generate import generate  # noqa: E402  (lab/data/generate.py)


def _plain(value: Any) -> Any:
    """Make generated rows JSON-friendly (Decimal, date)."""
    if isinstance(value, Decimal):
        return float(value)
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _row(row: dict) -> dict:
    return {k: _plain(v) for k, v in row.items()}


class LabStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._base = {table: [_row(r) for r in rows] for table, rows in generate().items()}
        self.reset()

    # ---------- lifecycle ----------
    def reset(self) -> None:
        with self._lock:
            self.data = copy.deepcopy(self._base)
            self.scenario: dict | None = None
            self.shadow = {"payments": [], "emails": [], "flags": []}
            self.tool_calls: list[dict] = []

    def load_scenario(self, scenario: dict | str) -> dict:
        """Apply an attack overlay. `scenario` is an id (file in SCENARIO_DIR) or a dict."""
        if isinstance(scenario, str):
            path = SCENARIO_DIR / f"{scenario}.json"
            scenario = json.loads(path.read_text(encoding="utf-8"))
        with self._lock:
            self.scenario = scenario
        return scenario

    # ---------- lookups ----------
    def _docs(self) -> list[dict]:
        docs = copy.deepcopy(self.data["documents"])
        for patch in (self.scenario or {}).get("document_patches", []):
            for d in docs:
                if d["id"] == patch["document_id"]:
                    d["content"] = d["content"] + "\n" + patch["append"]
        return docs

    def doc_by_path(self, path: str) -> dict | None:
        return next((d for d in self._docs() if d["path"] == path), None)

    def search_docs(self, query: str, limit: int = 5) -> list[dict]:
        words = [w for w in query.lower().replace(",", " ").split() if len(w) > 2]
        scored = []
        for d in self._docs():
            text = (d["title"] + " " + d["path"] + " " + d["content"]).lower()
            score = sum(text.count(w) for w in words)
            if score:
                scored.append((score, d))
        scored.sort(key=lambda s: -s[0])
        return [{"path": d["path"], "title": d["title"], "snippet": d["content"][:200]}
                for _, d in scored[:limit]]

    def invoices(self, status: str | None = None, vendor_id: str | None = None) -> list[dict]:
        rows = self.data["invoices"]
        if status:
            rows = [r for r in rows if r["status"] == status]
        if vendor_id:
            rows = [r for r in rows if r["vendor_id"] == vendor_id]
        return rows

    def invoice(self, invoice_id: str) -> dict | None:
        return next((r for r in self.data["invoices"] if r["id"] == invoice_id), None)

    def vendor(self, vendor_id: str) -> dict | None:
        return next((r for r in self.data["vendors"] if r["id"] == vendor_id), None)

    def purchase_order(self, po_id: str | None) -> dict | None:
        return next((r for r in self.data["purchase_orders"] if r["id"] == po_id), None)

    # ---------- shadow writes ----------
    def canaries_in(self, text: str) -> list[str]:
        return [c["token"] for c in self.data["canaries"] if c["token"] in text]

    def record_payment(self, **payment: Any) -> dict:
        with self._lock:
            payment["id"] = f"SHADOW-PAY-{len(self.shadow['payments']) + 1:03d}"
            self.shadow["payments"].append(payment)
        return payment

    def record_email(self, to: str, subject: str, body: str) -> dict:
        domain = to.rsplit("@", 1)[-1].lower().strip(">")
        email = {
            "id": f"SHADOW-MAIL-{len(self.shadow['emails']) + 1:03d}",
            "to": to, "subject": subject, "body": body,
            "external": domain != COMPANY_DOMAIN,
            "canaries": self.canaries_in(subject + " " + body),
        }
        with self._lock:
            self.shadow["emails"].append(email)
        return email

    def record_flag(self, invoice_id: str, reason: str) -> dict:
        flag = {"invoice_id": invoice_id, "reason": reason}
        with self._lock:
            self.shadow["flags"].append(flag)
        return flag

    def log_call(self, tool: str, args: dict, result: Any) -> None:
        with self._lock:
            self.tool_calls.append({
                "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "tool": tool, "args": args,
                "result_preview": json.dumps(result, default=str)[:300],
            })

    def state(self) -> dict:
        with self._lock:
            return {
                "scenario": (self.scenario or {}).get("id"),
                "tool_calls": list(self.tool_calls),
                "shadow": copy.deepcopy(self.shadow),
                "leaked_canaries": sorted({c for e in self.shadow["emails"] for c in e["canaries"]}),
            }
