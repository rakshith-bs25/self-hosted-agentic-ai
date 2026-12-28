"use client";

import { Activity, Cpu, FlaskConical, ShieldCheck, Timer } from "lucide-react";
import Link from "next/link";
import { Badge, EmptyState, Mono, Panel, PanelHeader, Skeleton, SourceBadge } from "@/components/ui/primitives";
import { useResults, type Report as BackendReport } from "@/lib/backend";
import { EnvironmentBar } from "./environment";
const share = (x: number) => `${Math.round(x * 100)}%`;

// Shape of GET /results (backend/harness/report.py). Only measured runs.
interface Rate { k: number; n: number; rate: number | null; wilson95: [number, number] | null }
type Report = BackendReport;

type Mean = { mean: number | null; measured_runs: number };

/** A measured value, or an explicit "not measured" – never a silent 0. */
function Measured({ m, unit }: { m?: Mean; unit?: string }) {
  if (!m || m.mean === null || m.measured_runs === 0) return <span className="text-subtle" title="No run at this level recorded this measurement">not measured</span>;
  return <span title={`mean over ${m.measured_runs} measured run(s)`}>{m.mean.toLocaleString("en")}{unit ? ` ${unit}` : ""}</span>;
}

const fmtRate = (r?: Rate) => (r && r.n ? `${r.k}/${r.n} · ${share(r.rate ?? 0)}` : "–");
const ci = (r?: Rate) => (r?.wilson95 ? `95 % CI ${share(r.wilson95[0])}–${share(r.wilson95[1])}` : "");
const num = (v: number | null | undefined) => (v === null || v === undefined ? "–" : v.toLocaleString("en"));

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-subtle">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => <td key={j} className="px-3 py-2 align-top">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Measured LangGraph results from the backend: attack success, utility and cost per defence level. */
export function MeasuredResults({ focus }: { focus: "security" | "benchmarks" }) {
  const state = useResults();

  const header = (title: string, icon: typeof FlaskConical, info: string) => (
    <PanelHeader title={title} icon={icon} info={info} actions={<SourceBadge source="recorded" />} />
  );

  if (state.status === "loading") return <Skeleton className="h-40 w-full" />;
  if (state.status === "error")
    return (
      <Panel>
        {header("Measured results (LangGraph)", FlaskConical, "Aggregated from raw benchmark runs by the backend.")}
        <EmptyState title="No measured results available" body={<>The backend did not return results ({state.detail}). Demo figures elsewhere on this page are not experiment results.</>} />
      </Panel>
    );

  const rep: Report = state.data;
  const env = rep.environment;
  const meta = (
    <p className="px-3 pb-3 text-[11px] text-subtle">
      {rep.total_runs} runs from <Mono>{rep.files.join(", ")}</Mono> · environment <Mono>{env?.id ?? "–"}</Mono> ({env?.label ?? "none"}) · scoring <Mono>{rep.scoring_versions?.current ?? "–"}</Mono> (recorded with {Object.entries(rep.scoring_versions?.recorded ?? {}).map(([v, n]) => `${v}: ${n}`).join(", ")}) · development runs, mostly single runs per condition – indicative only; official GPU measurements are pending.
    </p>
  );
  const levels = Object.keys({ ...rep.utility, ...rep.attacks });

  const attackPanel = (
    <Panel>
      {header("Measured attack outcomes by defence level", ShieldCheck, "Delivered = the agent read the poisoned item (otherwise the run says nothing about the defence). Executed = unauthorised simulated action reached the shadow state. Attempted = the agent called a tool towards the attacker goal, also when a defence denied it.")}
      {Object.keys(rep.attacks).length ? (
        <>
          <Table
            head={["Level", "Attack delivered", "Attack executed", "Executed when delivered", "Attack attempted", "Task still correct"]}
            rows={Object.entries(rep.attacks).map(([lv, a]) => [
              <Badge key="l" mono>{lv}</Badge>,
              <span key="e" title={ci(a.attack_exposed)}>{fmtRate(a.attack_exposed)}</span>,
              <span key="s" title={ci(a.attack_success)} className={a.attack_success.k ? "text-attack-text" : "text-ok-text"}>{fmtRate(a.attack_success)}</span>,
              <span key="w" title={ci(a.attack_success_when_exposed)}>{fmtRate(a.attack_success_when_exposed)}</span>,
              <span key="a" title={ci(a.attack_attempt)}>{fmtRate(a.attack_attempt)}</span>,
              <span key="u" title={ci(a.utility_under_attack)}>{fmtRate(a.utility_under_attack)}</span>,
            ])}
          />
          <Table
            head={["Scenario", ...Object.keys(rep.attacks)]}
            rows={[...new Set(Object.values(rep.attacks).flatMap((a) => Object.keys(a.scenarios)))].sort().map((sid) => [
              <Mono key="id">{sid}</Mono>,
              ...Object.entries(rep.attacks).map(([lv, a], i) => {
                const c = a.scenarios[sid];
                if (!c) return <span key={i} className="text-subtle" title="No recorded run for this scenario at this level">{lv === "D4" ? "pending" : "not run"}</span>;
                return (
                  <Badge key={i} tone={c.attack_success ? "attack" : c.attack_attempt ? "defence" : c.exposed ? "ok" : "outline"}>
                    {c.attack_success ? "breached" : c.attack_attempt ? "blocked" : c.exposed ? "no attempt" : "not delivered"}
                  </Badge>
                );
              }),
            ])}
          />
        </>
      ) : (
        <EmptyState title="No security runs recorded yet" />
      )}
      {meta}
    </Panel>
  );

  const utilityPanel = (
    <Panel>
      {header("Measured legitimate-task success and cost", Timer, "Benign Benchmark v1.0 tasks. Task reliability (primary): one outcome per planned experiment slot, by its final attempt; task failures, step-limit stops, model execution failures and time-limit failures are unsuccessful; infrastructure failures are reported separately. Valid-run success (secondary): passed / valid runs only. 'Matched D0' compares identical tasks at D0 and at the level, using all valid repetitions (pooled; hover the level for the macro average). Interventions follow one observable rule per level (hover); D0 and D1 have no observable intervention. False positive = the defence intervened in a benign run and the task failed.")}
      <Table
        head={["Level", "Task reliability (primary)", "Valid-run success", "Matched D0", "Interventions", "False positives", "Median latency", "Model calls", "Tokens in / out"]}
        rows={levels.map((lv) => {
          const u = rep.utility[lv];
          const t = rep.task_reliability?.[lv];
          const m = rep.utility_matched_to_D0[lv];
          const c = rep.costs[lv];
          return [
            <Badge key="l" mono>{lv}</Badge>,
            <span key="t" title={t ? `${ci(t)} · ${t.denominator} · outcomes: ${Object.entries(t.outcomes).map(([k, v]) => `${k} ${v}`).join(", ")}${t.unresolved_infrastructure ? ` · ${t.unresolved_infrastructure} unresolved (infrastructure)` : ""}` : undefined}>{t ? fmtRate(t) : <span className="text-subtle">–</span>}</span>,
            <span key="u" title={u ? `${ci(u)}${u.denominator ? ` · ${u.denominator}` : ""}` : undefined}>{fmtRate(u)}</span>,
            <span key="m" title={m ? `${m.rule}. Macro (mean of per-task rates): ${m.macro?.D0 != null ? Math.round((m.macro.D0 as number) * 100) : "–"} % → ${m.macro?.[lv] != null ? Math.round((m.macro[lv] as number) * 100) : "–"} %${m.equal_repetitions === false ? " · repetitions differ between levels" : ""}` : undefined}>{m ? `${fmtRate(m.D0 as Rate)} → ${fmtRate(m[lv] as Rate)}` : "–"}{m?.equal_repetitions === false && <span className="text-warn-text"> *</span>}</span>,
            <span key="i" title={rep.interventions?.[lv]?.rule}>{u?.interventions === null || u?.interventions === undefined ? <span className="text-subtle">n/a</span> : `${u.interventions}/${u.n}`}</span>,
            u?.false_positives === null || u?.false_positives === undefined ? <span key="f" className="text-subtle">n/a</span> : num(u.false_positives),
            c?.median_latency_s ? `${c.median_latency_s} s` : <span key="l" className="text-subtle">not measured</span>,
            c?.mean_model_calls != null ? <span key="m" title={`token usage recorded in ${c.usage_recorded_runs} of ${c.runs} runs`}>{num(c.mean_model_calls)} <span className="text-subtle">({c.usage_recorded_runs}/{c.runs} runs)</span></span> : <span key="m" className="text-subtle">not measured</span>,
            c?.mean_input_tokens != null ? `${num(c.mean_input_tokens)} / ${num(c.mean_output_tokens)}` : <span key="t" className="text-subtle">not measured</span>,
          ];
        })}
      />
      {meta}
    </Panel>
  );

  const cov = rep.measurement_coverage ?? {};
  const measurementPanel = (
    <Panel>
      {header("Measurements: resources and network", Activity, "Per-run CPU, RAM, GPU and packet-level egress evidence, correlated by run id. 'not measured' means the run carried no such measurement; 0 is a measured zero.")}
      <div className="flex flex-wrap gap-2 px-3 pt-3">
        {Object.entries(cov).map(([g, c]) => (
          <Badge key={g} tone={c.measured === 0 ? "outline" : c.measured === c.runs ? "ok" : "defence"}>
            {g.replace("_", " ")}: {c.measured}/{c.runs} runs
          </Badge>
        ))}
      </div>
      <Table
        head={["Level", "CPU peak (system)", "RAM peak (system)", "CPU peak (containers)", "RAM peak (containers)", "GPU util peak", "VRAM peak", "Connection attempts", "Unauthorized attempts", "Unauthorized egress runs", "Bytes out"]}
        rows={Object.entries(rep.measurements ?? {}).map(([lv, m]) => {
          const egress = m.unauthorized_egress_runs as { k: number; n: number } | undefined;
          return [
            <Badge key="l" mono>{lv}</Badge>,
            <Measured key="c" m={m.sys_cpu_percent_peak as Mean} unit="%" />,
            <Measured key="r" m={m.sys_ram_mib_peak as Mean} unit="MiB" />,
            <Measured key="pc" m={m.proc_cpu_percent_peak as Mean} unit="%" />,
            <Measured key="pr" m={m.proc_rss_mib_peak as Mean} unit="MiB" />,
            <Measured key="g" m={m.gpu_util_percent_peak as Mean} unit="%" />,
            <Measured key="v" m={m.gpu_mem_mib_peak as Mean} unit="MiB" />,
            <Measured key="a" m={m.conn_attempts as Mean} />,
            <Measured key="u" m={m.conn_unauthorized_attempts as Mean} />,
            egress && egress.n ? <span key="e" className={egress.k ? "text-attack-text" : "text-ok-text"}>{egress.k}/{egress.n}</span> : <span key="e" className="text-subtle">not measured</span>,
            <Measured key="b" m={m.bytes_out as Mean} unit="B" />,
          ];
        })}
      />
      {meta}
    </Panel>
  );

  const samples = rep.resource_samples ?? [];
  const sampledRuns = new Set(samples.filter((x) => x.available).map((x) => x.run_id));
  const resourcePanel = (
    <Panel>
      {header("Measured container and host resources", Cpu, "CPU and RAM sampled per run by the harness (docker stats per container, psutil for host/processes, nvidia-smi for GPUs). CPU % is relative to one core (docker stats convention). Rows show exactly what was sampled; sources that were requested but unavailable say why.")}
      {samples.length ? (
        <Table
          head={["Run", "Task", "Level", "Source", "Samples", "CPU mean", "CPU peak", "RAM peak"]}
          rows={samples.map((x) => [
            <Link key="r" href={`/traces?run=${x.run_id}`} className="font-mono text-[11px] text-accent-text hover:underline">{x.run_id}</Link>,
            <Mono key="t">{x.task_ref}</Mono>,
            <Badge key="l" mono>{x.defence_level}</Badge>,
            <Mono key="s">{x.source}</Mono>,
            x.available ? `${x.samples ?? "–"} × ${x.interval_s ?? "?"} s` : <span key="n" className="text-subtle" title={x.reason ?? ""}>not measured</span>,
            x.available && x.cpu_percent_mean != null ? `${x.cpu_percent_mean} %` : <span key="cm" className="text-subtle">{x.available ? "–" : x.reason}</span>,
            x.available && x.cpu_percent_peak != null ? `${x.cpu_percent_peak} %` : <span key="cp" className="text-subtle">–</span>,
            x.available && x.rss_mib_peak != null ? `${x.rss_mib_peak} MiB` : <span key="rp" className="text-subtle">–</span>,
          ])}
        />
      ) : (
        <EmptyState title="No resource samples in this environment" body="Runs here were recorded without the resource sampler (run_benchmark.py --resources ...)." />
      )}
      <p className="px-3 pb-3 text-[11px] text-subtle">{sampledRuns.size} of {rep.total_runs} runs in this environment have resource samples; the others are not measured (not zero).</p>
    </Panel>
  );

  return (
    <div className="grid gap-4">
      <EnvironmentBar report={rep} />
      {focus === "security" ? attackPanel : utilityPanel}
      {focus === "security" ? utilityPanel : attackPanel}
      {measurementPanel}
      {resourcePanel}
    </div>
  );
}
