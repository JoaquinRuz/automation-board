"use client";

import { useState } from "react";
import { Play, Power, ScrollText, Loader2, Lock, GitBranch } from "lucide-react";
import type { AutoJob } from "../lib/types";
import { DOT_META, formatNextTrigger } from "../lib/types";
import { adapter, runJob, toggleJob } from "../lib/adapter";

// Critical daemons come from the adapter (cannot be disabled from the UI).

interface JobCardProps {
  job: AutoJob;
  onOpen: (job: AutoJob) => void;
  onChanged?: () => void;
  onLogs?: (job: AutoJob) => void;
}

export function JobCard({ job, onOpen, onChanged, onLogs }: JobCardProps) {
  const [busy, setBusy] = useState<null | "run" | "toggle">(null);
  const [flash, setFlash] = useState<string | null>(null);

  const dot = DOT_META[job.dot];
  const isLaunchd = Boolean(job.label);
  const isProtected = job.label ? adapter.protectedLabels.has(job.label) : false;
  const enabled = job.enabled === true;

  const showFlash = (m: string) => {
    setFlash(m);
    window.setTimeout(() => setFlash(null), 3000);
  };

  const onRun = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!job.label) return;
    setBusy("run");
    const r = await runJob(job.label);
    setBusy(null);
    showFlash(r.ok ? "▶ disparado" : `error: ${r.error ?? "falló"}`);
    if (r.ok) window.setTimeout(() => onChanged?.(), 1500);
  };

  const onToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!job.label) return;
    if (isProtected && enabled) {
      showFlash("protegido: daemon crítico");
      return;
    }
    setBusy("toggle");
    const r = await toggleJob(job.label, !enabled);
    setBusy(null);
    if (r.status === 423) showFlash("protegido: no se puede apagar");
    else showFlash(r.ok ? (enabled ? "apagado" : "encendido") : `error: ${r.error ?? "falló"}`);
    if (r.ok) onChanged?.();
  };

  const iconBtn = "p-1 rounded border transition-colors disabled:opacity-40 shrink-0";

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpen(job)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(job);
        }
      }}
      title="Ver flujo / DAG"
      className={`group cursor-pointer rounded-lg border border-accent-cyan/10 bg-bg-card/70 border-l-[3px] ${dot.border} px-3 py-2.5 hover:bg-bg-elevated/40 hover:border-accent-cyan/30 transition-colors`}
    >
      <div className="flex items-start gap-2">
        <span
          title={job.statusLabel}
          className={`mt-1 w-2 h-2 rounded-full shrink-0 ${dot.cls} ${
            job.dot === "run" ? "animate-pulse" : ""
          }`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h4 className="text-[13px] font-medium text-text-primary truncate">
              {job.name}
            </h4>
            <GitBranch className="w-3 h-3 text-text-muted/0 group-hover:text-accent-cyan/70 transition-colors shrink-0" />
          </div>
          <p className="text-[11px] text-text-muted mt-0.5 truncate">{job.cadence}</p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[10px] font-mono text-text-muted">
            {job.last && <span>últ {job.last}</span>}
            {job.nextIso && (
              <span className="text-accent-cyan/80">próx {formatNextTrigger(job.nextIso)}</span>
            )}
            {job.project && job.kind === "loop" && (
              <span className="text-accent-purple/80">· {job.project}</span>
            )}
            {job.blocker && <span className="text-red-400">⛔ {job.blocker}</span>}
          </div>

          {job.goal && job.kind === "loop" && (
            <p className="text-[10px] text-text-muted/80 mt-0.5 truncate italic">{job.goal}</p>
          )}
          {flash && <p className="text-[10px] font-mono text-accent-cyan mt-1">{flash}</p>}
        </div>

        {isLaunchd && (
          <div className="flex items-center gap-1 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={onRun}
              disabled={busy !== null}
              title="Correr ahora"
              className={`${iconBtn} border-accent-green/30 text-accent-green hover:bg-accent-green/10`}
            >
              {busy === "run" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
            </button>
            {onLogs && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLogs(job);
                }}
                title="Ver logs"
                className={`${iconBtn} border-accent-cyan/20 text-accent-cyan hover:bg-accent-cyan/10`}
              >
                <ScrollText className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggle}
              disabled={busy !== null || (isProtected && enabled)}
              title={isProtected && enabled ? "Daemon crítico" : enabled ? "Apagar" : "Encender"}
              className={`${iconBtn} ${
                enabled
                  ? "border-accent-green/30 text-accent-green hover:bg-red-500/10 hover:text-red-400"
                  : "border-text-muted/30 text-text-muted hover:bg-accent-green/10 hover:text-accent-green"
              }`}
            >
              {busy === "toggle" ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : isProtected && enabled ? (
                <Lock className="w-3 h-3" />
              ) : (
                <Power className="w-3 h-3" />
              )}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
