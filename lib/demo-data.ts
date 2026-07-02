// Demo data — clearly-labeled sample payload (opt-in via ?demo=1).
// NEVER used as a silent fallback: an unreachable backend renders the
// honest "disconnected" state instead (see AutomationsView).
import type { AutomationsResponse } from "./types";

const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const future = (ms: number) => new Date(now + ms).toISOString();

export const DEMO_RESPONSE: AutomationsResponse = {
  mock: true,
  updated_at: new Date().toISOString(),
  schedules: [
    {
      label: "com.example.api_server", schedule_human: "24/7 (keep-alive)",
      next_trigger: null, enabled: true, keep_alive: true,
      description: "Main API daemon serving the dashboard.",
      criticality: "critical", domain: "infra",
      health: { label: "com.example.api_server", status: "ok", recent_runs: [], expected_period_ms: null },
    },
    {
      label: "com.example.mail_ingest", schedule_human: "every 10 min",
      next_trigger: future(4 * 60_000), enabled: true, keep_alive: false,
      description: "Pulls new mail into the local DB (capture stage).",
      criticality: "critical", domain: "messaging",
      health: {
        label: "com.example.mail_ingest", status: "failing",
        recent_runs: [
          { ts: iso(60_000), ok: false, notes: "invalid_grant" },
          { ts: iso(11 * 60_000), ok: false, notes: "invalid_grant" },
          { ts: iso(21 * 60_000), ok: true },
        ],
        last_run: { ts: iso(60_000), ok: false, notes: "invalid_grant" },
        consecutive_failures: 2, expected_period_ms: 10 * 60_000,
      },
    },
    {
      label: "com.example.daily_report", schedule_human: "daily 07:30",
      next_trigger: future(6 * 3600_000), enabled: true, keep_alive: false,
      description: "Morning brief: agenda + inbox + job health → chat channel.",
      criticality: "important", domain: "personal",
      health: {
        label: "com.example.daily_report", status: "ok",
        recent_runs: [{ ts: iso(5 * 3600_000), ok: true, duration_ms: 4200 }],
        last_run: { ts: iso(5 * 3600_000), ok: true, duration_ms: 4200 },
        expected_period_ms: 24 * 3600_000,
      },
    },
    {
      label: "com.example.backup_nightly", schedule_human: "daily 03:00",
      next_trigger: future(9 * 3600_000), enabled: true, keep_alive: false,
      description: "Encrypted incremental backup to NAS.",
      criticality: "important", domain: "infra",
      health: {
        label: "com.example.backup_nightly", status: "silent",
        recent_runs: [{ ts: iso(50 * 3600_000), ok: true }],
        last_run: { ts: iso(50 * 3600_000), ok: true },
        silent_since: iso(26 * 3600_000), expected_period_ms: 24 * 3600_000,
      },
    },
    {
      label: "com.example.wf_enrich", schedule_human: "daily 12:00",
      next_trigger: future(2 * 3600_000), enabled: true, keep_alive: false,
      description: "Workflow: enriches contact profiles with an LLM.",
      criticality: "utility", domain: "agents",
      health: {
        label: "com.example.wf_enrich", status: "ok",
        recent_runs: [{ ts: iso(13 * 3600_000), ok: true, duration_ms: 900 }],
        last_run: { ts: iso(13 * 3600_000), ok: true, duration_ms: 900 },
        expected_period_ms: 24 * 3600_000,
      },
    },
  ],
  loops: [
    { name: "loop-self-improve", status: "running", project: "meta", goal: "consolidate learnings daily", mechanism: "cron", cadence: "daily 7:41" },
    { name: "loop-content-hunt", status: "done", project: "blog", goal: "10 topic candidates queued", cadence: "hourly (off when met)" },
    { name: "loop-video-kb", status: "blocked", project: "knowledge-base", blocker: "OAuth scope pending" },
    { name: "loop-skills-curator", status: "todo", project: "meta" },
  ],
};
