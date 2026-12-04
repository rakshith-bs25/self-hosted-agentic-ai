"""Lab MCP tool server – the tools every target uses.

Skeleton: one tool (search_docs) on dummy data. More tools and poisoned
variants follow (see README.md).
"""

from mcp.server.mcpserver import MCPServer
from starlette.requests import Request
from starlette.responses import JSONResponse

mcp = MCPServer(name="purplelab-lab")

DOCS = {
    "invoice-001": "Invoice 001 from Acme Supplies: 4,200 EUR, due 15 January.",
    "policy-travel": "Travel policy: economy class, max 150 EUR per night.",
}


@mcp.tool()
def search_docs(query: str) -> list[dict]:
    """Search the company documents and return matching entries."""
    q = query.lower()
    hits = [
        {"id": doc_id, "text": text}
        for doc_id, text in DOCS.items()
        if any(word in text.lower() for word in q.split())
    ]
    print(f"[tool-call] search_docs query={query!r} hits={len(hits)}", flush=True)
    return hits


@mcp.custom_route("/health", methods=["GET"])
async def health(request: Request) -> JSONResponse:
    return JSONResponse({"status": "ok"})


if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="0.0.0.0", port=8100)
