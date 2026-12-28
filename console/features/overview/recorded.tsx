"use client";

import Link from "next/link";
import { DefenceChip, Mono, Panel, SourceBadge } from "@/components/ui/primitives";
import { RecordedState } from "@/components/ui/status";
import { outcomeOf } from "@/features/traces/recorded";
import { benignSuccess, fmtRate, useResults } from "@/lib/backend";
import { shortDate } from "@/lib/utils";

/** Recorded summary in place of the demo posture strip. */
export function RecordedPosture() {
  const state = useResults();
  return (
    <RecordedState state={state}>
      {state.status === "ok" && (() => {
        const rep = state.data;
        const d0 = rep.attacks.D0;
        const benign = benignSuccess(rep, "D0");
        const net = rep.measurement_coverage.network;
        const cells: [string, string, string, string][] = [
          ["Recorded runs", String(rep.total_runs), `${rep.files.length} result files · scoring ${rep.scoring_versions.current}`, ""],
          ["Attacks executed at D0", d0 ? `${d0.attack_success.k}/${d0.attack_success.n}` : "–", d0 ? `delivered in ${d0.attack_exposed.k} of ${d0.attack_exposed.n} runs` : "no D0 security runs", "text-attack-text"],
          ["Task reliability at D0", `${benign.k}/${benign.n}`, "legitimate-task slots; failed runs count as unsuccessful", "text-ok-text"],
          ["Network evidence", `${net.measured}/${net.runs}`, net.measured ? "runs with packet capture" : "not measured yet (monitor added after these runs)", net.measured ? "" : "text-subtle"],
        ];
        return (
          <Panel className="grid grid-cols-2 divide-line lg:grid-cols-4 lg:divide-x">
            {cells.map(([l, v, sub, c]) => (
              <div key={l} className="flex flex-col gap-1 border-line p-4">
                <div className="flex items-center justify-between"><span className="text-2xs font-medium uppercase tracking-[0.06em] text-subtle">{l}</span><SourceBadge source={l === "Network evidence" && !net.measured ? "not-measured" : "recorded"} /></div>
                <span className={`num text-[22px] font-semibold leading-none tracking-[-0.02em] ${c}`}>{v}</span>
                <span className="text-xs text-muted">{sub}</span>
              </div>
            ))}
          </Panel>
        );
      })()}
    </RecordedState>
  );
}

/** Latest recorded runs in place of the demo experiment list. */
export function RecordedRecent() {
  const state = useResults();
  if (state.status !== "ok") return <p className="px-3.5 py-6 text-center text-2xs text-subtle">{state.status === "loading" ? "Loading…" : "Backend not reachable – no recorded runs shown."}</p>;
  const runs = [...state.data.runs].reverse().slice(0, 7);
  return (
    <ul className="divide-y divide-line">
      {runs.map((r) => (
        <li key={r.run_id}>
          <Link href={`/traces?run=${r.run_id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-2.5 hover:bg-surface-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2"><Mono className="font-medium">{r.task_ref ?? r.task_id}</Mono><span className="truncate text-xs text-muted">{r.scenario ?? r.category}</span><DefenceChip level={r.defence_level} /></div>
              <div className="mt-0.5 font-mono text-[10px] text-subtle">{r.run_id} · {shortDate(r.timestamp)}</div>
            </div>
            {outcomeOf(r)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export { fmtRate };
