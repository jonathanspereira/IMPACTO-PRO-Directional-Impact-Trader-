# Groq Proxy — Impacto Pro

Proxy **server-side** que mantém `GROQ_API_KEY` **fora do frontend** (a app é SPA estática; `VITE_*` no browser seria público).

- `POST /v1/chat/completions` → encaminha para `https://api.groq.com/openai/v1/chat/completions` com `Authorization: Bearer <GROQ_API_KEY>`.
- `GET /health` → `{ ok, groqConfigured }`.
- CORS configurável (`CORS_ORIGIN`). **Não** repassa o `Authorization` do cliente. `stream` forçado `false`.

## Rodar local
```bash
cd groq-proxy
GROQ_API_KEY=gsk_xxx node server.js     # PORT=10000
```

## No app
```bash
# .env da app (frontend)
VITE_GROQ_PROXY_URL=http://localhost:10000     # SEM VITE_GROQ_API_KEY no browser
```
`groqClient` chama `${VITE_GROQ_PROXY_URL}/v1/chat/completions` sem chave; o proxy injeta a chave.

## Deploy no Render (serviço separado)
**New → Web Service → runtime Node**, root dir `groq-proxy`, build `npm install` (ou nada), start `npm start`.
- Env: `GROQ_API_KEY` (sync:false; **grátis** em https://console.groq.com/keys), `GROQ_MODEL=llama-3.3-70b-versatile`, `CORS_ORIGIN=https://<seu-app>.onrender.com`.
- `healthCheckPath /health`.
- Aponte a app `VITE_GROQ_PROXY_URL=https://<seu-proxy>.onrender.com` e **rebuild** a app.

Chave Groq gratuita: https://console.groq.com/keys · Docs: https://console.groq.com/docs
