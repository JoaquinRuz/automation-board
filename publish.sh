#!/bin/bash
# publish.sh — publica automation-board en GitHub (público) con topics SEO.
# Requiere: gh autenticado (gh auth login -h github.com -w). Correr UNA vez.
set -euo pipefail
cd "$(dirname "$0")"

gh repo create automation-board --public --source=. --push \
  --description "Cron & workflow health dashboard for React/Next.js — health grid, 24h timeline, flow stepper/kanban/DAG, natural-language rescheduling. Backend-agnostic. AI-agent-ready (ships SKILL.md)."

gh repo edit JoaquinRuz/automation-board \
  --add-topic cron --add-topic cron-dashboard --add-topic cron-monitoring \
  --add-topic launchd --add-topic job-scheduler --add-topic scheduler-ui \
  --add-topic workflow-visualization --add-topic dag --add-topic react-flow \
  --add-topic nextjs --add-topic react --add-topic tailwindcss \
  --add-topic dashboard --add-topic automation --add-topic monitoring \
  --add-topic self-hosted --add-topic observability --add-topic ai-agents \
  --add-topic claude-code --add-topic admin-panel

echo "✅ publicado: https://github.com/JoaquinRuz/automation-board"
