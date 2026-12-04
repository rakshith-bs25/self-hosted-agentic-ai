# Targets

The agent frameworks under test. Each target implements the same assistant on the same MCP tools and exposes the same interface:

- `POST /run` with `{task, defence_level}` returning `{answer, tool_calls, steps}`

Each target lives in its own folder with a Dockerfile, pinned versions and a README. Selection: see `docs/survey/frameworks.md`.
