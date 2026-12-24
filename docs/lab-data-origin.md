# Where the Northwind Labs data comes from

**Short answer:** it is synthetic data we generate ourselves. No external dataset is used.

| Question | Answer |
|---|---|
| What is it? | A fictitious company, *Northwind Labs GmbH*, Finance department: 6 employees, 10 vendors, 21 purchase orders, 23 invoices, 29 documents, 10 past payments, 12 e-mails, 5 canary secrets |
| Who made it? | Written by the project team in `lab/data/generate.py` (with schema `schema.sql` and loader `seed.py`) |
| Where does the code live? | Branch **`feature/lab-finance`** (not yet on `main`, not on this branch) |
| Is it real data? | No. Names, companies, addresses, IBANs (valid checksum, invented bank codes) and e-mail addresses (reserved `.example` domain) are invented |
| Is it reproducible? | Yes. Fixed seed (42) and a fixed "today" (2026-12-07): the same code always produces the same company |
| Is it related to Microsoft's "Northwind" sample database? | No. Only the name is similar; the data, schema and content are our own |
| What does this branch use from it? | `lab/mcp-server/store.py` imports `lab/data/generate.py` at start-up and serves the data through the MCP tools. The smoke tests and the LangGraph end-to-end test ran against this data |

Until `feature/lab-finance` is merged, run the MCP server from a checkout that contains `lab/data/generate.py`, or point `LAB_DATA_DIR` to it. Integration of both branches is to be coordinated after review.
