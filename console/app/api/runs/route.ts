// Forwards one run to the backend (POST /runs → target /run). Used by the
// Studio's "Run on live target" action. Mirrors backend/api/main.py RunRequest.

export const dynamic = "force-dynamic";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

export async function POST(req: Request) {
  const body = (await req.json()) as { target: string; task: string; defence_level: string };
  try {
    const r = await fetch(`${API_URL}/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ target: body.target, task: body.task, defence_level: body.defence_level }),
      signal: AbortSignal.timeout(180_000),
    });
    const text = await r.text();
    return new Response(text, { status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "application/json" } });
  } catch (e) {
    return Response.json({ detail: `Backend not reachable at ${API_URL}: ${(e as Error).message}` }, { status: 502 });
  }
}
