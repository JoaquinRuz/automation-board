"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, X, AlertTriangle } from "lucide-react";
import {
  createSchedule,
  parseNaturalSchedule,
  previewSchedule,
  type SchedulePreview,
  type ScheduleSpec,
} from "../lib/adapter";

// Modal de creación de cron (F1). El checkbox + botón "Crear" son el OK
// explícito del operador (gate del plan para crear un cron 24/7 nuevo).

interface NewCronModalProps {
  onCreated: (label: string) => void;
  onClose: () => void;
}

export function NewCronModal({ onCreated, onClose }: NewCronModalProps) {
  const [suffix, setSuffix] = useState("");
  const [command, setCommand] = useState("");
  const [horario, setHorario] = useState("");
  const [spec, setSpec] = useState<ScheduleSpec | null>(null);
  const [preview, setPreview] = useState<SchedulePreview | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Parse NL + preview en vivo.
  useEffect(() => {
    const s = parseNaturalSchedule(horario);
    setSpec(s);
    if (!s) {
      setPreview(null);
      return;
    }
    const t = window.setTimeout(async () => {
      setPreview(await previewSchedule(s));
    }, 350);
    return () => window.clearTimeout(t);
  }, [horario]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const valid =
    /^[a-z0-9][a-z0-9_-]{1,40}$/.test(suffix) &&
    command.trim().length > 0 &&
    spec !== null &&
    preview?.ok === true &&
    confirm;

  const create = async () => {
    if (!spec) return;
    setSaving(true);
    setError(null);
    const res = await createSchedule({
      suffix,
      command: command.trim(),
      spec,
      confirm: true,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "falló");
      return;
    }
    onCreated(res.label ?? `com.example.${suffix}`);
  };

  const field =
    "w-full bg-black/30 border border-accent-cyan/20 rounded px-2 py-1.5 text-xs font-mono text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent-cyan/50";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 sm:p-10 bg-black/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-accent-cyan/20 bg-bg-primary shadow-2xl p-5 space-y-3 my-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-mono font-semibold text-text-primary flex items-center gap-2">
            <Plus className="w-4 h-4 text-accent-green" /> Nuevo cron
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded text-text-muted hover:text-text-primary">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="text-[10px] font-mono text-text-muted block mb-1">
            nombre (label = com.example.&lt;nombre&gt;)
          </label>
          <input
            value={suffix}
            onChange={(e) => setSuffix(e.target.value.toLowerCase())}
            placeholder="mi_tarea"
            className={field}
          />
        </div>

        <div>
          <label className="text-[10px] font-mono text-text-muted block mb-1">
            comando (bash; corre con permisos del sistema vía wrapper con FDA)
          </label>
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="/opt/scripts/mi_tarea.sh"
            className={field}
          />
        </div>

        <div>
          <label className="text-[10px] font-mono text-text-muted block mb-1">
            horario (natural: &quot;todos los días 8 y 20:30&quot; · &quot;cada 15 min&quot;)
          </label>
          <input
            value={horario}
            onChange={(e) => setHorario(e.target.value)}
            placeholder="cada 30 min"
            className={field}
          />
          {horario && !spec && (
            <p className="text-[10px] font-mono text-amber-400 mt-1">no entiendo ese horario todavía</p>
          )}
          {preview?.ok && (
            <p className="text-[10px] font-mono text-accent-green mt-1">
              {preview.schedule_human} · próx: {(preview.next_runs ?? []).slice(0, 3).map((r) =>
                new Date(r).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
              ).join(" · ")}
            </p>
          )}
        </div>

        <label className="flex items-start gap-2 text-[11px] text-text-secondary cursor-pointer rounded border border-amber-500/25 bg-amber-500/5 px-2.5 py-2">
          <input
            type="checkbox"
            checked={confirm}
            onChange={(e) => setConfirm(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            <AlertTriangle className="w-3 h-3 inline mr-1 text-amber-400" />
            Entiendo que esto crea una automatización nueva que correrá sola en el Mac mini
            (queda registrada, reversible desde acá mismo).
          </span>
        </label>

        {error && <p className="text-[10px] font-mono text-red-400">error: {error}</p>}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void create()}
            disabled={!valid || saving}
            className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-green/30 text-accent-green hover:bg-accent-green/10 disabled:opacity-40"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Crear cron
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-text-muted/25 text-text-muted hover:text-text-primary"
          >
            cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
