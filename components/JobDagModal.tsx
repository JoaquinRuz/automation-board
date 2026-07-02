"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  X,
  Loader2,
  ArrowRight,
  ExternalLink,
  Play,
  Power,
  ScrollText,
  Lock,
  Pencil,
  MessageSquarePlus,
  HelpCircle,
} from "lucide-react";
import type { AutoJob } from "../lib/types";
import { DOT_META } from "../lib/types";
import { formatNextTrigger } from "../lib/types";
import {
  adapter,
  runJob,
  toggleJob,
  fetchLogs,
  type JobLogs,
} from "../lib/adapter";
import { ScheduleEditor } from "./ScheduleEditor";
import { FlowViews } from "./FlowViews";
import { ACTOR_META, STATUS_META, type Flow } from "../lib/flows";

// Protected daemons are provided by the adapter.

// Etapas del pipeline Inbox→Shipped para el DAG sintético (sin flujo mapeado).
const SYNTH_STAGES = ["Captura", "Clasificar", "Rutear", "Procesar", "Human gate", "Hecho"];

interface JobDagModalProps {
  job: AutoJob;
  onClose: () => void;
  onChanged?: () => void;
}

export function JobDagModal({ job, onClose, onChanged }: JobDagModalProps) {
  const [flow, setFlow] = useState<Flow | null>(null);
  const [loading, setLoading] = useState(false);
  const [flowError, setFlowError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "run" | "toggle">(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [logs, setLogs] = useState<JobLogs | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [editingCadence, setEditingCadence] = useState(false);
  const [cadenceHuman, setCadenceHuman] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [commentState, setCommentState] = useState<null | "sending" | "sent" | "error">(null);
  const [assistantReply, setMoisesReply] = useState<string | null>(null);

  const dot = DOT_META[job.dot];
  const isLaunchd = Boolean(job.label);
  const isProtected = job.label ? adapter.protectedLabels.has(job.label) : false;
  const enabled = job.enabled === true;
  const canEditCadence = Boolean(job.label) && !job.keepAlive && !isProtected;

  const sendComment = async () => {
    const text = comment.trim();
    if (!text) return;
    setCommentState("sending");
    setMoisesReply(null);
    // 1) capture feedback via adapter (inbox/issue tracker — never lost)
    const ideaP = adapter.sendFeedback
      ? adapter.sendFeedback(job, text)
      : Promise.resolve(false);
    // 2) optional contextual assistant reply (adapter hook)
    const replyP = adapter.askAssistant
      ? adapter.askAssistant(text, job.label).catch(() => null)
      : Promise.resolve(null);
    const [idea, reply] = await Promise.all([ideaP, replyP]);
    setCommentState(idea ? "sent" : "error");
    if (reply) setMoisesReply(reply);
    if (idea) setComment("");
    window.setTimeout(() => setCommentState(null), 6000);
  };

  const loadFlow = useCallback(async () => {
    if (!job.flowSlug) return;
    setLoading(true);
    setFlowError(null);
    try {
      const r = await fetch(`/api/flows/${encodeURIComponent(job.flowSlug)}`, {
        cache: "no-store",
      });
      const data = await r.json();
      if (!r.ok) {
        setFlowError(data?.error ?? `HTTP ${r.status}`);
        return;
      }
      setFlow((data?.flow ?? data) as Flow);
    } catch (e) {
      setFlowError(e instanceof Error ? e.message : "fetch failed");
    } finally {
      setLoading(false);
    }
  }, [job.flowSlug]);

  useEffect(() => {
    void loadFlow();
  }, [loadFlow]);

  // Esc cierra
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const showFlash = (m: string) => {
    setFlash(m);
    window.setTimeout(() => setFlash(null), 3000);
  };

  const onRun = async () => {
    if (!job.label) return;
    setBusy("run");
    const r = await runJob(job.label);
    setBusy(null);
    showFlash(r.ok ? "▶ corrida disparada" : `error: ${r.error ?? "falló"}`);
    if (r.ok) window.setTimeout(() => onChanged?.(), 1500);
  };

  const onToggle = async () => {
    if (!job.label) return;
    if (isProtected && enabled) return showFlash("protegido: daemon crítico");
    setBusy("toggle");
    const r = await toggleJob(job.label, !enabled);
    setBusy(null);
    if (r.status === 423) showFlash("protegido: no se puede apagar");
    else showFlash(r.ok ? (enabled ? "apagado" : "encendido") : `error: ${r.error ?? "falló"}`);
    if (r.ok) onChanged?.();
  };

  const onOpenLogs = async () => {
    if (!job.label) return;
    setLogsOpen(true);
    const l = await fetchLogs(job.label, "err", 100);
    setLogs(l);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center p-4 sm:p-8 bg-black/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-accent-cyan/20 bg-bg-primary shadow-2xl animate-fade-in-up my-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start gap-3 p-5 border-b border-accent-cyan/10">
          <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${dot.cls}`} />
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold font-mono text-text-primary">{job.name}</h2>
            <p className="text-xs font-mono text-text-muted mt-0.5">
              {job.category} · {job.cadence} · <span className={dot.cls.replace("bg-", "text-")}>{job.statusLabel}</span>
            </p>
            {job.goal && <p className="text-xs text-text-secondary mt-1 italic">{job.goal}</p>}
            {job.blocker && <p className="text-xs text-red-400 mt-1">⛔ {job.blocker}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-elevated transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="p-5 space-y-4">
          {/* Qué hace (pedido @joaco: al apretar debe decir qué es cada cual) */}
          <div className="rounded-lg border border-accent-cyan/15 bg-accent-cyan/5 px-3 py-2.5">
            <p className="text-[11px] font-mono text-accent-cyan mb-1 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" /> ¿Qué hace?
            </p>
            {job.description ? (
              <p className="text-[13px] text-text-primary leading-relaxed">{job.description}</p>
            ) : (
              <p className="text-[12px] text-text-muted italic">
                Sin descripción catalogada todavía — contame abajo qué te gustaría
                saber y la agrego (fuente: schedules_descriptions.py).
              </p>
            )}
          </div>
          {loading && (
            <p className="text-xs font-mono text-text-muted flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin" /> cargando flujo…
            </p>
          )}

          {/* Flujo v2 (elección @joaco): Stepper default + Kanban + Grafo */}
          {!loading && flow && job.flowSlug && (
            <FlowViews slug={job.flowSlug} flow={flow} onFlowUpdate={setFlow} />
          )}

          {/* Sin flujo mapeado → DAG sintético (pipeline genérico) */}
          {!loading && !flow && (
            <div>
              <p className="text-[11px] font-mono text-text-muted mb-2">
                {flowError ? `sin flujo (.flow.json) mapeado — ` : ""}pipeline genérico de la automatización:
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="rounded-lg px-2.5 py-1.5 text-[11px] bg-accent-cyan/10 border border-accent-cyan/30">
                  ⏱ Disparo ({job.kind === "loop" ? "loop" : job.keepAlive ? "KeepAlive" : "cron"})
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-accent-purple" />
                <div className="rounded-lg px-2.5 py-1.5 text-[11px] bg-accent-green/10 border border-accent-green/30">
                  ⚙️ {job.name}
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-accent-purple" />
                <div className="rounded-lg px-2.5 py-1.5 text-[11px] bg-bg-elevated border border-accent-cyan/10">
                  📝 eventos / salida
                </div>
              </div>
              {job.kind !== "loop" && (
                <div className="flex flex-wrap items-center gap-1 mt-3 opacity-70">
                  {SYNTH_STAGES.map((st, i) => (
                    <div key={st} className="flex items-center gap-1">
                      <span className="text-[10px] font-mono text-text-muted rounded px-1.5 py-0.5 border border-text-muted/20">
                        {st}
                      </span>
                      {i < SYNTH_STAGES.length - 1 && <span className="text-text-muted/40">›</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Corridas recientes */}
          {job.recentRuns.length > 0 && (
            <div className="pt-2 border-t border-accent-cyan/10">
              <p className="text-[11px] font-mono text-accent-cyan mb-1.5">corridas recientes</p>
              <div className="flex flex-wrap gap-1">
                {job.recentRuns.slice(0, 12).map((r, i) => (
                  <span
                    key={i}
                    title={`${r.ok ? "ok" : "error"}${r.notes ? ` · ${r.notes}` : ""}`}
                    className={`inline-block w-2 h-4 rounded-sm ${r.ok ? "bg-accent-green/70" : "bg-red-500/80"}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Cadencia — verla y cambiarla acá mismo */}
          <div className="pt-2 border-t border-accent-cyan/10">
            <div className="flex items-center gap-2 mb-1.5">
              <p className="text-[11px] font-mono text-accent-cyan">cadencia</p>
              <span className="text-[11px] font-mono text-text-secondary">
                {cadenceHuman ?? job.cadence}
              </span>
              {canEditCadence && (
                <button
                  type="button"
                  onClick={() => setEditingCadence((v) => !v)}
                  className={`flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border transition-colors ${
                    editingCadence
                      ? "border-accent-purple/50 text-accent-purple bg-accent-purple/10"
                      : "border-accent-purple/25 text-accent-purple hover:bg-accent-purple/10"
                  }`}
                >
                  <Pencil className="w-3 h-3" /> cambiar
                </button>
              )}
              {job.kind === "loop" && (
                <span className="text-[10px] font-mono text-text-muted">
                  (loop — se gestiona por cron/launchd propio, no editable acá)
                </span>
              )}
            </div>
            {editingCadence && job.label && (
              <ScheduleEditor
                label={job.label}
                currentHuman={cadenceHuman ?? job.cadence}
                onSaved={(nh) => {
                  setCadenceHuman(nh);
                  setEditingCadence(false);
                  onChanged?.();
                }}
                onClose={() => setEditingCadence(false)}
              />
            )}
          </div>

          {/* Comentario / mejora → va al sistema de Ideas para triage */}
          <div className="pt-2 border-t border-accent-cyan/10">
            <p className="text-[11px] font-mono text-accent-cyan mb-1.5 flex items-center gap-1.5">
              <MessageSquarePlus className="w-3.5 h-3.5" /> comentario / mejora
            </p>
            <div className="flex gap-2">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void sendComment();
                  }
                }}
                placeholder="ej: quiero que esto también me avise por Discord / corre muy seguido…"
                className="flex-1 bg-black/30 border border-accent-cyan/20 rounded px-2.5 py-1.5 text-[12px] text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:border-accent-cyan/50"
              />
              <button
                type="button"
                onClick={() => void sendComment()}
                disabled={!comment.trim() || commentState === "sending"}
                className="text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-green/30 text-accent-green hover:bg-accent-green/10 disabled:opacity-40 shrink-0"
              >
                {commentState === "sending" ? "enviando…" : "enviar"}
              </button>
            </div>
            {commentState === "sent" && !assistantReply && (
              <p className="text-[10px] font-mono text-accent-green mt-1">
                ✅ feedback capturado — el asistente está pensando la respuesta…
              </p>
            )}
            {assistantReply && (
              <div className="mt-2 flex gap-2 items-start">
                <div className="w-5 h-5 rounded-full shrink-0 mt-0.5"
                  style={{ background: "radial-gradient(circle at 35% 30%, #4fd6ff, #00d4ff 60%, #0077a3)" }} />
                <div className="flex-1 rounded-lg border border-accent-cyan/15 bg-accent-cyan/5 px-3 py-2">
                  <p className="text-[12px] text-text-primary leading-relaxed whitespace-pre-wrap">{assistantReply}</p>
                  <p className="text-[9px] font-mono text-text-muted mt-1">
                    ✅ feedback capturado · la respuesta viene del hook askAssistant del adapter
                  </p>
                </div>
              </div>
            )}
            {commentState === "error" && (
              <p className="text-[10px] font-mono text-red-400 mt-1">
                no se pudo guardar (¿bridge caído?) — probá de nuevo
              </p>
            )}
          </div>

          {/* Meta */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-mono text-text-muted pt-1">
            {job.label && <span>label: {job.label}</span>}
            {job.nextIso && <span className="text-accent-cyan/80">próx: {formatNextTrigger(job.nextIso)}</span>}
            {job.project && <span>proyecto: {job.project}</span>}
            {job.domain && <span>dominio: {job.domain}</span>}
          </div>
        </div>

        {/* Controles (sólo launchd) */}
        {isLaunchd && (
          <div className="flex items-center gap-2 p-4 border-t border-accent-cyan/10 bg-bg-card/40">
            <button
              type="button"
              onClick={onRun}
              disabled={busy !== null}
              className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-green/30 text-accent-green hover:bg-accent-green/10 disabled:opacity-40"
            >
              {busy === "run" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Correr ahora
            </button>
            <button
              type="button"
              onClick={onOpenLogs}
              className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border border-accent-cyan/20 text-accent-cyan hover:bg-accent-cyan/10"
            >
              <ScrollText className="w-3.5 h-3.5" /> Logs
            </button>
            <button
              type="button"
              onClick={onToggle}
              disabled={busy !== null || (isProtected && enabled)}
              className={`flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-lg border ${
                enabled
                  ? "border-accent-green/30 text-accent-green hover:bg-red-500/10 hover:text-red-400"
                  : "border-text-muted/30 text-text-muted hover:bg-accent-green/10 hover:text-accent-green"
              } disabled:opacity-40`}
            >
              {isProtected && enabled ? <Lock className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
              {enabled ? "Apagar" : "Encender"}
            </button>
            {flash && <span className="text-[11px] font-mono text-accent-cyan ml-auto">{flash}</span>}
          </div>
        )}

        {/* Visor de logs */}
        {logsOpen && (
          <div className="px-4 pb-4">
            {logs ? (
              logs.lines.length ? (
                <pre className="max-h-56 overflow-auto rounded bg-black/50 p-2 text-[10px] leading-relaxed text-text-secondary whitespace-pre-wrap">
                  {logs.lines.join("\n")}
                </pre>
              ) : (
                <p className="text-[10px] font-mono text-text-muted italic">{logs.note ?? "sin líneas"}</p>
              )
            ) : (
              <p className="text-[10px] font-mono text-text-muted flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" /> cargando logs…
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
