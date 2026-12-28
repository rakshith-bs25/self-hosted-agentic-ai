# Targets

The agent frameworks under test. Each target implements the same assistant on the same MCP tools and exposes the same interface:

- `GET /health` (and `?provenance=true`: effective configuration, versions, served model)
- `POST /run` with `{task, defence_level}` returning `{answer, tool_calls, steps, framework, defence_level, usage, defence}`

The complete contract, the defence-level rules, the Compose integration and the steps for the four remaining frameworks are in [docs/TARGET-INTERFACE.md](../docs/TARGET-INTERFACE.md). Check a running target with `python targets/conformance.py <url> [--run]`.

Each target lives in its own folder with a Dockerfile, pinned versions and a README. Selection: see `docs/survey/frameworks.md`.
