# ============================================================
# Impacto Pro — Dockerfile (multi-stage)
# Stage 1 → build  : instala deps e compila com Vite
# Stage 2 → serve  : serve o static build com Nginx (alpine)
# ============================================================

# ── Stage 1: build ──────────────────────────────────────────
FROM node:22-alpine AS builder

# Metadados
LABEL maintainer="Impacto Pro" \
      description="Directional Impact Trader — Vite build"

# Diretório de trabalho
WORKDIR /app

# Instala dependências (copia package*.json primeiro para cache de layers)
COPY package.json package-lock.json ./
RUN npm ci --frozen-lockfile --ignore-scripts

# Copia todo o código-fonte
COPY . .

# Variáveis de build (sobreponíveis via --build-arg)
ARG VITE_BASE44_APP_ID=""
ARG VITE_BASE44_SERVER_URL=""
ENV VITE_BASE44_APP_ID=$VITE_BASE44_APP_ID
ENV VITE_BASE44_SERVER_URL=$VITE_BASE44_SERVER_URL
# IA gratuita Groq (VITE_* embutidas no build). PRODUÇÃO: VITE_GROQ_PROXY_URL (proxy server-side).
ARG VITE_GROQ_PROXY_URL=""
ARG VITE_GROQ_MODEL="llama-3.3-70b-versatile"
ARG VITE_GROQ_API_KEY=""
ENV VITE_GROQ_PROXY_URL=$VITE_GROQ_PROXY_URL
ENV VITE_GROQ_MODEL=$VITE_GROQ_MODEL
ENV VITE_GROQ_API_KEY=$VITE_GROQ_API_KEY
# Provider IA app: groq (default) | gemini
ARG VITE_AI_PROVIDER=""
ENV VITE_AI_PROVIDER=$VITE_AI_PROVIDER
ARG VITE_GEMINI_API_KEY=""
ARG VITE_GEMINI_MODEL="gemini-2.5-flash"
ARG VITE_GEMINI_PROXY_URL=""
ENV VITE_GEMINI_API_KEY=$VITE_GEMINI_API_KEY
ENV VITE_GEMINI_MODEL=$VITE_GEMINI_MODEL
ENV VITE_GEMINI_PROXY_URL=$VITE_GEMINI_PROXY_URL
# GLOBAL MARKET INTELLIGENCE AI — URL backend (embutida no build; sem chave).
ARG VITE_ECONOMIC_INTELLIGENCE_URL=""
ENV VITE_ECONOMIC_INTELLIGENCE_URL=$VITE_ECONOMIC_INTELLIGENCE_URL

# Compila para produção
RUN npm run build

# ── Stage 2: serve ──────────────────────────────────────────
FROM nginx:1.27-alpine AS production

LABEL maintainer="Impacto Pro" \
      description="Directional Impact Trader — Nginx static server"

# Remove a configuração padrão do Nginx e adiciona a customizada
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/impacto-pro.conf

# Copia o build gerado na stage anterior
COPY --from=builder /app/dist /usr/share/nginx/html

# Usuário não-root para segurança
RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && chown -R appuser:appgroup /usr/share/nginx/html \
    && chown -R appuser:appgroup /var/cache/nginx \
    && chown -R appuser:appgroup /var/log/nginx \
    && touch /var/run/nginx.pid \
    && chown appuser:appgroup /var/run/nginx.pid

USER appuser

EXPOSE 80

# Health-check: verifica se o servidor está respondendo
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://localhost:80/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
