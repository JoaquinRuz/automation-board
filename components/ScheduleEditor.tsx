"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Plus, Save, Sparkles, X } from "lucide-react";
import {
  parseNaturalSchedule,
  previewSchedule,
  updateSchedule,
  type SchedulePreview,
  type ScheduleSpec,
} from "../lib/adapter";

// Editor de horario (F1, plan Jarvis): cambiar el cron sin tocar terminal.
// NL arriba ("todos los días 8 y 20:30" / "cada 15 min") o form manual;
// preview en vivo de las próximas 5 corridas; guardar → PATCH al bridge
// (backup + lint + rollback + reload allá).

interface ScheduleEditorProps {
  label: string;
  currentHuman: string;
  onSaved: (newHuman: string) => void;
  onClose: () => void;
}

type Mode = "daily" | "interval";

interface TimeRow {
  hour: number;
  minute: number;
}

function fmtRun(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-CL", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ScheduleEditor({ label, currentHuman, onSaved, onClose }: ScheduleEditorProps) {
  const [mode, setMode] = useState<Mode>("daily");
  const [times, setTimes] = useState<TimeRow[]>([{ hour: 8, minute: 0 }]);
  const [minutes, setMinutes] = useState(15);
  const [nl, setNl] = useState("");
  const [nlHint, setNlHint] = useState<string | null>(null);
  const [preview, setPreview] = useState<SchedulePreview | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<number | null>(null);

  const buildSpec = useCallback((): ScheduleSpec => {
    return mode === "daily"
      ? { type: "daily", times }
      : { type: "interval", minutes };
  }, [mode, times, minutes]);

  // Preview en vivo (debounced) cada vez que cambia el spec.
  useEffect(() => {
    if (debounce.current) window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(async () => {
      const p = await previewSchedule(buildSpec());
      setPreview(p);
    }, 350);
    return () => {
      if (debounce.current) window.clearTimeout(debounce.current);
    };
  }, [buildSpec]);

  const applyNl = () => {
    const spec = parseNaturalSchedule(nl);
    if (!spec) {
      setNlHint("no lo entendí — probá '8 y 20:30' o 'cada 15 min'");
      return;
    }
    setNlHint(null);
    if (spec.type === "interval") {
      setMode("interval");
      setMinutes(spec.minutes ?? Math.max(1, Math.round((spec.seconds ?? 900) / 60)));
    } else {
      setMode("daily");
      setTimes((spec.times ?? []).map((t) => ({ hour: t.hour, minute: t.minute })));
    }
  };

  const setTime = (i: number, field: "hour" | "minute", v: number) => {
    setTimes((rows) =>
      rows.map((r, j) => (j === i ? { ...r, [field]: Number.isNaN(v) ? 0 : v } : r)),
    );
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const res = await updateSchedule(label, buildSpec());
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "falló");
      return;
    }
    onSaved(res.schedule_human ?? "");
  };

  const inputCls =
    "w-14 bg-black/30 border border-accent-cyan/20 rounded px-1.5 py-1 text-center text-xs font-mono text-text-primary focus:outline-none focus:border-accent-cyan/50";

  return (
    <div className="rounded-lg border border-accent-cyan/25 bg-bg-elevated/40 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-mono text-accent-cyan">
          ✏️ Editar horario <span className="text-text-muted">· hoy: {currentHuman}</span>
        </p>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-text-muted hover:text-text-primary"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Lenguaje natural */}
      <div className="flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-accent-purple shrink-0" />
        <input
          value={nl}
          onChange={(e) => setNl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              applyNl();
            }
          }}
          placeholder='decilo: "todos los días 8 y 20:30" · "cada 15 min"'
          className="flex-1 bg-black/30 border border-accent-purple/20 rounded px-2 py-1 text-[11px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent-purple/50"
        />
        <button
          type="button"
          onClick={applyNl}
          className="text-[10px] font-mono px-2 py-1 rounded border border-accent-purple/30 text-accent-purple hover:bg-accent-purple/10"
        >
          aplicar
        </button>
      </div>
      {nlHint && <p className="text-[10px] font-mono text-amber-400">{nlHint}</p>}

      {/* Modo */}
      <div className="inline-flex rounded-lg border border-accent-cyan/15 overflow-hidden text-[10px] font-mono">
        {(
          [
            ["daily", "horas del día"],
            ["interval", "cada N minutos"],
          ] as const
        ).map(([m, lbl]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`px-2.5 py-1 transition-colors ${
              mode === m ? "bg-accent-cyan/15 text-accent-cyan" : "text-text-muted hover:bg-bg-elevated/40"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Form manual */}
      {mode === "daily" ? (
        <div className="flex flex-wrap items-center gap-2">
          {times.map((t, i) => (
            <span key={i} className="flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={23}
                value={t.hour}
                onChange={(e) => setTime(i, "hour", parseInt(e.target.value, 10))}
                className={inputCls}
              />
              <span className="text-text-muted">:</span>
              <input
                type="number"
                min={0}
                max={59}
                value={t.minute}
                onChange={(e) => setTime(i, "minute", parseInt(e.target.value, 10))}
                className={inputCls}
              />
              {times.length > 1 && (
                <button
                  type="button"
                  onClick={() => setTimes((rows) => rows.filter((_, j) => j !== i))}
                  className="p-0.5 text-text-muted hover:text-red-400"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
          <button
            type="button"
            onClick={() => setTimes((rows) => [...rows, { hour: 12, minute: 0 }])}
            className="flex items-center gap-1 text-[10px] font-mono px-2 py-1 rounded border border-accent-cyan/20 text-accent-cyan hover:bg-accent-cyan/10"
          >
            <Plus className="w-3 h-3" /> hora
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs font-mono text-text-secondary">
          cada
          <input
            type="number"
            min={1}
            max={1440}
            value={minutes}
            onChange={(e) => setMinutes(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className={inputCls}
          />
          minutos
        </div>
      )}

      {/* Preview próximas corridas */}
      <div className="rounded border border-accent-cyan/10 bg-black/20 px-2.5 py-2">
        {preview?.ok ? (
          <>
            <p className="text-[10px] font-mono text-accent-green mb-1">
              {preview.schedule_human} · próximas corridas:
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
              {(preview.next_runs ?? []).map((r, i) => (
                <span key={i} className="text-[10px] font-mono text-text-secondary">
                  {fmtRun(r)}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[10px] font-mono text-amber-400">
            {preview ? `spec inválido: ${preview.error}` : "calculando preview…"}
          </p>
        )}
      </div>

      {error && <p className="text-[10px] font-mono text-red-400">error: {error}</p>}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !preview?.ok}
          className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-green/30 text-accent-green hover:bg-accent-green/10 disabled:opacity-40"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Guardar horario
        </button>
        <span className="text-[9px] font-mono text-text-muted">
          backup + rollback automático en el bridge
        </span>
      </div>
    </div>
  );
}
