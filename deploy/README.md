# Deploy

Docker Compose for the whole lab (backend, console, targets, MCP server, PostgreSQL, Redis, model engine), and setup notes for the GPU server. Later: Helm charts.

- Laptop: Ollama as engine
- Server: vLLM as engine

Never commit credentials, `.env` files or real data. Use `.env.example` for templates.
