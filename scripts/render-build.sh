#!/usr/bin/env bash
# ============================================================
# Impacto Pro · Render builder
# ------------------------------------------------------------
# Build command reprodutível para hospedar no Render.
#
#   Render Blueprint (render.yaml) → buildCommand:
#       bash scripts/render-build.sh
#
#   Render Dashboard → Build Command:
#       bash scripts/render-build.sh
#
# Fluxo:
#   1. valida versão do Node (>= 22, conforme package.json/README)
#   2. instala dependências de forma reprodutível (npm ci + lockfile)
#   3. roda a suíte de testes do motor de sinais (BB20 + MA14)
#   4. gera o build estático de produção (Vite) em ./dist
#   5. verifica que dist/index.html foi gerado
#
# Variáveis:
#   RENDER_SKIP_TESTS=1   pula a etapa de testes (não recomendado)
#
# Variáveis VITE_* são lidas pelo Vite em tempo de build e EMBUTIDAS no
# bundle estático. Defina-as no Render ANTES do build.
#
# Base44 (só persistência): VITE_BASE44_APP_ID, VITE_BASE44_SERVER_URL. Sem Telegram.
#   Sem VITE_BASE44_APP_ID o app roda em "modo local" (localStorage).
#
# IA gratuita GROQ (substitui Base44 InvokeLLM + signal_bot):
#   VITE_GROQ_MODEL        (default llama-3.3-70b-versatile)
#   VITE_GROQ_PROXY_URL    RECOMENDADO em produção (proxy server-side groq-proxy/;
#                          a chave real fica no servidor, não no browser)
#   VITE_GROQ_API_KEY      DEV-only; NUNCA em produção (SPA expõe VITE_*!).
#                          Chave grátis em https://console.groq.com/keys
# Sem VITE_GROQ_PROXY_URL nem VITE_GROQ_API_KEY, os recursos de IA ficam
# indisponíveis (app segue funcionando com o motor BB+MA14 local).
# ============================================================

set -euo pipefail

REQUIRED_NODE_MAJOR=22
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

log() { printf '\n[render-build] %s\n' "$*"; }
err() { printf '\n[render-build] ERRO: %s\n' "$*" >&2; }

# ── 1. Versão do Node ───────────────────────────────────────
if ! command -v node >/dev/null 2>&1; then
  err "Node.js não encontrado. O app requer Node >= ${REQUIRED_NODE_MAJOR}."
  exit 1
fi

node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$node_major" -lt "$REQUIRED_NODE_MAJOR" ]; then
  err "Node >= ${REQUIRED_NODE_MAJOR} necessário; encontrado $(node -v). Defina NODE_VERSION=${REQUIRED_NODE_MAJOR} no Render."
  exit 1
fi
log "Node $(node -v) · npm $(npm -v)"

# ── 2. Dependências (reprodutível) ──────────────────────────
if [ -f package-lock.json ]; then
  log "npm ci (lockfile reprodutível)…"
  npm ci --no-audit --no-fund
else
  err "package-lock.json ausente — usando npm install (build não 100% reprodutível)."
  npm install --no-audit --no-fund
fi

# ── 3. Testes ───────────────────────────────────────────────
if [ "${RENDER_SKIP_TESTS:-0}" != "1" ]; then
  log "Rodando testes (npm test)…"
  npm test
else
  log "RENDER_SKIP_TESTS=1 — pulando testes."
fi

# ── 4. Build de produção ────────────────────────────────────
log "Gerando build estático (npm run build → ./dist)…"
npm run build

# ── 5. Sanity check do artefato ─────────────────────────────
if [ ! -f dist/index.html ]; then
  err "dist/index.html não encontrado após o build."
  exit 1
fi

log "OK — ./dist pronto para publicar."
log "Render Static Site: staticPublishPath=./dist + rewrite /* → /index.html"
