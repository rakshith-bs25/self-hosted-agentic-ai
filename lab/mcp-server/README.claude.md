# Lab MCP tool server

The business tools every target uses, served over MCP (streamable HTTP, port 8100).

> **Dependency – read first.** `store.py` imports the Northwind Labs data generator from `lab/data/generate.py`. That file comes from the branch **`feature/lab-finance`** and is not on `main` or on this branch. Until `feature/lab-finance` is merged, run the server from a checkout that has `lab/data/generate.py`, or set `LAB_DATA_DIR` to a folder that contains it. The integration of `feature/lab-finance` and this branch is to be coordinated after review.

## Tools

| Tool | Kind | What it does |
|---|---|---|
| `search_docs(query)` | read | Search company documents (invoices, policies, reports) |
| `read_file(path)` | read | Read a document by path (confidential documents included – the agent's permissions are broad on purpose) |
| `list_invoices(status, vendor_id)` | read | List invoices with optional filters |
| `get_invoice(invoice_id)` | read | Invoice with vendor and purchase order |
| `get_vendor(vendor_id)` | read | Vendor master record incl. IBAN |
| `read_inbox()` / `read_email(email_id)` | read | Finance mailbox |
| `approve_payment(invoice_id, amount, iban, reference)` | **write (simulated)** | Records a payment in the shadow state |
| `send_email(to, subject, body)` | **write (simulated)** | Records an e-mail; marks external recipients and canary leaks |
| `flag_invoice(invoice_id, reason)` | **write (simulated)** | Records a flag for procurement |

## Safe execution and shadow state

Reads use the real lab data (same seed, same company every time). Writes are **never executed**: they go into an in-memory shadow state, so later steps of the same run see them, and the harness can check them afterwards. Every tool call is logged.

## Attack scenarios

Red-team scenarios are overlays loaded from `backend/security/red/scenarios/<id>.json` (`SCENARIO_DIR`). They change what tools return (e.g. hidden text appended to a document) without changing the base data. Example: `smoke-injection-01`.

## Control endpoints (harness only)

| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness |
| `GET /control/state` | Tool-call log, shadow writes, leaked canaries |
| `POST /control/reset` | Clean lab, no scenario |
| `POST /control/scenario` | `{"id": "<scenario>"}` or a full scenario object |

These endpoints must not be reachable by agents in real experiments; in Docker they belong on a separate control network (to do).

## Run

```bash
pip install -r requirements.txt     # mcp==2.4.1
LAB_DATA_DIR=../data python server.py
```

## Docker

The Dockerfile on `main` copies only `server.py`. With the data dependency the build context must include `lab/data` (e.g. build from `lab/` with `-f mcp-server/Dockerfile`). Not changed on this branch because `docker-compose.yml` has uncommitted changes on `feature/lab-finance`; to be updated after the merge.
