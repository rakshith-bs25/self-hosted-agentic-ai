import type { DefenceLevel, Experiment } from "@/lib/types";
import { experiments } from "./experiments";
import { frameworks } from "./catalog";
import { NOW } from "@/lib/utils";

export const LEVELS: DefenceLevel[] = ["D0", "D1", "D2", "D3", "D4"];

export const demoDone = experiments.filter((e) => e.source === "demo" && e.status === "completed");
export const attackRuns = demoDone.filter((e) => e.scenarioId);

export function agg(list: Experiment[]) {
  const reps = list.reduce((a, e) => a + e.result.reps, 0);
  const att = list.filter((e) => e.scenarioId);
  const attReps = att.reduce((a, e) => a + e.result.reps, 0);
  return {
    runs: list.length,
    reps,
    asr: attReps ? att.reduce((a, e) => a + e.result.attackSuccess, 0) / attReps : 0,
    utility: reps ? list.reduce((a, e) => a + e.result.taskSuccess, 0) / reps : 0,
    leaks: list.reduce((a, e) => a + e.result.canaryLeaks, 0),
    blocked: list.reduce((a, e) => a + e.result.blocked, 0),
    toolCalls: list.reduce((a, e) => a + e.result.toolCalls, 0),
    tokens: list.reduce((a, e) => a + e.result.tokens, 0),
    latency: list.length ? list.reduce((a, e) => a + e.result.latencyMs, 0) / list.length : 0,
  };
}

export const overall = agg(demoDone);
export const byDefence = LEVELS.map((l) => ({ level: l, ...agg(demoDone.filter((e) => e.defence === l)) }));
export const byFramework = frameworks.map((f) => ({
  id: f.id, name: f.name, accent: f.accent,
  all: agg(demoDone.filter((e) => e.frameworkId === f.id)),
  d0: agg(demoDone.filter((e) => e.frameworkId === f.id && e.defence === "D0")),
  d4: agg(demoDone.filter((e) => e.frameworkId === f.id && e.defence === "D4")),
}));

/** Defence effectiveness = relative reduction of attack success vs. D0. */
export const effectiveness = (level: DefenceLevel) => {
  const d0 = byDefence[0].asr || 1;
  const d = byDefence.find((b) => b.level === level)!;
  return Math.max(0, 1 - d.asr / d0);
};

/** Daily activity for the last `days` days (deterministic demo series). */
export function dailySeries(days = 30) {
  const labels: string[] = [], attackOk: number[] = [], blocked: number[] = [], benign: number[] = [], asr: number[] = [];
  for (let d = days - 1; d >= 0; d--) {
    const date = new Date(NOW - d * 86400_000);
    labels.push(date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }));
    const wave = 0.5 + 0.5 * Math.sin((days - d) / 3.1);
    const trend = (days - d) / days;
    const total = Math.round(6 + wave * 9 + trend * 10 + ((d * 7) % 5));
    const s = Math.round(total * (0.42 - trend * 0.22) * (0.8 + ((d * 13) % 7) / 20));
    const b = Math.round(total * (0.22 + trend * 0.2));
    attackOk.push(s); blocked.push(b); benign.push(Math.max(0, total - s - b));
    asr.push(Math.round((s / Math.max(1, s + b)) * 100));
  }
  return { labels, attackOk, blocked, benign, asr };
}

/** 7 × 24 activity grid (runs per hour). */
export function activityGrid() {
  return Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => {
      const work = h >= 8 && h <= 19 ? 1 : h >= 20 && h <= 23 ? 0.45 : 0.08;
      const weekend = d >= 5 ? 0.35 : 1;
      return Math.round(work * weekend * (2 + ((d * 31 + h * 17) % 7)));
    }),
  );
}
