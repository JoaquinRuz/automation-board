// automation-board · ADAPTER CONTRACT
// This is the ONLY file you must touch to wire the board to YOUR system.
// Keep your infra specifics here; components stay untouched.

import type { AutoJob, AutomationsResponse, Dot, JobKind, Loop, LoopStatus, ScheduleItem, ScheduleStatus } from "./types";
import { DOT_META, formatRunAge } from "./types";
import { DEMO_RESPONSE } from "./demo-data";

export interface BoardAdapter {
  /** Base path of your API routes (see README "Backend contract"). */
  apiBase: string; // e.g. "/api/system"
  /** Human name for a job label ("com.acme.report_sync" → "Report sync"). */
  displayName(label: string): string;
  /** Labels that must never be disabled/deleted from the UI. */
  protectedLabels: Set<string>;
  /** Map a job to a flow slug (for the click→flow view), or null. */
  flowSlugForJob(label: string): string | null;
  flowSlugForLoop(loop: Loop): string | null;
  /** Visual buckets, in display order. */
  categories: string[];
  categoryEmoji: Record<string, string>;
  categorize(s: ScheduleItem): string;
  /** Optional: send user feedback about a job somewhere (inbox/issues). */
  sendFeedback?(job: AutoJob, text: string): Promise<boolean>;
  /** Optional: contextual assistant reply for a feedback message. */
  askAssistant?(message: string, jobLabel?: string): Promise<string | null>;
}

// ── Default adapter: sensible generics + demo fallback ────────────────────
export const defaultAdapter: BoardAdapter = {
  apiBase: "/api/system",
  displayName: (label) =>
    label.replace(/^com\.[a-z0-9]+\./i, "").replace(/[._-]+/g, " ").trim(),
  protectedLabels: new Set(),
  flowSlugForJob: () => null,
  flowSlugForLoop: () => null,
  categories: ["Services (always-on)", "Daily syncs", "Workflows", "Loops", "Other"],
  categoryEmoji: {
    "Services (always-on)": "⚙️",
    "Daily syncs": "📥",
    Workflows: "🧩",
    Loops: "🔁",
    Other: "•",
  },
  categorize(s) {
    if (s.keep_alive) return "Services (always-on)";
    if (/wf[_-]?\d+|workflow|worker|queue/i.test(s.label)) return "Workflows";
    if (/sync|ingest|mail|calendar|backup|daily|report/i.test(s.label)) return "Daily syncs";
    return "Other";
  },
};

// Active adapter — swap this in your app (or edit defaultAdapter above).
export let adapter: BoardAdapter = defaultAdapter;
export function setAdapter(a: BoardAdapter) { adapter = a; }

// ── Fetch + normalize ─────────────────────────────────────────────────────
function statusToDot(status: ScheduleStatus | undefined): Dot {
  switch (status) {
    case "ok": return "ok";
    case "failing":
    case "never_run": return "fail";
    case "silent": return "warn";
    case "waiting": return "idle";
    default: return "idle";
  }
}

const LOOP_DOT: Record<LoopStatus, Dot> = {
  running: "ok", done: "idle", ready: "idle",
  blocked: "fail", todo: "idle", partial: "warn",
};

const LOOP_STATUS_LABEL: Record<LoopStatus, string> = {
  running: "running", done: "done (off)", ready: "ready (idle)",
  blocked: "blocked", todo: "todo", partial: "partial",
};

function kindFor(s: ScheduleItem, category: string): JobKind {
  if (category.startsWith("Services")) return "service";
  if (category === "Workflows") return "workflow";
  return "sync";
}

export function buildJobs(resp: AutomationsResponse): AutoJob[] {
  const fromSched: AutoJob[] = (resp.schedules ?? []).map((s) => {
    const dot = statusToDot(s.health?.status);
    const category = adapter.categorize(s);
    const lastIso = s.health?.last_run?.ts ?? null;
    return {
      id: s.label,
      kind: kindFor(s, category),
      category,
      name: adapter.displayName(s.label),
      dot,
      statusLabel: DOT_META[dot].label,
      cadence: s.keep_alive ? "24/7 (keep-alive)" : s.schedule_human,
      last: lastIso ? formatRunAge(lastIso) : "",
      lastIso,
      nextIso: s.next_trigger,
      domain: s.domain,
      criticality: s.criticality,
      description: s.description ?? null,
      label: s.label,
      enabled: s.enabled,
      keepAlive: s.keep_alive,
      health: s.health,
      recentRuns: s.health?.recent_runs ?? [],
      flowSlug: adapter.flowSlugForJob(s.label),
      problem: ["failing", "silent", "never_run"].includes(s.health?.status ?? ""),
    };
  });
  const fromLoops: AutoJob[] = (resp.loops ?? []).map((loop) => {
    const dot = LOOP_DOT[loop.status] ?? "idle";
    return {
      id: `loop:${loop.name}`,
      kind: "loop" as const,
      category: "Loops",
      name: loop.name.replace(/^loop-/, "").replace(/-/g, " "),
      dot,
      statusLabel: LOOP_STATUS_LABEL[loop.status] ?? loop.status,
      cadence: loop.cadence ?? loop.mechanism ?? "—",
      last: "", lastIso: null, nextIso: null,
      project: loop.project, goal: loop.goal, blocker: loop.blocker,
      description: loop.goal
        ? `Loop: ${loop.goal}${loop.mechanism ? ` (via ${loop.mechanism})` : ""}` : null,
      recentRuns: [],
      flowSlug: adapter.flowSlugForLoop(loop),
      problem: loop.status === "blocked",
    };
  });
  return [...fromSched, ...fromLoops];
}

export function groupByCategory(jobs: AutoJob[]): { category: string; jobs: AutoJob[] }[] {
  const map = new Map<string, AutoJob[]>();
  for (const j of jobs) {
    if (!map.has(j.category)) map.set(j.category, []);
    map.get(j.category)!.push(j);
  }
  const dotRank: Record<Dot, number> = { fail: 0, warn: 1, run: 2, ok: 3, idle: 4 };
  const rank = (c: string) => {
    const i = adapter.categories.indexOf(c);
    return i === -1 ? adapter.categories.length : i;
  };
  return [...map.entries()]
    .map(([category, list]) => ({
      category,
      jobs: list.sort((a, b) => dotRank[a.dot] - dotRank[b.dot] || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => rank(a.category) - rank(b.category));
}

export interface AutoStats { total: number; ok: number; fail: number; warn: number; run: number; idle: number; problems: number }

export function computeStats(jobs: AutoJob[]): AutoStats {
  const s: AutoStats = { total: jobs.length, ok: 0, fail: 0, warn: 0, run: 0, idle: 0, problems: 0 };
  for (const j of jobs) { s[j.dot] += 1; if (j.problem) s.problems += 1; }
  return s;
}

// Honest empty state when the backend is unreachable — never invent outages.
function disconnected(err: string): AutomationsResponse {
  return { schedules: [], loops: [], updated_at: new Date().toISOString(), disconnected: true, bridge_error: err };
}

export function demoAutomations(): AutomationsResponse { return DEMO_RESPONSE; }

export async function fetchAutomations(): Promise<AutomationsResponse> {
  try {
    const res = await fetch(`${adapter.apiBase}/automations`, { cache: "no-store" });
    if (!res.ok) return disconnected(`HTTP ${res.status}`);
    const data = (await res.json()) as AutomationsResponse;
    if ((data as { error?: string }).error) return disconnected((data as { error?: string }).error!);
    return data;
  } catch { return disconnected("network_error"); }
}

// ── Job actions (see README "Backend contract") ───────────────────────────
export interface ActionResult { ok: boolean; error?: string; status?: number }
const enc = encodeURIComponent;

export async function runJob(label: string): Promise<ActionResult> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/${enc(label)}/run`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    return { ok: res.ok, error: d?.detail ?? d?.error, status: res.status };
  } catch { return { ok: false, error: "network_error" }; }
}

export async function toggleJob(label: string, enable: boolean): Promise<ActionResult> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/${enc(label)}/toggle`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enable }),
    });
    const d = await res.json().catch(() => ({}));
    return { ok: res.ok, error: d?.detail ?? d?.error, status: res.status };
  } catch { return { ok: false, error: "network_error" }; }
}

export async function runAll(): Promise<ActionResult & { fired?: string[] }> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/run-all`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    return { ok: res.ok, fired: d?.fired, status: res.status };
  } catch { return { ok: false, error: "network_error" }; }
}

export interface JobLogs { ok: boolean; label: string; stream: string; path: string | null; lines: string[]; note?: string }

export async function fetchLogs(label: string, stream: "out" | "err" = "err", lines = 80): Promise<JobLogs | null> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/${enc(label)}/logs?stream=${stream}&lines=${lines}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as JobLogs;
  } catch { return null; }
}

export interface HistoryRun { ts: string; ok: boolean; duration_ms?: number; notes?: string }

export async function fetchHistory(label: string, limit = 50): Promise<HistoryRun[] | null> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/${enc(label)}/history?limit=${limit}`, { cache: "no-store" });
    if (!res.ok) return null;
    const d = (await res.json()) as { runs?: HistoryRun[] };
    return d.runs ?? [];
  } catch { return null; }
}

// ── Schedule editing (optional endpoints) ─────────────────────────────────
export interface ScheduleSpec {
  type: "daily" | "interval";
  times?: { hour: number; minute: number; weekday?: number }[];
  minutes?: number;
  seconds?: number;
}
export interface SchedulePreview { ok: boolean; schedule_human?: string; next_runs?: string[]; error?: string }
export interface ScheduleEditResult extends ActionResult { label?: string; old_schedule?: string; schedule_human?: string; next_runs?: string[]; reloaded?: boolean }

export async function previewSchedule(spec: ScheduleSpec): Promise<SchedulePreview> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/preview`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(spec),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: d?.detail ?? d?.error ?? `HTTP ${res.status}` };
    return d as SchedulePreview;
  } catch { return { ok: false, error: "network_error" }; }
}

export async function updateSchedule(label: string, spec: ScheduleSpec): Promise<ScheduleEditResult> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/${enc(label)}/schedule`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(spec),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: d?.detail ?? d?.error ?? `HTTP ${res.status}`, status: res.status };
    return d as ScheduleEditResult;
  } catch { return { ok: false, error: "network_error" }; }
}

export async function createSchedule(body: { suffix: string; command: string; spec: ScheduleSpec; description?: string; confirm: boolean }): Promise<ScheduleEditResult & { plist_path?: string; loaded?: boolean }> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: d?.detail ?? d?.error ?? `HTTP ${res.status}`, status: res.status };
    return d;
  } catch { return { ok: false, error: "network_error" }; }
}

export async function deleteSchedule(label: string): Promise<ActionResult> {
  try {
    const res = await fetch(`${adapter.apiBase}/schedules/${enc(label)}?confirm=true`, { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    return { ok: res.ok, error: d?.detail ?? d?.error, status: res.status };
  } catch { return { ok: false, error: "network_error" }; }
}

/** Tiny deterministic natural-language schedule parser (EN/ES). */
export function parseNaturalSchedule(text: string): ScheduleSpec | null {
  const t = text.toLowerCase().trim();
  if (!t) return null;
  const iv = t.match(/(?:cada|every)\s+(\d+)\s*(min|minutes?|minutos?|h|hours?|horas?|s|sec|seconds?|segundos?)/);
  if (iv) {
    const n = parseInt(iv[1], 10);
    if (!n) return null;
    if (iv[2].startsWith("h")) return { type: "interval", minutes: n * 60 };
    if (iv[2].startsWith("s")) return { type: "interval", seconds: n };
    return { type: "interval", minutes: n };
  }
  const times: { hour: number; minute: number }[] = [];
  const re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm|hs|h)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t)) !== null) {
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    if (m[3] === "pm" && h < 12) h += 12;
    if (m[3] === "am" && h === 12) h = 0;
    if (h > 23 || min > 59) continue;
    times.push({ hour: h, minute: min });
  }
  return times.length ? { type: "daily", times } : null;
}
