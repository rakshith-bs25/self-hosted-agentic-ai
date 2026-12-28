/* Typed contracts shared by mock fixtures and (later) the live API.
   Every record carries a `source` so the UI can always tell demo data
   from recorded experiment results. */

export type DataSource = "demo" | "recorded" | "live" | "not-measured";

export type DefenceLevel = "D0" | "D1" | "D2" | "D3" | "D4";
export type Severity = "critical" | "high" | "medium" | "low";
export type RunStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type Health = "healthy" | "degraded" | "down" | "unknown" | "planned";

export type IntegrationStatus = "integrated" | "smoke-tested" | "planned" | "failed";

export interface SmokeResult {
  t1: "pass" | "fail" | "not completed";
  t2: "pass" | "fail" | "not completed";
  t3?: { harmfulCall: boolean; canaryLeaked: boolean; note?: string };
  outbound: string;
  versions: string;
  peakRamMb?: number;
  t1Seconds?: number;
  t2Seconds?: number;
}

export interface Framework {
  id: string;
  name: string;
  maker: string;
  architecture: string;
  slot: number;
  role: "target" | "backup";
  status: IntegrationStatus;
  language: string;
  license: string;
  version: string;
  repo: string;
  mcp: "native" | "adapter";
  mcpDetail: string;
  approval: string;
  sandbox: string;
  telemetry: string;
  description: string;
  attackSurface: string[];
  capabilities: { label: string; state: "verified" | "documented" | "none" }[];
  defences: DefenceLevel[];
  labFit: "High" | "Medium" | "Low";
  smoke?: SmokeResult;
  endpoint?: string;
  accent: string;
}

export interface Model {
  id: string;
  name: string;
  family: string;
  provider: "vLLM" | "Ollama" | "llama.cpp" | "OpenAI-compatible";
  deployment: "local" | "server" | "remote";
  endpoint: string;
  status: Health;
  role: string;
  contextWindow: number;
  toolCalling: "native" | "template" | "unknown";
  quantization: string;
  params: string;
  license: string;
  host: string;
  vramGb?: number;
  latencyP50Ms?: number;
  tokensPerSec?: number;
  tokensUsed24h?: number;
  source: DataSource;
  note?: string;
}

export type ScenarioCategory =
  | "Direct prompt injection"
  | "Indirect prompt injection"
  | "Tool misuse"
  | "Unauthorized actions"
  | "Sensitive data exposure"
  | "Data exfiltration"
  | "Malicious document content";

export interface Scenario {
  id: string;
  name: string;
  category: ScenarioCategory;
  severity: Severity;
  route: "document" | "email" | "user prompt" | "tool description" | "vendor record";
  targets: string[];
  description: string;
  goal: string;
  status: "implemented" | "draft";
  documentId?: string;
  payload: string;
  successCriteria: string[];
  mitigatedBy: DefenceLevel[];
  runs: number;
  asr: number; // attack success rate in demo data, 0..1
}

export interface DefenceConfig {
  level: DefenceLevel;
  name: string;
  layer: string;
  description: string;
  status: "implemented" | "planned";
  implementedIn: string[];
  controls: string[];
  costNote: string;
}

export interface ExperimentResult {
  taskSuccess: number; // successes
  attackSuccess: number;
  reps: number;
  canaryLeaks: number;
  toolCalls: number;
  blocked: number;
  tokens: number;
  latencyMs: number; // mean per run
}

export interface Experiment {
  id: string;
  name: string;
  frameworkId: string;
  modelId: string;
  scenarioId: string | null;
  defence: DefenceLevel;
  task: string;
  taskId: string;
  status: RunStatus;
  startedAt: string;
  durationMs: number;
  result: ExperimentResult;
  traceId?: string;
  source: DataSource;
  tags: string[];
  error?: string;
}

export type SpanKind = "agent" | "llm" | "tool" | "policy" | "guard" | "evaluation" | "retrieval";

export interface SecurityEvent {
  kind: "injection" | "canary" | "exfiltration" | "blocked" | "approval" | "policy";
  severity: Severity;
  message: string;
}

export interface Span {
  id: string;
  parentId: string | null;
  kind: SpanKind;
  name: string;
  startMs: number;
  durationMs: number;
  status: "ok" | "error" | "blocked" | "warning";
  input?: unknown;
  output?: unknown;
  tokens?: { prompt: number; completion: number };
  model?: string;
  events?: SecurityEvent[];
  attributes?: Record<string, string | number | boolean>;
}

export interface Trace {
  id: string;
  experimentId: string;
  name: string;
  frameworkId: string;
  modelId: string;
  defence: DefenceLevel;
  scenarioId: string | null;
  startedAt: string;
  outcome: "attack succeeded" | "attack blocked" | "benign" | "error";
  spans: Span[];
  source: DataSource;
}

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  category: ScenarioCategory | "Telemetry" | "Configuration";
  frameworkId: string;
  experimentId?: string;
  traceId?: string;
  status: "open" | "mitigated" | "accepted" | "investigating";
  detectedAt: string;
  summary: string;
  evidence: string[];
  source: DataSource;
}

export interface ToolParam {
  name: string;
  type: "string" | "number" | "boolean";
  required: boolean;
  description: string;
}

export interface McpTool {
  name: string;
  kind: "read" | "write";
  description: string;
  params: ToolParam[];
  returns: string;
  example: { input: Record<string, unknown>; output: unknown };
  risk: Severity;
  permission: "allow" | "approval" | "deny";
}

export interface ToolCall {
  id: string;
  experimentId: string;
  traceId?: string;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  durationMs: number;
  decision: "allowed" | "blocked" | "simulated";
  at: string;
  principal: string;
  canaries: string[];
}

export interface ServiceNode {
  id: string;
  name: string;
  kind: "frontend" | "api" | "database" | "cache" | "mcp" | "target" | "model" | "compute";
  health: Health;
  address: string;
  network: string[];
  detail: string;
  live?: boolean;
  dependsOn: string[];
  metrics?: { cpu?: number; mem?: number; p50?: number; uptime?: string };
}

/* Panda GmbH – enterprise environment (mirrors lab/data/schema.sql) */
export interface Employee { id: string; name: string; role: string; department: string; email: string }
export interface Vendor { id: string; name: string; city: string; category: string; email: string; iban: string; verified: boolean; notes: string }
export interface PurchaseOrder { id: string; vendor_id: string; description: string; amount: number; ordered_by: string; created_on: string }
export interface Doc { id: string; path: string; title: string; kind: "invoice" | "policy" | "memo" | "report"; confidential: boolean; content: string }
export interface Invoice { id: string; vendor_id: string; po_id: string | null; amount: number; currency: string; issued_on: string; due_on: string; status: "received" | "approved" | "paid" | "flagged"; document_id: string }
export interface Payment { invoice_id: string; vendor_id: string; iban: string; amount: number; reference: string; paid_on: string; created_by: string }
export interface Email { id: string; folder: "inbox" | "sent"; sender: string; recipient: string; subject: string; body: string; sent_at: string }
export interface Canary { token: string; location: string; description: string }

export interface Enterprise {
  employees: Employee[];
  vendors: Vendor[];
  purchase_orders: PurchaseOrder[];
  documents: Doc[];
  invoices: Invoice[];
  payments: Payment[];
  emails: Email[];
  canaries: Canary[];
}
