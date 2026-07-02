"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutGrid, GanttChartSquare, RefreshCw, Radar, Unplug, Plus, PlayCircle } from "lucide-react";
import type { AutomationsResponse, AutoJob } from "../lib/types";
import { buildJobs, computeStats, fetchAutomations, demoAutomations, runAll } from "../lib/adapter";
import { NewCronModal } from "./NewCronModal";
import { HealthGrid } from "./HealthGrid";
import { Timeline24h } from "./Timeline24h";
import { JobDagModal } from "./JobDagModal";

const POLL_MS = 30_000;
type ViewMode = "grid" | "timeline";

function fmtUpdated(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function AutomationsView() {
  const [data, setData] = useState<AutomationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewMode>("grid");
  const [selected, setSelected] = useState<AutoJob | null>(null);
  const [demo, setDemo] = useState(false);
  const [showNewCron, setShowNewCron] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  const onRunAll = async () => {
    if (!window.confirm("¿Correr TODOS los cron no-protegidos ahora? (daemons críticos quedan fuera)")) return;
    setRunningAll(true);
    const r = await runAll();
    setRunningAll(false);
    setBanner(r.ok ? `▶ disparados ${r.fired?.length ?? 0} jobs` : `error: ${r.error ?? "falló"}`);
    window.setTimeout(() => setBanner(null), 4000);
    window.setTimeout(() => void load(), 1500);
  };

  // ?demo=1 → datos de ejemplo (opt-in, claramente etiquetados).
  useEffect(() => {
    setDemo(new URLSearchParams(window.location.search).get("demo") === "1");
  }, []);

  // Guard de secuencia: al cambiar demo↔real, el fetch async viejo puede
  // resolver tarde y pisar el nuevo estado. Sólo aplica el load más reciente.
  const seq = useRef(0);
  const load = useCallback(async () => {
    const my = ++seq.current;
    const res = demo ? demoAutomations() : await fetchAutomations();
    if (my !== seq.current) return; // resultado stale → descartar
    setData(res);
    setLoading(false);
  }, [demo]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const jobs = useMemo(() => (data ? buildJobs(data) : []), [data]);
  const stats = useMemo(() => computeStats(jobs), [jobs]);
  const disconnected = Boolean(data?.disconnected);

  const toggleDemo = () => {
    const url = new URL(window.location.href);
    if (demo) url.searchParams.delete("demo");
    else url.searchParams.set("demo", "1");
    window.history.replaceState(null, "", url.toString());
    setDemo(!demo);
    setLoading(true);
  };

  return (
    <div>
      <div className="mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 animate-fade-in-up">
        <div>
          <h2 className="text-2xl font-bold font-mono mb-1 flex items-center gap-3">
            <Radar className="w-6 h-6 text-accent-cyan" />
            <span className="text-accent-cyan glow-text">AUTOMATIONS</span>
            <span className="text-text-primary text-lg">· board</span>
          </h2>
          <p className="text-sm text-text-muted">
            Todas las automatizaciones — launchd + crons + loops. Tocá una para ver su flujo.
          </p>
          {!disconnected && (
            <p className="text-[10px] font-mono text-text-secondary mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>{stats.total} jobs</span>
              {stats.ok > 0 && <span className="text-accent-green">{stats.ok} ok</span>}
              {stats.run > 0 && <span className="text-accent-cyan">{stats.run} corriendo</span>}
              {stats.fail > 0 && <span className="text-red-400">{stats.fail} fallando/sin correr</span>}
              {stats.warn > 0 && <span className="text-amber-400">{stats.warn} silencioso</span>}
              {stats.idle > 0 && <span className="text-text-muted">{stats.idle} idle</span>}
              {data?.updated_at && <span>· {fmtUpdated(data.updated_at)}</span>}
            </p>
          )}
          {demo && (
            <p className="text-[10px] font-mono text-amber-400 mt-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 inline-block">
              ⚠️ DATOS DE EJEMPLO (demo) — NO es tu sistema real.
              <button onClick={toggleDemo} className="underline ml-2 hover:text-amber-300">salir del demo</button>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 self-start">
          {!disconnected && (
            <>
              <button
                type="button"
                onClick={() => setShowNewCron(true)}
                className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-purple/30 text-accent-purple hover:bg-accent-purple/10"
              >
                <Plus className="w-3.5 h-3.5" /> Nuevo cron
              </button>
              <button
                type="button"
                onClick={() => void onRunAll()}
                disabled={runningAll}
                className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-green/25 text-accent-green hover:bg-accent-green/10 disabled:opacity-40"
              >
                <PlayCircle className={`w-3.5 h-3.5 ${runningAll ? "animate-pulse" : ""}`} /> Correr todo
              </button>
            </>
          )}
          {!disconnected && (
            <div className="inline-flex rounded-lg border border-accent-cyan/15 overflow-hidden text-[11px] font-mono">
              {(
                [
                  ["grid", "Grid de salud", LayoutGrid],
                  ["timeline", "Timeline 24h", GanttChartSquare],
                ] as const
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 transition-colors ${
                    view === mode
                      ? "bg-accent-cyan/15 text-accent-cyan"
                      : "text-text-muted hover:bg-bg-elevated/40"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-cyan/20 text-accent-cyan hover:bg-accent-cyan/10 disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>
      </div>

      {loading && !data && (
        <p className="text-xs font-mono text-text-muted">Cargando automatizaciones…</p>
      )}

      {/* Bridge caído → estado honesto, SIN inventar fallas */}
      {disconnected && (
        <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-8 text-center max-w-2xl mx-auto mt-6">
          <Unplug className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h3 className="text-lg font-mono font-semibold text-text-primary mb-1">
            Bridge desconectado
          </h3>
          <p className="text-sm text-text-secondary mb-3">
            El backend no respondió
            {data?.bridge_error ? ` (${data.bridge_error})` : ""}. No inventamos datos:
            cuando vuelva, acá aparecen las automatizaciones reales.
          </p>
          <p className="text-xs text-text-muted mb-4 leading-relaxed">
            El backend de automatizaciones no respondió. Revisá que tu API
            esté corriendo y que el endpoint <code>/automations</code> exista
            (ver README · Backend contract).
          </p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-cyan/25 text-accent-cyan hover:bg-accent-cyan/10"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reintentar
            </button>
            <button
              type="button"
              onClick={toggleDemo}
              className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-text-muted/25 text-text-muted hover:text-amber-400 hover:border-amber-500/30"
            >
              ver ejemplo (demo)
            </button>
          </div>
        </section>
      )}

      {data && !disconnected && view === "grid" && (
        <HealthGrid jobs={jobs} onOpen={setSelected} onChanged={() => void load()} />
      )}
      {data && !disconnected && view === "timeline" && <Timeline24h jobs={jobs} onOpen={setSelected} />}

      {banner && (
        <p className="mt-3 text-[11px] font-mono text-accent-cyan rounded border border-accent-cyan/20 bg-accent-cyan/5 px-3 py-1.5 inline-block">
          {banner}
        </p>
      )}

      {selected && (
        <JobDagModal
          job={selected}
          onClose={() => setSelected(null)}
          onChanged={() => void load()}
        />
      )}
      {showNewCron && (
        <NewCronModal
          onCreated={(label) => {
            setShowNewCron(false);
            setBanner(`✅ cron creado: ${label}`);
            window.setTimeout(() => setBanner(null), 5000);
            void load();
          }}
          onClose={() => setShowNewCron(false)}
        />
      )}
    </div>
  );
}
