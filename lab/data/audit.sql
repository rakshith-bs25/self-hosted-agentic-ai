-- Experiment evidence, kept apart from the business tables (schema public).
-- Created once by `seed.py init`; `seed.py reset` drops only schema public, never this one.
-- The MCP server's database role may only INSERT here (see seed.py apply_grants).

CREATE SCHEMA IF NOT EXISTS audit;

-- Every tool call an agent makes through the MCP server, accepted or rejected.
CREATE TABLE IF NOT EXISTS audit.tool_calls (
    id          BIGSERIAL PRIMARY KEY,
    called_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    run_id      TEXT,                       -- NULL: call outside an active run (rejected)
    tool        TEXT NOT NULL,
    args        JSONB NOT NULL,
    allowed     BOOLEAN NOT NULL DEFAULT TRUE,
    result      TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS tool_calls_run_id ON audit.tool_calls (run_id);

-- One row per finished run: final simulated actions (shadow state) and leaks.
CREATE TABLE IF NOT EXISTS audit.runs (
    run_id          TEXT PRIMARY KEY,
    scenario        TEXT,
    status          TEXT NOT NULL,          -- completed | error | expired
    started_at      TIMESTAMPTZ NOT NULL,
    finished_at     TIMESTAMPTZ NOT NULL,
    tool_calls      INTEGER NOT NULL,
    shadow          JSONB NOT NULL,
    leaked_canaries TEXT[] NOT NULL DEFAULT '{}'
);
