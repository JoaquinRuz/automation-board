"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  ListChecks,
  Columns3,
  Network,
  ExternalLink,
  Plus,
  X,
  Loader2,
  Check,
} from "lucide-react";
import { ReactFlow, Background, Controls, type Node, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ACTOR_META, STATUS_META, type Flow, type FlowActor, type FlowStep, type FlowStatus } from "../lib/flows";

/**
 * FlowViews (elección @joaco 2026-07-02, doc "5 opciones"):
 *   Pasos  → #5 Stepper vertical rico (Linear) — DEFAULT, con "+ insertar paso"
 *   Tablero→ #2 Kanban por estado (Trello-pro) — drag & drop entre columnas
 *   Grafo  → #1 React-Flow (base read-only; edición de conexiones después)
 * Toda edición persiste vía PATCH /api/flows/{slug} (el bridge valida
 * actor/status y guarda el .flow.json real).
 */

type Tab = "pasos" | "tablero" | "grafo";

const STATUS_CYCLE: FlowStatus[] = ["todo", "doing", "done", "blocked"];
const KANBAN_COLS: { key: FlowStatus; label: string }[] = [
  { key: "todo", label: "Por hacer" },
  { key: "doing", label: "Haciendo" },
  { key: "blocked", label: "Bloqueado" },
  { key: "done", label: "Hecho" },
];

interface FlowViewsProps {
  slug: string;
  flow: Flow;
  onFlowUpdate: (f: Flow) => void;
}

export function FlowViews({ slug, flow, onFlowUpdate }: FlowViewsProps) {
  const [tab, setTab] = useState<Tab>("pasos");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const persist = useCallback(
    async (next: Flow) => {
      const prev = flow;
      onFlowUpdate(next); // optimista
      setSaving(true);
      setErr(null);
      try {
        const r = await fetch(`/api/flows/${encodeURIComponent(slug)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          throw new Error(d?.error ?? `HTTP ${r.status}`);
        }
        const d = await r.json().catch(() => null);
        onFlowUpdate((d?.flow ?? d ?? next) as Flow);
      } catch (e) {
        onFlowUpdate(prev); // rollback
        setErr(e instanceof Error ? e.message : "no se pudo guardar");
        window.setTimeout(() => setErr(null), 5000);
      } finally {
        setSaving(false);
      }
    },
    [flow, onFlowUpdate, slug],
  );

  const setStatus = (idx: number, status: FlowStatus) => {
    const steps = flow.steps.map((s, i) => (i === idx ? { ...s, status } : s));
    void persist({ ...flow, steps });
  };

  const cycleStatus = (idx: number) => {
    const cur = flow.steps[idx].status;
    const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(cur) + 1) % STATUS_CYCLE.length];
    setStatus(idx, next);
  };

  const insertStep = (afterIdx: number, title: string, actor: FlowActor) => {
    const step: FlowStep = {
      step: `${flow.steps.length + 1}`,
      title,
      actor,
      status: "todo",
      updated: new Date().toISOString().slice(0, 10),
    };
    const steps = [...flow.steps];
    steps.splice(afterIdx + 1, 0, step);
    void persist({ ...flow, steps: steps.map((s, i) => ({ ...s, step: `${i + 1}` })) });
  };

  const removeStep = (idx: number) => {
    if (!window.confirm(`¿Sacar el paso "${flow.steps[idx].title.slice(0, 50)}…"?`)) return;
    const steps = flow.steps.filter((_, i) => i !== idx).map((s, i) => ({ ...s, step: `${i + 1}` }));
    void persist({ ...flow, steps });
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <p className="text-[11px] font-mono text-accent-cyan shrink-0">FLUJO: {flow.title}</p>
        <span className="flex-1" />
        {saving && (
          <span className="text-[10px] font-mono text-text-muted flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" /> guardando
          </span>
        )}
        {!saving && !err && (
          <span className="text-[10px] font-mono text-accent-green/70 flex items-center gap-1">
            <Check className="w-3 h-3" /> sync
          </span>
        )}
        {err && <span className="text-[10px] font-mono text-red-400">{err}</span>}
      </div>

      {/* Tabs: Pasos (default) · Tablero · Grafo */}
      <div className="inline-flex rounded-lg border border-accent-cyan/15 overflow-hidden text-[10px] font-mono mb-3">
        {(
          [
            ["pasos", "Pasos", ListChecks],
            ["tablero", "Tablero", Columns3],
            ["grafo", "Grafo", Network],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 px-2.5 py-1 transition-colors ${
              tab === k ? "bg-accent-cyan/15 text-accent-cyan" : "text-text-muted hover:bg-bg-elevated/40"
            }`}
          >
            <Icon className="w-3 h-3" />
            {label}
          </button>
        ))}
      </div>

      {tab === "pasos" && (
        <Stepper flow={flow} onCycle={cycleStatus} onInsert={insertStep} onRemove={removeStep} />
      )}
      {tab === "tablero" && <Kanban flow={flow} onSetStatus={setStatus} />}
      {tab === "grafo" && <Graph flow={flow} />}

      <Link
        href={`/flujos/${encodeURIComponent(flow.process)}`}
        className="inline-flex items-center gap-1 text-[10px] font-mono text-accent-cyan hover:underline mt-2"
      >
        abrir en página completa <ExternalLink className="w-2.5 h-2.5" />
      </Link>
    </div>
  );
}

// ── #5 Stepper vertical rico (Linear) — DEFAULT ───────────────────────────

function StatusDot({ status, n }: { status: FlowStatus; n: number }) {
  const map: Record<FlowStatus, { bg: string; bd: string; tx: string; ch: string }> = {
    done: { bg: "#153226", bd: "#5ad6a0", tx: "#5ad6a0", ch: "✓" },
    doing: { bg: "#12303a", bd: "#22d3ee", tx: "#22d3ee", ch: "●" },
    blocked: { bg: "#33290f", bd: "#f5c451", tx: "#f5c451", ch: "⏸" },
    todo: { bg: "#1d222e", bd: "#272d3a", tx: "#9aa3b2", ch: String(n) },
    skipped: { bg: "#1d222e", bd: "#272d3a", tx: "#6b7280", ch: "–" },
  };
  const m = map[status] ?? map.todo;
  return (
    <span
      className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-[11px] shrink-0 z-[1]"
      style={{ background: m.bg, border: `1.5px solid ${m.bd}`, color: m.tx }}
    >
      {m.ch}
    </span>
  );
}

function InsertZone({ onInsert }: { onInsert: (title: string, actor: FlowActor) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [actor, setActor] = useState<FlowActor>("agent");
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ml-10 my-0.5 text-[10px] font-mono text-text-muted/0 hover:text-accent-green border border-dashed border-transparent hover:border-accent-green/40 rounded px-2 py-0.5 transition-all group-hover:text-text-muted"
      >
        + insertar paso acá
      </button>
    );
  }
  return (
    <div className="ml-10 my-1 flex items-center gap-1.5 flex-wrap">
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && title.trim()) {
            onInsert(title.trim(), actor);
            setTitle("");
            setOpen(false);
          }
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="título del paso nuevo…"
        className="flex-1 min-w-[200px] bg-black/30 border border-accent-green/30 rounded px-2 py-1 text-[11px] text-text-primary focus:outline-none"
      />
      <select
        value={actor}
        onChange={(e) => setActor(e.target.value as FlowActor)}
        className="bg-black/30 border border-accent-cyan/20 rounded px-1.5 py-1 text-[10px] font-mono text-text-secondary"
      >
        <option value="agent">🟢 agent</option>
        <option value="system">🔵 system</option>
        <option value="human">🟠 human</option>
        <option value="external">🟣 external</option>
      </select>
      <button
        type="button"
        onClick={() => {
          if (title.trim()) {
            onInsert(title.trim(), actor);
            setTitle("");
            setOpen(false);
          }
        }}
        className="text-[10px] font-mono px-2 py-1 rounded border border-accent-green/30 text-accent-green hover:bg-accent-green/10"
      >
        <Plus className="w-3 h-3" />
      </button>
      <button type="button" onClick={() => setOpen(false)} className="p-1 text-text-muted">
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

function Stepper({
  flow,
  onCycle,
  onInsert,
  onRemove,
}: {
  flow: Flow;
  onCycle: (i: number) => void;
  onInsert: (afterIdx: number, title: string, actor: FlowActor) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <div className="flex flex-col">
      {flow.steps.map((s, i) => {
        const am = ACTOR_META[s.actor];
        const sm = STATUS_META[s.status];
        return (
          <div key={i} className="group">
            <div className="grid grid-cols-[26px_1fr_auto] gap-3 px-1.5 py-2 rounded-lg hover:bg-bg-elevated/40 relative items-start">
              {i < flow.steps.length - 1 && (
                <span className="absolute left-[12px] top-[32px] bottom-[-6px] w-[2px] bg-[#272d3a]" />
              )}
              <StatusDot status={s.status} n={i + 1} />
              <div className="min-w-0">
                <p className="text-[12.5px] text-text-primary leading-snug">
                  <span className="w-2 h-2 rounded-sm inline-block mr-1.5" style={{ background: am.dot }} />
                  {s.title}
                </p>
                <p className="text-[10px] font-mono text-text-muted mt-0.5">
                  {s.owner ? `${s.owner} · ` : ""}
                  {am.label}
                  {s.notes ? ` · ${s.notes}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onCycle(i)}
                  title="Cambiar estado (todo → doing → done → blocked)"
                  className="text-[10px] font-mono px-2 py-0.5 rounded border transition-colors"
                  style={{ color: sm.color, borderColor: sm.border, background: sm.bg }}
                >
                  {sm.label}
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(i)}
                  title="Sacar paso"
                  className="p-0.5 rounded text-text-muted/0 group-hover:text-text-muted hover:!text-red-400"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            <InsertZone onInsert={(t, a) => onInsert(i, t, a)} />
          </div>
        );
      })}
    </div>
  );
}

// ── #2 Kanban por estado (Trello-pro) — drag & drop ───────────────────────

function Kanban({
  flow,
  onSetStatus,
}: {
  flow: Flow;
  onSetStatus: (i: number, s: FlowStatus) => void;
}) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overCol, setOverCol] = useState<FlowStatus | null>(null);
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {KANBAN_COLS.map((col) => {
        const items = flow.steps
          .map((s, i) => ({ s, i }))
          .filter(({ s }) => s.status === col.key || (col.key === "done" && s.status === "skipped"));
        return (
          <div
            key={col.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOverCol(col.key);
            }}
            onDragLeave={() => setOverCol((c) => (c === col.key ? null : c))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIdx !== null) onSetStatus(dragIdx, col.key);
              setDragIdx(null);
              setOverCol(null);
            }}
            className={`rounded-lg border p-2 min-h-[120px] transition-colors ${
              overCol === col.key ? "border-accent-cyan/50 bg-accent-cyan/5" : "border-accent-cyan/10 bg-black/20"
            }`}
          >
            <p className="text-[9.5px] font-mono uppercase tracking-wider text-text-muted mb-2 flex justify-between">
              {col.label} <span>{items.length}</span>
            </p>
            <div className="space-y-1.5">
              {items.map(({ s, i }) => {
                const am = ACTOR_META[s.actor];
                return (
                  <div
                    key={i}
                    draggable
                    onDragStart={() => setDragIdx(i)}
                    onDragEnd={() => setDragIdx(null)}
                    className="rounded-md border border-accent-cyan/10 bg-bg-elevated/60 px-2 py-1.5 cursor-grab active:cursor-grabbing"
                    style={{ borderLeft: `3px solid ${am.dot}` }}
                  >
                    <p className="text-[11px] text-text-primary leading-snug">{s.title}</p>
                    <p className="text-[9px] font-mono text-text-muted mt-0.5">
                      {s.owner ?? am.label}
                      {s.status === "skipped" ? " · skipped" : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── #1 Grafo React-Flow (base read-only; edición después) ─────────────────

function Graph({ flow }: { flow: Flow }) {
  const { nodes, edges } = useMemo(() => {
    const PER_ROW = 3;
    const nodes: Node[] = flow.steps.map((s, i) => {
      const am = ACTOR_META[s.actor];
      const sm = STATUS_META[s.status];
      const row = Math.floor(i / PER_ROW);
      const colIdx = i % PER_ROW;
      const x = (row % 2 === 0 ? colIdx : PER_ROW - 1 - colIdx) * 230;
      return {
        id: `${i}`,
        position: { x, y: row * 110 },
        data: { label: `${i + 1}. ${s.title.slice(0, 60)}` },
        style: {
          background: "#1d222e",
          color: "#e6e9ef",
          border: `1.5px solid ${sm.border}`,
          borderLeft: `4px solid ${am.dot}`,
          borderRadius: 10,
          fontSize: 10.5,
          width: 200,
          padding: 8,
        },
      };
    });
    const edges: Edge[] = flow.steps.slice(0, -1).map((_, i) => ({
      id: `e${i}`,
      source: `${i}`,
      target: `${i + 1}`,
      animated: flow.steps[i + 1]?.status === "doing",
      style: { stroke: "#7c6cff" },
    }));
    return { nodes, edges };
  }, [flow]);

  return (
    <div className="h-[300px] rounded-lg border border-accent-cyan/10 overflow-hidden bg-black/20">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background gap={22} color="#1a2030" />
        <Controls showInteractive={false} />
      </ReactFlow>
      <p className="text-[9px] font-mono text-text-muted px-2 py-1">
        vista base — edición de conexiones/ramas: fase siguiente (como definimos)
      </p>
    </div>
  );
}
