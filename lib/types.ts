// automation-board · generic types
// Health-first model for scheduled jobs (cron/launchd/systemd timers/k8s CronJobs)
// + long-running loops. Backend-agnostic: feed it via the AutomationsResponse
// contract (see adapter.ts and README "Backend contract").

export type ScheduleStatus = "ok" | "failing" | "silent" | "never_run" | "waiting";
export type Criticality = "critical" | "important" | "utility";

export interface ScheduleRun {
  ts: string;
  ok: boolean;
  duration_ms?: number;
  exit_code?: number;
  notes?: string;
}

export interface ScheduleHealth {
  label: string;
  status: ScheduleStatus;
  last_run?: ScheduleRun;
  recent_runs: ScheduleRun[];
  consecutive_failures?: number;
  silent_since?: string;
  expected_period_ms?: number | null;
}

export interface ScheduleItem {
  label: string;                 // unique id, e.g. "com.acme.report_sync"
  plist_path?: string;           // or unit file / crontab line — informative
  origin?: string;               // where the definition lives
  schedule_human: string;        // "daily 07:30", "every 15 min", "24/7"
  next_trigger: string | null;   // ISO
  enabled: boolean | null;
  keep_alive: boolean;           // true = always-on daemon (no schedule)
  run_at_load?: boolean;
  domain?: string;
  criticality?: Criticality;
  stage?: string;                // optional pipeline stage tag
  description?: string | null;   // WHAT this job does (humans first!)
  health?: ScheduleHealth;
}

export type LoopStatus = "running" | "done" | "ready" | "blocked" | "todo" | "partial";

export interface Loop {
  name: string;
  status: LoopStatus;
  project?: string;
  goal?: string;
  mechanism?: string;
  cadence?: string;
  blocker?: string;
}

export interface AutomationsResponse {
  schedules: ScheduleItem[];
  loops: Loop[];
  loops_updated?: string | null;
  loops_error?: string | null;
  updated_at?: string;
  version?: string;
  mock?: boolean;         // demo data flag (opt-in only — never fake outages)
  disconnected?: boolean; // backend unreachable → render honest empty state
  bridge_error?: string | null;
}

// ── unified card/timeline model ────────────────────────────────────────────
export type Dot = "ok" | "fail" | "run" | "idle" | "warn";
export type JobKind = "service" | "sync" | "workflow" | "loop";

export interface AutoJob {
  id: string;
  kind: JobKind;
  category: string;
  name: string;
  dot: Dot;
  statusLabel: string;
  cadence: string;
  last: string;
  lastIso: string | null;
  nextIso: string | null;
  project?: string;
  goal?: string;
  blocker?: string;
  description?: string | null;
  label?: string;
  enabled?: boolean | null;
  keepAlive?: boolean;
  criticality?: Criticality;
  domain?: string;
  health?: ScheduleHealth;
  recentRuns: ScheduleRun[];
  flowSlug: string | null;
  problem: boolean;
}

export interface DotMeta { cls: string; border: string; label: string }

export const DOT_META: Record<Dot, DotMeta> = {
  ok:   { cls: "bg-emerald-400", border: "border-l-emerald-400", label: "OK" },
  fail: { cls: "bg-red-500",     border: "border-l-red-500",     label: "FAILING" },
  run:  { cls: "bg-cyan-400",    border: "border-l-cyan-400",    label: "RUNNING" },
  warn: { cls: "bg-amber-500",   border: "border-l-amber-500",   label: "SILENT" },
  idle: { cls: "bg-slate-500",   border: "border-l-slate-500/40", label: "IDLE" },
};

export function statusSeverity(status: ScheduleStatus | undefined): number {
  switch (status) {
    case "failing": return 0;
    case "never_run": return 1;
    case "silent": return 2;
    case "waiting": return 3;
    case "ok": return 4;
    default: return 5;
  }
}

export function formatRunAge(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatNextTrigger(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diff = d.getTime() - Date.now();
  if (diff < 0) return "past";
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rm = mins % 60;
  return rm ? `in ${hrs}h ${rm}m` : `in ${hrs}h`;
}
