"use client";

import { AlertTriangle } from "lucide-react";
import type { AutoJob } from "../lib/types";
import { DOT_META } from "../lib/types";
import { adapter, groupByCategory } from "../lib/adapter";
import { JobCard } from "./JobCard";

interface HealthGridProps {
  jobs: AutoJob[];
  onOpen: (job: AutoJob) => void;
  onChanged?: () => void;
  onLogs?: (job: AutoJob) => void;
}

export function HealthGrid({ jobs, onOpen, onChanged, onLogs }: HealthGridProps) {
  const groups = groupByCategory(jobs);
  const problems = jobs.filter((j) => j.problem);

  return (
    <div className="space-y-6">
      {/* Lo que NO funciona — arriba de todo (fallo silencioso incluido) */}
      {problems.length > 0 && (
        <section className="rounded-xl border border-red-500/30 bg-red-500/5 p-4">
          <h3 className="text-sm font-mono font-semibold text-red-400 mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Lo que no funciona ({problems.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {problems.map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => onOpen(j)}
                className="flex items-center gap-1.5 text-xs font-mono rounded px-2 py-1 border border-red-500/20 hover:bg-red-500/10 transition-colors"
              >
                <span className={`w-2 h-2 rounded-full ${DOT_META[j.dot].cls}`} />
                <span className="text-text-primary">{j.name}</span>
                <span className="text-red-400/80">{j.statusLabel}</span>
                {j.blocker && <span className="text-text-muted truncate max-w-[180px]">· {j.blocker}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.category}>
          <h3 className="text-[11px] font-mono uppercase tracking-wider text-text-muted mb-2 flex items-center gap-1.5">
            <span>{adapter.categoryEmoji[g.category] ?? "•"}</span>
            {g.category}
            <span className="text-text-muted/50">({g.jobs.length})</span>
          </h3>
          <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
            {g.jobs.map((j) => (
              <JobCard
                key={j.id}
                job={j}
                onOpen={onOpen}
                onChanged={onChanged}
                onLogs={onLogs}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
