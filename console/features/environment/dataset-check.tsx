"use client";

import { Badge, Mono, SourceBadge } from "@/components/ui/primitives";
import { useDataset } from "@/lib/backend";

/**
 * Live check of the seeded lab database through the API (fingerprint and row counts only – no rows leave
 * the MCP server). The tables below are the console's display copy of the same generated dataset, with
 * the company shown under its console name.
 */
export function DatasetCheck({ displayCounts }: { displayCounts: Record<string, number> }) {
  const ds = useDataset();
  if (ds.status === "loading") return <div className="mb-3 text-2xs text-subtle">Checking the lab database…</div>;
  if (ds.status === "error")
    return <div className="mb-3 flex items-center gap-2 text-2xs text-subtle"><SourceBadge source="not-measured" />Lab database not checked: {ds.detail}</div>;
  const d = ds.data;
  if (!d.available)
    return <div className="mb-3 flex items-center gap-2 text-2xs text-subtle"><SourceBadge source="not-measured" />Lab database not checked: {d.reason}</div>;
  const diff = Object.entries(d.tables ?? {}).filter(([t, n]) => displayCounts[t] !== undefined && displayCounts[t] !== n);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface px-3 py-2 text-2xs">
      <SourceBadge source="live" />
      {d.matches_benchmark ? <Badge tone="ok">seeded dataset verified</Badge> : <Badge tone="attack">dataset differs from the benchmark</Badge>}
      <span className="text-muted">fingerprint <Mono>{d.fingerprint_sha256?.slice(0, 12)}…</Mono> (benchmark <Mono>{d.expected_sha256.slice(0, 12)}…</Mono>)</span>
      <span className="text-muted">{Object.entries(d.tables ?? {}).map(([t, n]) => `${t} ${n}`).join(" · ")}</span>
      <span className="text-subtle">{diff.length ? `display copy differs in: ${diff.map(([t]) => t).join(", ")}` : "row counts equal the display copy below"}; company and domain are renamed for the console.</span>
    </div>
  );
}
