// Live health, proxied server-side: the browser cannot reach the API's
// internal Docker address. Same checks as the original console page
// (GET /health and GET /targets on API_URL).

export const dynamic = "force-dynamic";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

type Target = { name: string; url: string; reachable: boolean };

async function timed<T>(fn: () => Promise<T>): Promise<{ value: T | null; ms: number }> {
  const t = performance.now();
  try {
    return { value: await fn(), ms: Math.round(performance.now() - t) };
  } catch {
    return { value: null, ms: Math.round(performance.now() - t) };
  }
}

export async function GET() {
  const signal = AbortSignal.timeout(4000);
  const health = await timed(async () => (await fetch(`${API_URL}/health`, { cache: "no-store", signal })).ok);
  const targets = await timed(async () => {
    const r = await fetch(`${API_URL}/targets`, { cache: "no-store", signal });
    return r.ok ? ((await r.json()) as Target[]) : null;
  });
  return Response.json({
    checkedAt: new Date().toISOString(),
    apiUrl: API_URL,
    api: { reachable: health.value === true, latencyMs: health.ms },
    targets: targets.value ?? [],
  });
}
