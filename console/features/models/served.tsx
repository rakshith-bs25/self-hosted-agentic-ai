"use client";

import { Cpu } from "lucide-react";
import { KeyValue, Mono, Panel, PanelHeader, SourceBadge } from "@/components/ui/primitives";
import { useCapabilities } from "@/lib/backend";

/** The model the target is actually configured with, read live from /capabilities. */
export function ServedModel() {
  const caps = useCapabilities();
  const entries = caps.status === "ok" ? Object.entries(caps.data.targets) : [];
  const hit = entries.find(([, x]) => x.reachable) ?? entries[0];
  const t = hit ? { name: hit[0], ...hit[1] } : undefined;
  return (
    <Panel>
      <PanelHeader title="Model in use" icon={Cpu} actions={<SourceBadge source={t?.reachable ? "live" : "not-measured"} />} />
      <div className="flex flex-col gap-2 p-4 text-xs">
        {caps.status === "loading" && <span className="text-subtle">Checking target…</span>}
        {caps.status === "error" && <span className="text-subtle">API not reachable – the configured model cannot be read.</span>}
        {caps.status === "ok" && !t?.reachable && <span className="text-subtle">No target reachable. Start the stack to read the configured model; the registry below is documentation.</span>}
        {t?.reachable && (
          <KeyValue items={[
            ["Target", <Mono key="t">{t.name}</Mono>],
            ["Model", <Mono key="m">{t.model ?? "–"}</Mono>],
            ["Served ids", <Mono key="i" className="break-all">{t.model_endpoint?.reachable ? (t.model_endpoint.ids ?? []).join(", ") || "–" : "endpoint not reachable"}</Mono>],
            ["Defence levels", <Mono key="d">{t.defence_levels.join(", ") || "–"}</Mono>],
          ]} />
        )}
      </div>
    </Panel>
  );
}
