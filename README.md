# ⚡ automation-board

**Cron & workflow health dashboard for React / Next.js** — see, run, edit and *understand* every scheduled job of your system in one beautiful dark board. Built for humans first: every job answers **"what does this do?"**, shows its **health from actual runs** (not from its definition), and can be **rescheduled in natural language** without touching a terminal.

> Self-hosted alternative to the *visibility* layer of Healthchecks/Cronitor/Airflow-UI — as drop-in React components over YOUR OWN backend (launchd, cron, systemd timers, k8s CronJobs, BullMQ… anything that can serve the tiny JSON contract below).

`cron dashboard` · `cron monitoring ui` · `launchd gui` · `job scheduler ui` · `workflow visualization` · `dag viewer` · `react flow` · `next.js admin panel` · `automation monitoring` · `crontab viewer` · `self-hosted healthchecks alternative` · `agent-ready`

---

## ✨ Features

- **Health grid** (default): one card per job, grouped by category, with run-derived status — `OK · FAILING · SILENT · NEVER_RAN · IDLE`. *Silence ≠ success*: a job that quietly stopped running is surfaced, not hidden.
- **"What's broken" strip** on top — zero hunting.
- **24h timeline (Gantt)**: today's runs (solid), next run (ghost), cadence ticks for loops, 24/7 bands for daemons, a "now" line.
- **Click any job → rich modal**:
  - **What does this do?** — human description (catalog-driven).
  - **Flow views**: vertical **Stepper** (Linear-style, insert/remove steps), **Kanban** board (drag & drop between states), **Graph** (React Flow DAG).
  - **Cadence inline-editing**: *"every 15 min"*, *"todos los días 8 y 20:30"* → live preview of the next 5 runs → save (your backend does backup+lint+rollback).
  - Run now · logs · enable/disable (protected daemons can't be killed from the UI).
  - **Feedback box** with optional AI-assistant contextual replies (adapter hook).
- **Create / soft-delete jobs** from the UI (confirm-gated).
- **Honest states**: if your backend is down the board says *disconnected* — it **never fakes data**. Demo data is opt-in (`?demo=1`) and clearly labeled.

## 🚀 Quickstart

```bash
# 1. drop the source into your Next.js (App Router) project
cp -r automation-board/components automation-board/lib your-app/src/automation-board/

# 2. theme tokens (Tailwind v4)
#    add to your globals.css:  @import "./automation-board/styles/theme.css";

# 3. render it
```

```tsx
// app/automations/page.tsx
import { AutomationsView } from "@/automation-board/components/AutomationsView";

export default function AutomationsPage() {
  return <main className="p-6"><AutomationsView /></main>;
}
```

```ts
// wire YOUR system (the only file you touch)
import { setAdapter, defaultAdapter } from "@/automation-board/lib/adapter";

setAdapter({
  ...defaultAdapter,
  apiBase: "/api/system",
  protectedLabels: new Set(["com.acme.api_server"]),
  displayName: (label) => label.replace("com.acme.", "").replace(/_/g, " "),
});
```

Peer deps: `react`, `next`, `tailwindcss@^4`, `lucide-react`, `@xyflow/react` (graph tab only).

## 🔌 Backend contract

Implement what you need — the board degrades gracefully per-feature:

| Endpoint | For | Shape |
|---|---|---|
| `GET  {apiBase}/automations` | everything | `{ schedules: ScheduleItem[], loops: Loop[], updated_at }` (see `lib/types.ts`) |
| `POST {apiBase}/schedules/{label}/run` | ▶ run now | `{ ok }` |
| `POST {apiBase}/schedules/{label}/toggle` | on/off | body `{enable}` · `423` = protected |
| `GET  {apiBase}/schedules/{label}/logs?stream=err&lines=100` | logs | `{ lines: string[] }` |
| `GET  {apiBase}/schedules/{label}/history?limit=50` | run history | `{ runs: [{ts, ok, duration_ms?, notes?}] }` |
| `POST {apiBase}/schedules/preview` | edit preview | body `ScheduleSpec` → `{schedule_human, next_runs[]}` |
| `PATCH {apiBase}/schedules/{label}/schedule` | reschedule | body `ScheduleSpec` |
| `POST {apiBase}/schedules` · `DELETE …/{label}?confirm=true` | create/delete | confirm-gated (`428` without it) |
| `GET/PATCH /api/flows/{slug}` | flow views | `{process, title, steps:[{title, actor, status, owner?}]}` |

**Health is computed from RUNS, not definitions** — your backend should derive `status` from recent executions (events/log lines/exit codes). Reference implementation: FastAPI + launchd (see origin project below).

## 🤖 Porting with an AI agent

This repo ships **[`SKILL.md`](./SKILL.md)** — a ready-made skill for coding agents (Claude Code, Cursor, etc.): give it to your agent and it will ground your stack, implement the backend contract for *your* scheduler, wire the adapter and verify with build + screenshot. Data-boundary rules included (multi-tenant safe).

## 🧭 Design principles

1. **Never lie.** Down backend → "disconnected", not stale/fake cards. Mock data only behind an explicit, labeled flag.
2. **Description-first.** A job you can't explain is a job you can't trust — the modal leads with *what does this do*.
3. **Everything actionable in place.** See it → run it → reschedule it → comment on it, without leaving the board.
4. **Humans approve the dangerous parts.** Protected daemons, confirm-gates for create/delete.

## 📸 Screenshots

| Health grid | Timeline 24h | Job modal (stepper) |
|---|---|---|
| ![grid](docs/screenshots/grid.png) | ![timeline](docs/screenshots/timeline.png) | ![modal](docs/screenshots/modal.png) |

## Origin & license

Extracted from **Moisés**, a personal Jarvis-style multi-agent system (Mac mini + Next.js dashboard) where this board manages 30+ launchd jobs and agent loops in production. UI strings are currently Spanish-first — PRs for i18n welcome.

MIT © Joaquín Ruz
