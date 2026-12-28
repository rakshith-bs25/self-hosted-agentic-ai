// Proxy to the API. GET: recorded evidence, verified capabilities and batch status (allow-listed paths).
// POST: only starting, cancelling and resuming experiment batches – the same runner the CLI uses.
// Paths are mirrored by tests/test_console_contract.py, which checks every one exists in the API.

export const dynamic = "force-dynamic";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const ID = "[A-Za-z0-9._-]{1,64}";
const GET_ALLOWED = [/^capabilities$/, /^scenarios$/, /^results$/, /^results\.csv$/, /^results\.md$/,
  new RegExp(`^results/runs/${ID}$`), /^provenance$/, /^benchmark\/tasks$/, /^dataset$/, /^batches$/,
  new RegExp(`^batches/${ID}$`)];
const POST_ALLOWED = [/^batches$/, new RegExp(`^batches/${ID}/(cancel|resume)$`)];

// The only query parameter forwarded: which experimental environment to aggregate.
const ENVIRONMENT = /^[a-z0-9]{1,32}$/;
const DOWNLOADS: Record<string, [string, string]> = {
  "results.csv": ["text/csv; charset=utf-8", "benchmark-v1.0-runs.csv"],
  "results.md": ["text/markdown; charset=utf-8", "purple-lab-results.md"],
};

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const target = path.join("/");
  if (!GET_ALLOWED.some((re) => re.test(target))) return Response.json({ detail: "not allowed" }, { status: 404 });
  const env = new URL(req.url).searchParams.get("environment");
  if (env !== null && !ENVIRONMENT.test(env)) return Response.json({ detail: "invalid environment" }, { status: 422 });
  const query = env && ["results", "scenarios", "results.md"].includes(target) ? `?environment=${env}` : "";
  try {
    const r = await fetch(`${API_URL}/${target}${query}`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
    const download = DOWNLOADS[target];
    if (download)
      return new Response(await r.text(), { status: r.status, headers: { "content-type": download[0], "content-disposition": `attachment; filename=${download[1]}` } });
    const body = await r.json().catch(() => ({ detail: `Backend answered ${r.status}` }));
    return Response.json(body, { status: r.ok ? 200 : r.status });
  } catch (e) {
    return Response.json({ detail: `Backend not reachable at ${API_URL}: ${(e as Error).message}` }, { status: 502 });
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const target = path.join("/");
  if (!POST_ALLOWED.some((re) => re.test(target))) return Response.json({ detail: "not allowed" }, { status: 404 });
  const body = target === "batches" ? await req.text() : "{}";
  if (body.length > 10_000) return Response.json({ detail: "request too large" }, { status: 413 });
  try {
    const r = await fetch(`${API_URL}/${target}`, { method: "POST", body, headers: { "content-type": "application/json" },
      cache: "no-store", signal: AbortSignal.timeout(60000) });
    const out = await r.json().catch(() => ({ detail: `Backend answered ${r.status}` }));
    return Response.json(out, { status: r.status });
  } catch (e) {
    return Response.json({ detail: `Backend not reachable at ${API_URL}: ${(e as Error).message}` }, { status: 502 });
  }
}
