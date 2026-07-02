"use client";

import { useMemo } from "react";
import type { AutoJob } from "../lib/types";
import { adapter, groupByCategory } from "../lib/adapter";
import { jobTimeline, type TimelineMark } from "../lib/timeline";

const AXIS_HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

function markColor(kind: TimelineMark["kind"]): string {
  switch (kind) {
    case "run-ok":
      return "#00ff88";
    case "run-fail":
      return "#ef4444";
    case "next":
      return "#00d4ff";
    case "cadence":
      return "#64748b";
  }
}

function nowPct(): number {
  const d = new Date();
  return ((d.getHours() + d.getMinutes() / 60) / 24) * 100;
}

interface Timeline24hProps {
  jobs: AutoJob[];
  onOpen: (job: AutoJob) => void;
}

export function Timeline24h({ jobs, onOpen }: Timeline24hProps) {
  const groups = groupByCategory(jobs);
  const nowLeft = useMemo(() => nowPct(), []);

  return (
    <div className="rounded-xl border border-accent-cyan/10 bg-bg-card/50 p-4">
      {/* Eje superior 00 → 24 */}
      <div className="grid grid-cols-[150px_1fr] gap-2 mb-2 text-[10px] font-mono text-text-muted">
        <div className="flex items-end">hora del día →</div>
        <div className="relative h-4">
          {AXIS_HOURS.map((h) => (
            <span
              key={h}
              className="absolute -translate-x-1/2"
              style={{ left: `${(h / 24) * 100}%` }}
            >
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {groups.map((g) => (
          <div key={g.category}>
            <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted/70 mb-1">
              {adapter.categoryEmoji[g.category] ?? "•"} {g.category}
            </p>
            <div className="space-y-1">
              {g.jobs.map((job) => {
                const tl = jobTimeline(job);
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => onOpen(job)}
                    className="w-full grid grid-cols-[150px_1fr] gap-2 items-center text-left group"
                    title="Ver flujo / DAG"
                  >
                    <span className="text-[11px] font-mono text-text-secondary truncate group-hover:text-accent-cyan transition-colors">
                      {job.name}
                    </span>
                    <div className="relative h-4 rounded bg-black/30 overflow-hidden">
                      {/* barra 24/7 (servicios always-on) */}
                      {tl.continuous && (
                        <div
                          className="absolute inset-0 opacity-40"
                          style={{ background: "#00ff88", opacity: 0.18 }}
                          title="24/7 (KeepAlive)"
                        />
                      )}
                      {/* línea "ahora" */}
                      <div
                        className="absolute top-0 bottom-0 w-px bg-accent-cyan/60"
                        style={{ left: `${nowLeft}%` }}
                        title="ahora"
                      />
                      {/* marcas */}
                      {tl.marks.map((m, i) => (
                        <div
                          key={i}
                          title={m.title}
                          className="absolute top-0.5 bottom-0.5 rounded-sm"
                          style={{
                            left: `${m.leftPct}%`,
                            width: m.kind === "cadence" ? "2px" : "5px",
                            background: markColor(m.kind),
                            opacity: m.kind === "next" ? 0.45 : m.kind === "cadence" ? 0.5 : 0.9,
                            border: m.kind === "next" ? "1px dashed #00d4ff" : undefined,
                          }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Leyenda */}
      <div className="mt-4 pt-3 border-t border-accent-cyan/10 flex flex-wrap gap-3 text-[10px] font-mono text-text-muted">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: "#00ff88" }} /> corrida ok</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-red-500" /> falló</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm border border-dashed border-accent-cyan" /> próxima</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-text-muted/50" /> cadencia estimada</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: "#00ff88", opacity: 0.3 }} /> 24/7</span>
        <span className="ml-auto">sólo corridas de HOY · loops = ticks de cadencia</span>
      </div>
    </div>
  );
}
