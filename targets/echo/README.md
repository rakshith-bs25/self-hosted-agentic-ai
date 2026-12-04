# Echo target

A fake agent with no model. It calls one MCP tool and returns the result, to prove the pipeline (console → api → target → MCP server) works.

It is also the template for real targets: copy this folder to `targets/<framework>/`, keep the `/health` and `/run` interface, and replace the logic with the framework's agent.
