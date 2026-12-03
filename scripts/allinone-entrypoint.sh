#!/bin/sh
# All-in-one: Nginx (static app + proxy) + backend Node (economic-intelligence) num só container.
set -e

RENDER_PORT="${PORT:-10000}"
export RENDER_PORT
BACKEND_PORT="${EI_BACKEND_PORT:-8787}"
export BACKEND_PORT

mkdir -p /var/data /var/cache/nginx /run/nginx /var/log/nginx /etc/nginx/http.d /etc/nginx/templates

# backend INTERNO; sobrescreve PORT (Render injeta para o serviço; aqui usamos porta interna)
PORT="$BACKEND_PORT" EI_CORS_ORIGIN="${EI_CORS_ORIGIN:-*}" \
  node /app/economic-intelligence/server.js &
BACKEND_PID=$!

cleanup() { kill "$BACKEND_PID" 2>/dev/null || true; }
trap cleanup INT TERM

# nginx: envsubst só RENDER_PORT/BACKEND_PORT (não toca $uri)
if [ -f /etc/nginx/templates/allinone.conf.template ]; then
  envsubst '${RENDER_PORT} ${BACKEND_PORT}' < /etc/nginx/templates/allinone.conf.template > /etc/nginx/http.d/default.conf
fi

nginx -g 'daemon off;' &
NGINX_PID=$!

# espera backend um pouco; mantém processos; encerra junto
wait "$NGINX_PID"
