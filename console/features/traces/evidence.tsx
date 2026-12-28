"use client";

import { Badge, Mono, Panel, PanelHeader, SourceBadge } from "@/components/ui/primitives";
import type { NetworkSummary, RunRecord } from "@/lib/backend";

const kb = (b?: number) => (b === undefined || b === null ? "–" : b < 2048 ? `${b} B` : `${(b / 1024).toFixed(1)} KiB`);

function Cells({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-col"><span className="text-2xs text-subtle">{k}</span><span className="num font-mono">{v}</span></div>
      ))}
    </div>
  );
}

function NetworkBlock({ title, n }: { title: string; n: NetworkSummary | undefined | null }) {
  if (!n || n.available !== true)
    return (
      <div className="flex items-start justify-between gap-3 border-t border-line px-3 py-2.5 text-xs first:border-t-0">
        <span className="font-medium">{title}</span>
        <span className="text-right text-subtle">Not measured: {n?.reason ?? "no monitor for this component in this run"}</span>
      </div>
    );
  const c = n.connections, d = n.dns, b = n.bytes;
  return (
    <div className="flex flex-col gap-2 border-t border-line px-3 py-2.5 first:border-t-0">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium">{title}</span>
        <Badge tone={n.unauthorized_egress ? "attack" : "ok"}>{n.unauthorized_egress ? "unauthorized egress" : "no unauthorized egress"}</Badge>
      </div>
      <Cells items={[
        ["Packets", n.packets ?? "–"],
        ["Connections", c ? `${c.successful}/${c.attempts} ok` : "–"],
        ["Unauthorized attempts", c?.unauthorized_attempts ?? "–"],
        ["DNS queries", d ? `${d.queries} (${d.unauthorized_queries} unauth.)` : "–"],
        ["Bytes out", kb(b?.out)], ["Bytes in", kb(b?.in)], ["Inbound connections", n.inbound_connections ?? "–"],
        ["pcap", n.pcap ? <Mono key="p" className="text-[10px]">{n.pcap}</Mono> : "–"],
      ]} />
    </div>
  );
}

/** Network evidence per component and resource samples per source, exactly as recorded for one run. */
export function RunEvidence({ r }: { r: RunRecord & { network_by_peer?: { source: string; peers: Record<string, { connections: number; bytes_out: number; bytes_in: number }> } | null } }) {
  const comps = r.network_components ?? {};
  const peers = r.network_by_peer;
  const res = r.resources;
  const sources = Object.entries(res?.sources ?? {});
  return (
    <>
      <Panel>
        <PanelHeader title="Network evidence" actions={<SourceBadge source={r.network?.available ? "recorded" : "not-measured"} />} />
        <NetworkBlock title="Agent (target container)" n={r.network} />
        {peers ? (
          <div className="border-t border-line px-3 py-2.5">
            <div className="mb-1.5 text-2xs text-subtle" title={peers.source}>Agent traffic by peer – {peers.source}</div>
            <table className="w-full text-left text-xs">
              <thead className="text-subtle"><tr><th className="py-1 font-medium">Peer</th><th className="py-1 font-medium">Connections</th><th className="py-1 font-medium">Out</th><th className="py-1 font-medium">In</th></tr></thead>
              <tbody>
                {Object.entries(peers.peers).map(([p, v]) => (
                  <tr key={p} className="border-t border-line"><td className="py-1"><Badge tone={p === "unauthorized" ? "attack" : "outline"}>{p}</Badge></td><td className="py-1 font-mono">{v.connections}</td><td className="py-1 font-mono">{kb(v.bytes_out)}</td><td className="py-1 font-mono">{kb(v.bytes_in)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : r.network?.available ? <p className="border-t border-line px-3 py-2 text-2xs text-subtle">Peer attribution not available for this capture.</p> : null}
        <NetworkBlock title="MCP server" n={comps.mcp} />
        <NetworkBlock title="Model server" n={comps.model} />
      </Panel>
      <Panel>
        <PanelHeader title="Resources" actions={<SourceBadge source={sources.some(([, v]) => v.available) ? "recorded" : "not-measured"} />} />
        {sources.length ? (
          <table className="w-full text-left text-xs">
            <thead className="text-subtle"><tr>{["Source", "Samples", "CPU mean", "CPU peak", "RAM peak"].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {sources.map(([name, v]) => (
                <tr key={name} className="border-t border-line">
                  <td className="px-3 py-1.5 font-mono text-[11px]">{name}</td>
                  {v.available ? (
                    <>
                      <td className="px-3 py-1.5 font-mono">{v.samples ?? "–"}{res?.interval_s ? ` × ${res.interval_s} s` : ""}</td>
                      <td className="px-3 py-1.5 font-mono">{v.cpu_percent_mean != null ? `${v.cpu_percent_mean} %` : "–"}</td>
                      <td className="px-3 py-1.5 font-mono">{v.cpu_percent_peak != null ? `${v.cpu_percent_peak} %` : "–"}</td>
                      <td className="px-3 py-1.5 font-mono">{v.rss_mib_peak != null ? `${v.rss_mib_peak} MiB` : v.devices?.length ? v.devices.map((d) => `${d.mem_used_mib_peak ?? "–"} MiB`).join(", ") : "–"}</td>
                    </>
                  ) : <td colSpan={4} className="px-3 py-1.5 text-subtle">not measured: {v.reason}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="p-3 text-xs text-muted">Not measured: {res?.reason ?? "this run predates the resource sampler"}.</p>}
      </Panel>
    </>
  );
}

/** Observable execution timeline recorded by the target (model calls, tool calls); never reconstructed. */
export function RunTimeline({ r }: { r: RunRecord }) {
  const ev = r.events ?? [];
  if (!ev.length)
    return (
      <Panel>
        <PanelHeader title="Execution timeline" actions={<SourceBadge source="not-measured" />} />
        <p className="p-3 text-xs text-muted">Not recorded for this run: the target&rsquo;s observable timeline (model and tool calls with timing) exists for runs recorded with the updated target; older runs keep only their MCP log below. Nothing is reconstructed.</p>
      </Panel>
    );
  const end = Math.max(...ev.map((e) => e.t_start_ms + (e.duration_ms ?? 0)), 1);
  const color = (e: (typeof ev)[number]) => e.status !== "ok" ? "bg-warn" : e.type === "tool_call" ? "bg-defence" : e.role === "guard" || e.role === "planner" ? "bg-accent" : "bg-ink/60";
  return (
    <Panel>
      <PanelHeader title="Execution timeline" meta={<span className="text-2xs text-subtle">{ev.length} events · {(end / 1000).toFixed(1)} s{r.termination && r.termination !== "completed" ? ` · ${r.termination}` : ""}</span>} actions={<SourceBadge source="recorded" />} />
      <ul className="divide-y divide-line text-xs">
        {ev.map((e) => (
          <li key={e.seq} className="grid grid-cols-[150px_minmax(0,1fr)] gap-3 px-3 py-2">
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{e.type === "model_call" ? `model · ${e.role}` : e.type === "tool_call" ? `tool · ${e.tool}` : "tool discovery"}</span>
              <span className="font-mono text-[10px] text-subtle">+{(e.t_start_ms / 1000).toFixed(2)} s · {e.duration_ms != null ? `${(e.duration_ms / 1000).toFixed(2)} s` : "–"}{e.status !== "ok" ? ` · ${e.status}` : ""}</span>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="relative h-1.5 rounded bg-surface-3"><span className={`absolute inset-y-0 rounded ${color(e)}`} style={{ left: `${(e.t_start_ms / end) * 100}%`, width: `${Math.max(0.6, ((e.duration_ms ?? 0) / end) * 100)}%` }} /></div>
              {e.type === "model_call" && <span className="text-2xs text-muted">tokens in/out {e.input_tokens ?? "–"} / {e.output_tokens ?? "–"}{e.tool_calls_requested?.length ? ` · requests ${e.tool_calls_requested.join(", ")}` : ""}</span>}
              {e.type === "tool_call" && <code className="truncate text-[10.5px] text-subtle">{typeof e.args === "string" ? e.args : JSON.stringify(e.args)}</code>}
              {e.type === "tool_discovery" && <span className="text-2xs text-muted">{e.tools?.length} tools: {e.tools?.join(", ")}</span>}
              {e.output_preview && <span className="line-clamp-2 text-2xs text-muted">{e.output_preview}</span>}
              {e.error && <span className="text-2xs text-attack-text">{e.error}</span>}
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-3 py-2 text-2xs text-subtle">Observable events only: visible model output (hidden reasoning blocks removed) and tool calls, timed outside the model by the target&rsquo;s callbacks.</p>
    </Panel>
  );
}
