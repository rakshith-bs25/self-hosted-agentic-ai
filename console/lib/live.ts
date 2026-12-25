"use client";

import { useEffect, useState } from "react";

export interface LiveStatus {
  checkedAt: string;
  apiUrl: string;
  api: { reachable: boolean; latencyMs: number };
  targets: { name: string; url: string; reachable: boolean }[];
}

let cache: LiveStatus | null = null;
let inflight: Promise<LiveStatus | null> | null = null;
const listeners = new Set<(s: LiveStatus | null) => void>();

async function load(): Promise<LiveStatus | null> {
  inflight ??= fetch("/api/status", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<LiveStatus>) : null))
    .catch(() => null)
    .then((s) => { cache = s; inflight = null; listeners.forEach((l) => l(s)); return s; });
  return inflight;
}

/** Live health of the backend API and its targets (polled every 15 s). */
export function useLiveStatus() {
  // Start from the server-rendered state (null) so hydration always matches;
  // cached results arrive through the listener right after mount.
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const l = (s: LiveStatus | null) => { setStatus(s); setLoading(false); };
    listeners.add(l);
    if (cache) queueMicrotask(() => l(cache));
    load();
    const t = setInterval(load, 15000);
    return () => { listeners.delete(l); clearInterval(t); };
  }, []);
  return { status, loading, refresh: () => { setLoading(true); return load(); } };
}
