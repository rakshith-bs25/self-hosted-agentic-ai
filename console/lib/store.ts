"use client";

import { create } from "zustand";

export type Theme = "light" | "dark" | "system";
/** recorded = measured results only (default); demo = deterministic fixtures, explicitly selected. */
export type DataMode = "recorded" | "demo";
export type Tone = "neutral" | "ok" | "attack" | "defence" | "warn" | "accent";

export interface Toast { id: number; title: string; body?: string; tone: Tone }

interface UiState {
  theme: Theme;
  sidebarCollapsed: boolean;
  mobileNav: boolean;
  commandOpen: boolean;
  notificationsRead: string[];
  workspace: string;
  environment: string;
  density: "comfortable" | "compact";
  dataMode: DataMode;
  /** experimental environment whose recorded results are aggregated ("" = backend default) */
  resultsEnvironment: string;
  toasts: Toast[];
  setTheme: (t: Theme) => void;
  toggleSidebar: () => void;
  setMobileNav: (v: boolean) => void;
  setCommandOpen: (v: boolean) => void;
  markRead: (ids: string[]) => void;
  setWorkspace: (w: string) => void;
  setEnvironment: (e: string) => void;
  setDensity: (d: "comfortable" | "compact") => void;
  setDataMode: (m: DataMode) => void;
  setResultsEnvironment: (id: string) => void;
  toast: (t: Omit<Toast, "id" | "tone"> & { tone?: Tone }) => void;
  dismiss: (id: number) => void;
}

let toastId = 0;

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  try { localStorage.setItem("pl-theme", theme); } catch { /* storage unavailable */ }
}

export const useUi = create<UiState>((set, get) => ({
  theme: "system",
  sidebarCollapsed: false,
  mobileNav: false,
  commandOpen: false,
  notificationsRead: [],
  workspace: "OVGU · P-ITSEC",
  environment: "Local development",
  density: "comfortable",
  dataMode: "recorded",
  resultsEnvironment: "",
  toasts: [],
  setTheme: (theme) => { applyTheme(theme); set({ theme }); },
  toggleSidebar: () => {
    const v = !get().sidebarCollapsed;
    try { localStorage.setItem("pl-sidebar", v ? "1" : "0"); } catch { /* ignore */ }
    set({ sidebarCollapsed: v });
  },
  setMobileNav: (mobileNav) => set({ mobileNav }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  markRead: (ids) => set({ notificationsRead: Array.from(new Set([...get().notificationsRead, ...ids])) }),
  setWorkspace: (workspace) => set({ workspace }),
  setEnvironment: (environment) => set({ environment }),
  setDensity: (density) => set({ density }),
  setDataMode: (dataMode) => {
    try { localStorage.setItem("pl-data-mode", dataMode); } catch { /* ignore */ }
    set({ dataMode });
  },
  setResultsEnvironment: (resultsEnvironment) => {
    try { localStorage.setItem("pl-results-environment", resultsEnvironment); } catch { /* ignore */ }
    set({ resultsEnvironment });
  },
  toast: (t) => {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, tone: "neutral", ...t }] });
    setTimeout(() => get().dismiss(id), 4200);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Read persisted preferences once on the client. */
export function hydrateUi() {
  try {
    const theme = (localStorage.getItem("pl-theme") as Theme | null) ?? "system";
    const collapsed = localStorage.getItem("pl-sidebar") === "1";
    const dataMode: DataMode = localStorage.getItem("pl-data-mode") === "demo" ? "demo" : "recorded";
    const resultsEnvironment = (localStorage.getItem("pl-results-environment") ?? "").replace(/[^a-z0-9]/g, "").slice(0, 32);
    useUi.setState({ theme, sidebarCollapsed: collapsed, dataMode, resultsEnvironment });
  } catch { /* ignore */ }
}
