// 24h timeline helpers: past runs (solid), next run (ghost), cadence ticks.
import type { AutoJob } from "./types";

export interface TimelineMark { leftPct: number; kind: "run-ok" | "run-fail" | "next" | "cadence"; title: string }
export interface JobTimeline { continuous: boolean; marks: TimelineMark[] }

function hourFractionLocal(iso: string): number | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() + d.getMinutes() / 60;
}
function isToday(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return d.toDateString() === new Date().toDateString();
}
const pct = (h: number) => Math.max(0, Math.min(100, (h / 24) * 100));
const fmtHm = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

/** Freeform cadence → hours of day ("00/08/16h", "7:41", "hourly"). */
export function parseCadenceHours(cadence: string): number[] {
  const c = cadence.toLowerCase();
  const hours = new Set<number>();
  const slash = c.match(/\b\d{1,2}(?:\/\d{1,2})+h?\b/);
  if (slash) for (const part of slash[0].replace(/h/g, "").split("/")) {
    const n = parseInt(part, 10);
    if (n >= 0 && n < 24) hours.add(n);
  }
  for (const m of c.matchAll(/\b(\d{1,2}):(\d{2})\b/g)) {
    const h = parseInt(m[1], 10), min = parseInt(m[2], 10);
    if (h >= 0 && h < 24) hours.add(h + min / 60);
  }
  if (hours.size === 0 && /(hourly|cada hora|horari)/.test(c)) for (let h = 0; h < 24; h += 1) hours.add(h);
  return [...hours].sort((a, b) => a - b);
}

export function jobTimeline(job: AutoJob): JobTimeline {
  if (job.keepAlive) return { continuous: true, marks: [] };
  const marks: TimelineMark[] = [];
  for (const r of job.recentRuns) {
    if (!r.ts || !isToday(r.ts)) continue;
    const hf = hourFractionLocal(r.ts);
    if (hf === null) continue;
    marks.push({ leftPct: pct(hf), kind: r.ok ? "run-ok" : "run-fail", title: `${fmtHm(r.ts)} · ${r.ok ? "ok" : "failed"}${r.notes ? ` · ${r.notes}` : ""}` });
  }
  if (job.nextIso && isToday(job.nextIso)) {
    const hf = hourFractionLocal(job.nextIso);
    if (hf !== null) marks.push({ leftPct: pct(hf), kind: "next", title: `next ${fmtHm(job.nextIso)}` });
  }
  if (marks.length === 0 && job.cadence) {
    for (const h of parseCadenceHours(job.cadence)) {
      const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
      marks.push({ leftPct: pct(h), kind: "cadence", title: `~${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` });
    }
  }
  return { continuous: false, marks };
}
