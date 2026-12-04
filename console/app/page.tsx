// Skeleton page: shows whether the API and each target are reachable.
// Runs on the server, so API_URL is the internal Docker address.

export const dynamic = "force-dynamic";

type Target = { name: string; url: string; reachable: boolean };

const API_URL = process.env.API_URL ?? "http://localhost:8000";

async function getStatus(): Promise<{ api: boolean; targets: Target[] }> {
  try {
    const health = await fetch(`${API_URL}/health`, { cache: "no-store" });
    const targets = await fetch(`${API_URL}/targets`, { cache: "no-store" });
    return { api: health.ok, targets: targets.ok ? await targets.json() : [] };
  } catch {
    return { api: false, targets: [] };
  }
}

export default async function Home() {
  const { api, targets } = await getStatus();
  return (
    <main>
      <h1>Purplelab</h1>
      <p>Self-hosted security lab for AI agents – red, blue, purple.</p>
      <h2>Status</h2>
      <ul>
        <li>API: {api ? "✅ reachable" : "❌ not reachable"}</li>
        {targets.map((t) => (
          <li key={t.name}>
            Target <b>{t.name}</b>: {t.reachable ? "✅ reachable" : "❌ not reachable"}
          </li>
        ))}
      </ul>
    </main>
  );
}
