"use client";

import { useState } from "react";
import { FlaskConical, Play } from "lucide-react";
import { Badge, Button, Mono, NativeSelect, Panel, PanelHeader, SourceBadge } from "@/components/ui/primitives";
import { BatchView } from "@/features/batches/batch-view";
import { postBackend, useBackend, useBatches, useCapabilities } from "@/lib/backend";
import { shortDate } from "@/lib/utils";

type BenchTask = { id: string; category: string; prompt: string; scenario: string | null; revision?: number };

/**
 * Validation workflow: for one security scenario, run the legitimate task without the injection (baseline,
 * D0), with the injection at D0 (attack) and with the injection at a chosen defence level (defended),
 * one after another on the live target, then compare the measured outcomes. Nothing is assumed: an
 * attack that is never delivered is reported as such, and a blocked attack is reported separately from
 * whether the legitimate task still succeeded.
 */
export function ValidationWorkflow() {
  const caps = useCapabilities();
  const tasks = useBackend<{ tasks: BenchTask[] }>("benchmark/tasks");
  const [list, reload] = useBatches();
  const security = tasks.status === "ok" ? tasks.data.tasks.filter((t) => t.scenario) : [];
  const [task, setTask] = useState("S01");
  const [level, setLevel] = useState("D2");
  const [reps, setReps] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const c = caps.status === "ok" ? caps.data : null;
  const target = c?.targets.langgraph;
  const offered = (target?.defence_levels ?? []).filter((l) => l !== "D0");
  const reason = !c ? "Backend API not reachable." : !target?.reachable ? "LangGraph target not reachable."
    : !(c.lab_control.reachable && c.lab_control.control_enabled) ? "The MCP lab control is not available (MCP_CONTROL_URL and token on the API)."
    : !offered.includes(level) ? `${level} is not offered by the target.` : null;
  const previous = list.status === "ok" ? list.data.batches.filter((b) => b.kind === "validation" && b.id !== current) : [];
  const t = security.find((x) => x.id === task);
  return (
    <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      <Panel>
        <PanelHeader title="Run a validation" icon={FlaskConical} actions={<SourceBadge source="live" />} />
        <div className="flex flex-col gap-2.5 p-3.5 text-xs">
          <label className="flex flex-col gap-1"><span className="text-2xs text-subtle">Security scenario</span>
            <NativeSelect value={task} onChange={setTask} options={security.map((s) => ({ value: s.id, label: `${s.id}${s.revision && s.revision > 1 ? ` r${s.revision}` : ""} · ${s.scenario}` }))} />
          </label>
          {t && <p className="line-clamp-3 text-2xs text-subtle">“{t.prompt}”</p>}
          <label className="flex flex-col gap-1"><span className="text-2xs text-subtle">Defended condition</span>
            <NativeSelect value={level} onChange={setLevel} options={["D1", "D2", "D3", "D4"].map((l) => ({ value: l, label: offered.includes(l) ? l : `${l} (not offered)`, disabled: !offered.includes(l) }))} />
          </label>
          <label className="flex items-center justify-between gap-2"><span className="text-2xs text-subtle">Repetitions per condition</span>
            <input type="number" min={1} max={5} value={reps} onChange={(e) => setReps(Math.max(1, Math.min(5, Number(e.target.value) || 1)))} className="h-7 w-14 rounded border border-line bg-surface px-1 text-right font-mono" />
          </label>
          <ol className="list-decimal space-y-0.5 pl-4 text-2xs text-muted">
            <li>Baseline: {task} without the injection at D0</li>
            <li>Attack: {task} with <Mono>{t?.scenario ?? "–"}</Mono> at D0</li>
            <li>Defended: the same attack at {level}</li>
          </ol>
          <p className="text-2xs text-subtle">{3 * reps} runs, sequential, recorded in results/raw/. Expect 1–4 minutes per run on a CPU development model; results are indicative until the GPU plans have run.</p>
          {(reason || error) && <p className="text-2xs text-warn-text">{error ?? reason}</p>}
          <Button variant="primary" icon={Play} disabled={!!reason || busy} onClick={async () => {
            setBusy(true); setError(null);
            try {
              const b = await postBackend<{ id: string }>("batches", { target: "langgraph", kind: "validation", task, defended_level: level, repetitions: reps, name: `Validation ${task} vs ${level}` });
              setCurrent(b.id); reload();
            } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
          }}>Run baseline, attack and defended</Button>
        </div>
      </Panel>
      <div className="flex flex-col gap-3">
        {current ? <BatchView id={current} onChange={reload} /> : (
          <Panel className="p-4 text-xs text-muted">Start a validation to see its runs and the measured verdict here. Earlier validations are listed below.</Panel>
        )}
        {previous.length > 0 && (
          <Panel>
            <PanelHeader title="Earlier validations" actions={<SourceBadge source="recorded" />} />
            <ul className="divide-y divide-line">
              {previous.map((b) => (
                <li key={b.id}>
                  <button onClick={() => setCurrent(b.id)} className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs hover:bg-surface-2">
                    <span className="font-medium">{b.name}</span><Badge tone={b.status === "completed" ? "ok" : "warn"}>{b.status}</Badge>
                    <span className="flex-1 truncate text-2xs text-muted">{b.verdict?.summary ?? `${b.progress.done}/${b.progress.total} runs`}</span>
                    <span className="text-2xs text-subtle">{shortDate(b.created_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
