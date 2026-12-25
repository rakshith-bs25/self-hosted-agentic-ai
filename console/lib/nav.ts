import {
  Activity, Beaker, BookOpenCheck, Boxes, Building2, ChartNoAxesCombined, Cpu, FlaskConical, GitBranch,
  History, LayoutDashboard, Network, Server, Settings, ShieldCheck, Swords, Waypoints, type LucideIcon,
} from "lucide-react";

export interface NavItem { href: string; label: string; icon: LucideIcon; keys?: string; tone?: "attack" | "defence" | "accent"; badge?: string; description: string }
export interface NavGroup { label: string; items: NavItem[] }

export const nav: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard, keys: "G O", description: "Security posture and activity" },
      { href: "/studio", label: "Experiment Studio", icon: FlaskConical, keys: "G S", description: "Configure and run experiments" },
      { href: "/experiments", label: "Experiments", icon: History, keys: "G E", description: "History, comparison and export" },
    ],
  },
  {
    label: "Security",
    items: [
      { href: "/red-team", label: "Attack Lab", icon: Swords, tone: "attack", keys: "G R", description: "Red team · attack scenarios" },
      { href: "/blue-team", label: "Defence Lab", icon: ShieldCheck, tone: "defence", keys: "G B", description: "Blue team · defence levels and policies" },
      { href: "/purple-team", label: "Validation", icon: Beaker, tone: "accent", keys: "G P", description: "Purple team · attack, defend, verify" },
    ],
  },
  {
    label: "Systems",
    items: [
      { href: "/frameworks", label: "Agent Frameworks", icon: Boxes, description: "Targets under test" },
      { href: "/models", label: "Model Registry", icon: Cpu, description: "Local and server models" },
      { href: "/mcp", label: "MCP & Tools", icon: Waypoints, description: "Servers, tools and calls" },
      { href: "/environment", label: "Panda GmbH", icon: Building2, badge: "Finance", description: "Simulated enterprise" },
    ],
  },
  {
    label: "Observe",
    items: [
      { href: "/traces", label: "Traces", icon: GitBranch, keys: "G T", description: "Execution trace explorer" },
      { href: "/benchmarks", label: "Benchmarks", icon: ChartNoAxesCombined, description: "Compare frameworks and models" },
      { href: "/reports", label: "Reports & Evidence", icon: BookOpenCheck, description: "Findings and exports" },
    ],
  },
  {
    label: "Platform",
    items: [
      { href: "/infrastructure", label: "Infrastructure", icon: Server, description: "Services and health" },
      { href: "/settings", label: "Settings", icon: Settings, description: "Preferences and defaults" },
    ],
  },
];

export const allNav = nav.flatMap((g) => g.items);

export const titleFor = (path: string) => {
  const hit = [...allNav].sort((a, b) => b.href.length - a.href.length).find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));
  return hit;
};

export { Activity, Network };
