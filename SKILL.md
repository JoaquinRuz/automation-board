---
name: portar-automation-board
description: Port the automation-board (cron/workflow health dashboard — health grid + 24h timeline + click→flow stepper/kanban/graph + inline cadence editing) into ANY dashboard/stack. Use when asked to "add an automations/cron visualizer", "port the workflows tab", "duplicate the automation board", or "give my dashboard job monitoring". Grounds the target stack first, implements the tiny backend contract for THAT scheduler, wires the adapter, verifies with build + screenshot. Includes multi-tenant data-boundary rules.
---

# Skill: portar automation-board a otro dashboard

Sos un agente al que le pidieron montar el **automation-board** (visualizador de
automatizaciones: grid de salud + timeline 24h + click→flujo + edición de cadencia)
en un dashboard destino. El código YA EXISTE — **reusá, no reescribas**.

Fuente: https://github.com/JoaquinRuz/automation-board (o copia local del repo).

## Regla de oro (frontera de datos / IP)
- **usar-sí / copiar-no**: los COMPONENTES se reusan tal cual; la CONFIG del
  sistema origen (nombres de jobs, descripciones, secrets, endpoints internos)
  NO se copia al destino. Cada entorno ve SOLO sus propios jobs.
- Multi-tenant: si el destino es de una empresa y el origen personal (o
  viceversa), NINGÚN dato cruza. El adapter del destino se escribe desde cero
  con los jobs del destino.
- Secrets del destino en su propio keychain/env — jamás hardcodeados.

## Paso 0 — GROUND FIRST (no toques nada sin esto)
1. Identificá el stack del dashboard destino: ¿Next.js App Router? ¿Tailwind
   v4? ¿React 18+? (Si no es Next/Tailwind, frená y reportá el gap con
   opciones — los componentes asumen eso.)
2. Identificá QUÉ corre del lado destino: launchd / cron / systemd timers /
   k8s CronJobs / colas (BullMQ, Celery beat) / workflows propios. Listalos
   con su fuente de verdad (¿dónde está definido cada job? ¿dónde quedan
   logs/última corrida?).
3. Identificá el backend del dashboard (¿API routes de Next? ¿FastAPI?
   ¿Express?) y CÓMO autentica.
4. Escribí un PLAN corto (destino de archivos, endpoint por endpoint del
   contrato, qué features aplican) y guardalo donde el operador te indique.

## Paso 1 — Backend: implementar el contrato mínimo
Implementá en el backend del DESTINO (leyendo SU scheduler):
- `GET {apiBase}/automations` → `{schedules: ScheduleItem[], loops: Loop[]}`
  (shapes en `lib/types.ts`). **La salud se deriva de CORRIDAS reales**
  (exit codes / eventos / logs), no de la definición. Estados:
  ok · failing · silent (no corrió cuando debía) · never_run · waiting.
- Acciones (las que el scheduler destino permita): run-now, toggle
  (con lista de PROTEGIDOS que devuelven 423), logs, history.
- Opcional (edición): preview/PATCH de schedule con backup + validación +
  rollback; POST/DELETE confirm-gated (428 sin confirm).
- Opcional (flujos): `GET/PATCH /api/flows/{slug}` si el destino tiene
  procesos multi-paso que valga la pena visualizar.
Degradá con honestidad: lo que no exista, que devuelva 404 — el board
oculta esa feature, NUNCA inventes datos.

## Paso 2 — Front: montar los componentes
1. Copiá `components/` y `lib/` del repo a `src/automation-board/` del destino.
2. Importá `styles/theme.css` en el globals (o mapeá los tokens al theme
   del destino si ya tiene diseño propio — los componentes usan
   bg-bg-card / text-text-muted / accent-cyan|green|purple).
3. Creá la página (ej. `/workflows` o `/automations`) que renderice
   `<AutomationsView />` + agregala al nav.
4. Escribí el **adapter del destino** (`setAdapter({...})`): apiBase,
   displayName, protectedLabels, categorize, y si aplican: flowSlugForJob,
   sendFeedback (a SU inbox/issues), askAssistant (a SU asistente).
5. Catálogo de descripciones: cada job del destino con su "¿qué hace?"
   (campo `description` del backend). Un job sin descripción muestra un
   aviso honesto — completalas.

## Paso 3 — VERIFICAR (obligatorio antes de declarar listo)
1. `next build` (o el build del destino) limpio.
2. Screenshot del board con los JOBS REALES del destino (grid + timeline +
   modal abierto). Si no hay backend aún, `?demo=1` muestra el demo
   etiquetado — sirve para validar el montaje visual, NO para cerrar.
3. Probá 1 acción real (run-now de un job inofensivo) end-to-end.
4. Checklist de frontera: grep del código destino buscando strings del
   sistema ORIGEN (nombres de jobs/paths/secrets ajenos) → debe dar vacío.

## Listo cuando
El board vive en el dashboard destino mostrando los jobs REALES del destino
con salud derivada de corridas, al menos run-now+logs funcionando, build
verde, screenshot entregado, y cero datos del sistema origen en el código.
