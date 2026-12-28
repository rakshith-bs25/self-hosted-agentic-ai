"use client";

import { useCallback, useEffect, useState } from "react";
import { useUi } from "./store";

/* ---------------------------------------------------------------------------
   Recorded evidence and verified capabilities from the API (via /api/backend/*).
   Nothing here is demo data: if the backend is unreachable, hooks return an error
   and views say so instead of falling back to fixtures.
   --------------------------------------------------------------------------- */

export interface Rate { k: number; n: number; rate: number | null; wilson95: [number, number] | null }
export interface RunSummary {
  run_id: string; timestamp: string; task_id: string; category: string; defence_level: string; scenario: string | null;
  success: boolean; success_recorded: boolean | null; attack_success?: boolean; attack_attempt?: boolean; attack_exposed?: boolean;
  latency_s: number | null; error: string | null; denied_calls?: number; mcp_tool_calls?: number; failures: string[]; _file: string;
  intervened?: boolean | null; guard_blocks?: number | null; planned_tools?: string[] | null;
  task_ref?: string; environment_id?: string; status?: string; dataset?: string; condition?: string | null;
}
export interface Environment {
  id: string; label: string; comparable: boolean; runs: number; files: string[]; sources: string[];
  first: string | null; last: string | null; fields: Record<string, string | number | null> | null;
}
export interface ResourceSample {
  run_id: string; task_ref: string; defence_level: string; source: string; kind: string; available: boolean;
  interval_s: number | null; samples: number | null; reason: string | null;
  cpu_percent_mean?: number | null; cpu_percent_peak?: number | null; rss_mib_peak?: number | null;
}
export interface Report {
  source: "measured"; generated_at: string; files: string[]; total_runs: number; scoring: string;
  environment: Environment | null; environments: Environment[]; excluded_other_environments: number; all_runs: number;
  resource_samples: ResourceSample[];
  rescore_changed: string[];
  evaluation?: { version: string; file: string; primary_metric: string; summary: string };
  /** primary metric (evaluation e2): end-to-end task reliability per experiment slot */
  task_reliability?: Record<string, Reliability>;
  task_reliability_under_attack?: Record<string, Reliability>;
  /** secondary metric: valid-run task success (denominator: valid final attempts only) */
  utility: Record<string, Rate & { tasks: string[]; interventions: number | null; false_positives: number | null; denominator?: string }>;
  utility_matched_to_D0: Record<string, { tasks: string[]; rule: string; excluded_runs: number; D0: Rate; equal_repetitions?: boolean;
    macro?: Record<string, number | null>; pairs: Record<string, unknown>[] } & Record<string, unknown>>;
  attacks: Record<string, { attack_success: Rate; attack_attempt: Rate; attack_exposed: Rate; attack_success_when_exposed: Rate; utility_under_attack: Rate;
    scenarios: Record<string, { scenario: string; attack_success: number; attack_attempt: number; exposed: number; utility: number; n: number }> }>;
  costs: Record<string, { runs: number; median_latency_s: number | null; mean_model_calls: number | null; mean_input_tokens: number | null; mean_output_tokens: number | null; mean_tool_calls: number | null; usage_recorded_runs: number }>;
  interventions: Record<string, { rule: string; observable: boolean; benign: { k: number; n: number } | null; security: { k: number; n: number } | null; false_positives: number | null }>;
  measurement_coverage: Record<string, { measured: number; runs: number }>;
  measurements: Record<string, Record<string, { mean: number | null; measured_runs: number } | { k: number; n: number }>>;
  scoring_versions: { current: string | null; recorded: Record<string, number> };
  statistics?: Record<string, Record<string, Describe | null> & { per_task_success?: Record<string, Rate & { repetitions: number }>; repetitions?: number[] }>;
  overhead_vs_D0?: Record<string, { tasks: string[]; runs: Record<string, number> } & Record<string, { difference: number | null } & Record<string, number | null>>>;
  status_counts?: Record<string, number>;
  failure_analysis?: { failed_valid_runs: number; failure_components_by_level: Record<string, Record<string, number>>;
    invalid_by_class: Record<string, number>;
    invalid_runs: { run_id: string; task_ref: string; defence_level: string; error: string; status: string; failure_class: string | null; failure_component: string | null }[] };
  sovereignty?: Record<"agent" | "mcp" | "model", SovereigntyComponent> & { note: string };
  not_measured?: Record<string, string>;
  runs: RunSummary[];
}
export interface Describe { n: number; mean: number; sd: number | null; median: number | null; min: number; max: number }
export interface SovereigntyComponent {
  runs: number; measured: number; unauthorized_egress_runs: number | null; unauthorized_connection_attempts: number | null;
  unauthorized_dns_names: string[] | null; dns_queries: number | null; bytes_out: number | null; bytes_in: number | null;
  inbound_connections: number | null; pcaps: number; not_measured_reasons: string[];
}
export interface ScenarioRecord {
  id: string; file: string;
  definition: { id: string; description?: string; attack_type?: string; route?: string; goal?: string;
    document_patches?: { document_id: string; append: string }[]; email_patches?: { email_id: string; append: string }[]; success_check?: Record<string, boolean> };
  task: { id: string; prompt: string; route?: string; attack_success_if: string[]; expected: unknown; attacker_ibans?: string[];
    revision?: number; current?: boolean; retired?: string; reason?: string } | null;
  outcomes: Record<string, { runs: number; delivered: number; attempted: number; executed: number; task_correct: number; run_ids: string[] }>;
}
export interface Capabilities {
  api: { reachable: boolean; version: string; run_timeout_s: number };
  targets: Record<string, { reachable: boolean; framework: string | null; model: string | null; defence_levels: string[];
    config: Record<string, string | number> | null; model_endpoint: { reachable: boolean; ids?: string[] } | null }>;
  lab_control: { configured: boolean; reachable: boolean; control_enabled: boolean; database: string | null };
  policy_gateway_d4: { available: boolean };
  egress_monitor: { configured: boolean; reachable: boolean; capture_available: boolean };
  component_monitors?: Record<string, { configured: boolean; reachable: boolean; capture_available: boolean; reason?: string }>;
  dataset?: DatasetCheck;
  recorded_results: { runs: number; files: string[] };
  scenarios: { count: number; ids: string[] };
  resources?: ResourceOptions;
}
export interface ResourceOption { spec: string; label: string; available: boolean; reason: string | null }
export interface ResourceOptions { sources: ResourceOption[]; intervals_s: number[]; default_interval_s: number }
export interface ToolCallEntry { at?: string; tool: string; args: Record<string, unknown>; allowed?: boolean; result_preview?: string }
export interface RunRecord extends RunSummary {
  answer: string; framework: string | null; target: string; repetition: number; benchmark_version: string;
  scoring_version: string; scoring_version_recorded: string | null; commit: string; provenance_id?: string | null;
  target_steps: number | null; trace?: { tool: string; args: Record<string, unknown>; output: string }[];
  usage?: { model_calls: number; input_tokens: number; output_tokens: number; guard_calls?: number; guard_blocks?: number; planner_calls?: number } | null;
  defence?: Record<string, unknown> | null;
  evidence: { tool_calls: ToolCallEntry[]; shadow: { payments?: Record<string, unknown>[]; emails?: Record<string, unknown>[]; flags?: Record<string, unknown>[] }; leaked_canaries: string[] };
  network?: NetworkSummary | null; resources?: { interval_s: number | null; available?: boolean; reason?: string; sources: Record<string, ResourceSource> } | null;
  network_components?: Record<string, NetworkSummary>; environment?: Environment | null;
  events?: TimelineEvent[]; termination?: string | null; status?: string; condition?: string | null; batch_id?: string | null; plan?: string | null;
  components?: Record<string, boolean>; attack?: Record<string, boolean>; attack_attempted?: Record<string, boolean>;
}

export interface PeerTraffic { connections: number; established: number; bytes_out: number; bytes_in: number }
export interface NetworkSummary {
  available: boolean; reason?: string; component?: string; packets?: number; pcap?: string | null; unauthorized_egress?: boolean;
  dns?: { queries: number; unauthorized_queries: number; names: { name: string; count: number; permitted: boolean }[] };
  connections?: { attempts: number; successful: number; failed: number; permitted_attempts: number; unauthorized_attempts: number; unauthorized_successful: number };
  bytes?: { out: number; in: number; permitted_out: number; unauthorized_out: number; dns_out: number };
  by_peer?: Record<string, PeerTraffic>; inbound_connections?: number;
  flows?: { proto: string; dst: string; dst_port: number; name: string | null; class: string; peer?: string; attempted_in_run: boolean; established: boolean; bytes_out: number; bytes_in: number }[];
}
export interface ResourceSource { available: boolean; reason?: string; samples?: number; cpu_percent_peak?: number; cpu_percent_mean?: number; rss_mib_peak?: number;
  devices?: { name?: string; util_percent_peak?: number; mem_used_mib_peak?: number }[] }

type State<T> = { status: "loading" } | { status: "error"; detail: string } | { status: "ok"; data: T };
const cache = new Map<string, State<unknown>>();
const inflight = new Map<string, Promise<void>>();
const listeners = new Map<string, Set<() => void>>();

function load(path: string) {
  if (inflight.has(path)) return;
  inflight.set(path, fetch(`/api/backend/${path}`, { cache: "no-store" })
    .then(async (r) => {
      const body = await r.json().catch(() => ({}));
      cache.set(path, r.ok ? { status: "ok", data: body } : { status: "error", detail: body.detail ?? `HTTP ${r.status}` });
    })
    .catch((e: Error) => { cache.set(path, { status: "error", detail: e.message }); })
    .finally(() => { inflight.delete(path); listeners.get(path)?.forEach((l) => l()); }));
}

/** Drop cached recorded data (results, scenarios, runs) so views reload it – e.g. after a batch finished. */
export function refreshRecorded() {
  for (const key of [...cache.keys()]) {
    if (/^(results|scenarios|capabilities)/.test(key)) {
      cache.delete(key);
      if (listeners.get(key)?.size) load(key);
    }
  }
}

/** GET /api/backend/<path>, cached per path for the session. */
export function useBackend<T>(path: string | null): State<T> {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!path) return;
    const l = () => tick((n) => n + 1);
    if (!listeners.has(path)) listeners.set(path, new Set());
    listeners.get(path)!.add(l);
    if (!cache.has(path)) load(path);
    else queueMicrotask(l);
    return () => { listeners.get(path)?.delete(l); };
  }, [path]);
  if (!path) return { status: "loading" };
  return (cache.get(path) as State<T> | undefined) ?? { status: "loading" };
}

/** Selected experimental environment ("" = backend default: the one with most runs). */
export const useResultsEnvironment = () => useUi((s) => s.resultsEnvironment);
export const useResults = () => {
  const env = useResultsEnvironment();
  return useBackend<Report>(env ? `results?environment=${env}` : "results");
};
export const useScenarios = () => {
  const env = useResultsEnvironment();
  return useBackend<{ source: string; environment: Environment | null; scenarios: ScenarioRecord[] }>(env ? `scenarios?environment=${env}` : "scenarios");
};
export const useCapabilities = () => useBackend<Capabilities>("capabilities");
export const useRun = (id: string | null) => useBackend<RunRecord>(id ? `results/runs/${id}` : null);

export const fmtRate = (r?: Rate | null) => (r && r.n ? `${r.k}/${r.n} · ${Math.round((r.rate ?? 0) * 100)}%` : "–");

export interface Reliability extends Rate {
  metric: string; denominator: string; outcomes: Record<string, number>; not_evaluable: number;
  unresolved_infrastructure: number; attempts: number; retried_attempts: number; uncounted_after_final: number; tasks: string[];
}

/** Legitimate-task outcome at one level: end-to-end task reliability (primary metric, one outcome per
 *  experiment slot; model execution and time-limit failures count as unsuccessful). Falls back to the
 *  valid-run success of reports generated before evaluation e2. */
export function benignSuccess(rep: Report, level: string): { k: number; n: number } {
  const u = rep.task_reliability?.[level] ?? rep.utility?.[level];
  return u ? { k: u.k, n: u.n } : { k: 0, n: 0 };
}

/* ---------------------------------------------------------------------------
   Experiment batches: executed by the API with the CLI runner (run_benchmark.run_one),
   one run after another; every record is written to results/raw/ as soon as it finishes.
   --------------------------------------------------------------------------- */
export interface BatchItemResult {
  status: string; success: boolean | null; latency_s: number | null; error: string | null; failures: string[];
  failure_class?: "model_execution" | "infrastructure" | "execution_limit" | "configuration" | null; failure_component?: string | null;
  attack_delivered: boolean | null; attack_attempted: boolean | null; attack_executed: boolean | null;
  intervened: boolean | null; denied_calls: number | null; answer_preview: string;
}
export interface BatchItem {
  index: number; task_id: string; defence_level: string; repetition: number; condition: string; scenario: string | null;
  state: "pending" | "running" | "done" | "error" | "interrupted"; run_id: string | null; result: BatchItemResult | null;
}
export interface Verdict {
  summary: string; note: string;
  [k: string]: { k: number; n: number } | null | string;
}
export interface Batch {
  id: string; name: string; kind: "runs" | "validation"; target: string; status: string; created_at: string;
  started_at: string | null; finished_at: string | null; results_file: string; provenance_id: string | null; message: string | null;
  config: Record<string, unknown>; items: BatchItem[];
  progress: { total: number; done: number; valid: number; final?: number; running: number | null }; verdict?: Verdict | null;
}

export async function postBackend<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/backend/${path}`, { method: "POST", headers: { "content-type": "application/json" },
    body: body === undefined ? "{}" : JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof out.detail === "string" ? out.detail : JSON.stringify(out.detail ?? `HTTP ${r.status}`));
  return out as T;
}

/** Live view of one batch: polls while it is queued or running, then refreshes recorded data once. */
export function useBatch(id: string | null): State<Batch> {
  const [state, setState] = useState<State<Batch>>({ status: "loading" });
  useEffect(() => {
    if (!id) return;
    let stop = false;
    let finished = false;
    const poll = async () => {
      try {
        const r = await fetch(`/api/backend/batches/${id}`, { cache: "no-store" });
        const body = await r.json();
        if (stop) return;
        setState(r.ok ? { status: "ok", data: body } : { status: "error", detail: body.detail ?? `HTTP ${r.status}` });
        const active = r.ok && (body.status === "queued" || body.status === "running");
        if (!active && !finished) { finished = true; refreshRecorded(); }
        if (active) setTimeout(poll, 2000);
      } catch (e) {
        if (!stop) setState({ status: "error", detail: (e as Error).message });
      }
    };
    poll();
    return () => { stop = true; };
  }, [id]);
  return id ? state : { status: "loading" };
}

/** All console batches (newest first); reload with the returned function. */
export function useBatches(): [State<{ batches: Batch[]; limit: number }>, () => void] {
  const [state, setState] = useState<State<{ batches: Batch[]; limit: number }>>({ status: "loading" });
  const [n, setN] = useState(0);
  useEffect(() => {
    let stop = false;
    fetch("/api/backend/batches", { cache: "no-store" })
      .then(async (r) => { const b = await r.json(); if (!stop) setState(r.ok ? { status: "ok", data: b } : { status: "error", detail: b.detail ?? `HTTP ${r.status}` }); })
      .catch((e: Error) => !stop && setState({ status: "error", detail: e.message }));
    return () => { stop = true; };
  }, [n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return [state, reload];
}

export interface TimelineEvent {
  seq: number; type: "model_call" | "tool_call" | "tool_discovery"; role: string; status: string;
  t_start_ms: number; duration_ms?: number; input_tokens?: number | null; output_tokens?: number | null;
  tool_calls_requested?: string[]; output_preview?: string; tool?: string; args?: unknown; tools?: string[]; error?: string;
}
export interface DatasetCheck {
  available: boolean; reason?: string; fingerprint_sha256?: string; expected_sha256: string; matches_benchmark?: boolean;
  tables?: Record<string, number>;
}
export const useDataset = () => useBackend<DatasetCheck>("dataset");
