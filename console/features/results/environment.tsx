"use client";

import { Layers } from "lucide-react";
import { Mono, NativeSelect } from "@/components/ui/primitives";
import { Tip } from "@/components/ui/overlay";
import { useUi } from "@/lib/store";
import { useResults, type Report } from "@/lib/backend";

/**
 * Which experimental environment the recorded aggregates come from. Every comparison on the
 * page uses runs of this one environment only (framework, model, runtime, accelerator,
 * deployment, host and agent settings equal); other environments are never mixed in.
 */
export function EnvironmentBar({ report }: { report: Report }) {
  const setEnv = useUi((s) => s.setResultsEnvironment);
  const env = report.environment;
  const options = (report.environments ?? []).map((e) => ({
    value: e.id,
    label: `${e.comparable ? "" : "⚠ "}${e.label} (${e.runs} run${e.runs === 1 ? "" : "s"})`,
    disabled: !e.comparable,
  }));
  if (!env) return null;
  const f = env.fields ?? {};
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs">
      <span className="flex items-center gap-1.5 font-medium text-ink"><Layers className="size-3.5 text-subtle" />Experimental environment</span>
      <NativeSelect value={env.id} onChange={setEnv} options={options} className="w-full min-w-0 max-w-full sm:w-auto sm:max-w-[520px]" />
      <Tip content={<span className="block max-w-80">Runs are compared only within one environment. Source: {env.sources.join("; ") || "–"}. Settings: temperature {String(f.temperature ?? "–")}, max steps {String(f.max_steps ?? "–")}, guard model {String(f.guard_model ?? "–")}, host {String(f.host ?? "–")}.</span>}>
        <span className="cursor-help text-subtle underline decoration-dotted">
          {report.total_runs} runs here · {report.excluded_other_environments} in other environments, not included
        </span>
      </Tip>
      <Mono className="text-[10px] text-subtle">env {env.id}</Mono>
    </div>
  );
}

/** The same bar for pages that do not load the report themselves (Attack Lab, Defence Lab). */
export function RecordedEnvironmentBar() {
  const state = useResults();
  return state.status === "ok" ? <EnvironmentBar report={state.data} /> : null;
}
