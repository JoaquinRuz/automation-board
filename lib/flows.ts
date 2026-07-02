// Types para tarjetas de flujo (.flow.json). El bridge expone
// /flows (lista) y /flows/{process} (uno + PATCH del flujo completo).

export type FlowActor = "external" | "human" | "agent" | "system";
export type FlowStatus = "todo" | "doing" | "done" | "blocked" | "skipped";

export interface FlowStep {
  step: number | string;
  title: string;
  actor: FlowActor;
  owner?: string;
  status: FlowStatus;
  updated?: string;
  notes?: string;
}

export interface Flow {
  process: string;     // slug, ej "wf044-cita-calendario"
  title: string;
  description?: string;
  steps: FlowStep[];
  updated?: string;
}

export interface FlowsResponse {
  flows: Flow[];
  count: number;
  actors: FlowActor[];
  statuses: FlowStatus[];
}

// ---- Visuales (centralizado para que FlowCard y FlowDetail coincidan) ----

export const ACTOR_META: Record<FlowActor, { label: string; dot: string; tint: string; chip: string; emoji: string }> = {
  external: {
    label: "external",
    dot: "#c084fc",
    tint: "rgba(192, 132, 252, 0.12)",
    chip: "rgba(192, 132, 252, 0.18)",
    emoji: "🟣",
  },
  human: {
    label: "human",
    dot: "#fb923c",
    tint: "rgba(251, 146, 60, 0.12)",
    chip: "rgba(251, 146, 60, 0.18)",
    emoji: "🟠",
  },
  agent: {
    label: "agent",
    dot: "#34d399",
    tint: "rgba(52, 211, 153, 0.12)",
    chip: "rgba(52, 211, 153, 0.18)",
    emoji: "🟢",
  },
  system: {
    label: "system",
    dot: "#60a5fa",
    tint: "rgba(96, 165, 250, 0.12)",
    chip: "rgba(96, 165, 250, 0.18)",
    emoji: "🔵",
  },
};

export const STATUS_META: Record<FlowStatus, { label: string; color: string; bg: string; border: string }> = {
  todo:    { label: "todo",    color: "#9ca3af", bg: "rgba(156, 163, 175, 0.12)", border: "rgba(156, 163, 175, 0.30)" },
  doing:   { label: "doing",   color: "#06b6d4", bg: "rgba(6, 182, 212, 0.14)",   border: "rgba(6, 182, 212, 0.40)" },
  done:    { label: "done",    color: "#22c55e", bg: "rgba(34, 197, 94, 0.12)",   border: "rgba(34, 197, 94, 0.35)" },
  blocked: { label: "blocked", color: "#ef4444", bg: "rgba(239, 68, 68, 0.16)",   border: "rgba(239, 68, 68, 0.55)" },
  skipped: { label: "skipped", color: "#6b7280", bg: "rgba(107, 114, 128, 0.10)", border: "rgba(107, 114, 128, 0.25)" },
};

export const ACTORS_ALL: FlowActor[] = ["external", "human", "agent", "system"];
export const STATUSES_ALL: FlowStatus[] = ["todo", "doing", "done", "blocked", "skipped"];
