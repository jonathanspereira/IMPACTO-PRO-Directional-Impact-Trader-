// ============================================================
// Impacto Pro · Groq Proxy (server-side)
// ------------------------------------------------------------
// Mantém `GROQ_API_KEY` NO SERVIDOR. O frontend (SPA estático)
// chama `${VITE_GROQ_PROXY_URL}/v1/chat/completions` SEM chave;
// este proxy injeta `Authorization: Bearer <GROQ_API_KEY>`.
//
// Node >= 18 (usa fetch global). Sem dependências.
//   PORT (Render injeta; default 10000)
//   GROQ_API_KEY  (obrigatório — grátis em https://console.groq.com/keys)
//   GROQ_MODEL    (default openai/gpt-oss-120b; modelo autoritativo)
//   GROQ_BASE_URL (default https://api.groq.com/openai/v1)
//   CORS_ORIGIN   (default *; restrinja ao domínio do app em produção)
// ============================================================
'use strict';

const http = require('http');

const PORT = Number(process.env.PORT || 10000);
const GROQ_API_KEY = (process.env.GROQ_API_KEY || '').trim();
const GROQ_MODEL = sanitizeModel(process.env.GROQ_MODEL || 'openai/gpt-oss-120b');
const GROQ_BASE_URL = (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '');
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const MAX_BODY = 1 * 1024 * 1024; // 1 MB

// Circuit breaker: evita repetir chamadas enquanto a cota da Groq estiver limitada.
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;
let groqBlockedUntil = 0;

function getRetryAfterMs(upstream) {
  const value = upstream.headers.get('retry-after');
  if (!value) return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 24 * 60 * 60 * 1000);
  const dateMs = Date.parse(value);
  if (Number.isFinite(dateMs)) return Math.max(1000, Math.min(dateMs - Date.now(), 24 * 60 * 60 * 1000));
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

// Modelos Groq de classificação/safeguard exigem "single user message"; não servem para chat.
function isClassificationModel(name) {
  const s = String(name || '').toLowerCase();
  if (!s) return false;
  return s.includes('guard') || s.includes('safeguard') || s.includes('safe-guard') ||
    s.includes('classif') || s.includes('moderation') || s.includes('injection') ||
    s.includes('content-safety') || s.endsWith('-classifier') || /prompt[\\s_-]?attack/.test(s);
}
function sanitizeModel(name) {
  const m = String(name || '').trim();
  return !m || isClassificationModel(m) ? 'openai/gpt-oss-120b' : m;
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
}

function send(res, status, obj) {
  const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
  cors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  // CORS preflight
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }

  const url = (req.url || '').split('?')[0];

  if (req.method === 'GET' && (url === '/health' || url === '/')) {
    return send(res, 200, { ok: true, service: 'groq-proxy', groqConfigured: Boolean(GROQ_API_KEY) });
  }

  const isChat = req.method === 'POST' && (url === '/v1/chat/completions' || url === '/chat/completions');
  if (!isChat) return send(res, 404, { error: { message: 'not found' } });

  if (groqBlockedUntil > Date.now()) {
    const retryAfterSeconds = Math.ceil((groqBlockedUntil - Date.now()) / 1000);
    res.setHeader('Retry-After', String(retryAfterSeconds));
    return send(res, 429, {
      error: { message: 'Limite da Groq temporariamente atingido. O proxy está em pausa para evitar novas tentativas até a liberação do limite.' },
      retryAfterSeconds,
      retryAt: new Date(groqBlockedUntil).toISOString(),
      rateLimited: true,
    });
  }

  if (!GROQ_API_KEY) {
    return send(res, 500, { error: { message: 'GROQ_API_KEY não configurada no servidor do proxy.' } });
  }

  let payload;
  try {
    const raw = await readBody(req);
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    return send(res, 400, { error: { message: 'JSON inválido no corpo.' } });
  }

  // O modelo definido no servidor é sempre o autoritativo.
  // Ignora payload.model enviado pelo navegador para evitar divergência
  // entre VITE_GROQ_MODEL (build do frontend) e GROQ_MODEL (Render).
  // NUNCA repassa modelo de classificação/safeguard (single-user-only).
  payload.model = GROQ_MODEL;
  payload.stream = false;

  try {
    const upstream = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });
    const text = await upstream.text();
    if (upstream.status === 429) {
      groqBlockedUntil = Date.now() + getRetryAfterMs(upstream);
      const retryAfterSeconds = Math.ceil((groqBlockedUntil - Date.now()) / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      cors(res);
      res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': String(retryAfterSeconds) });
      res.end(JSON.stringify({
        error: { message: 'Limite da Groq atingido. O proxy pausou novas chamadas temporariamente para evitar tentativas repetidas.' },
        retryAfterSeconds,
        retryAt: new Date(groqBlockedUntil).toISOString(),
        rateLimited: true,
      }));
      return;
    }
    cors(res);
    res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(text);
  } catch (err) {
    return send(res, 502, { error: { message: `Falha ao contatar a Groq: ${err.message}` } });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[groq-proxy] ouvindo em 0.0.0.0:${PORT} → ${GROQ_BASE_URL} (model=${GROQ_MODEL}, key=${GROQ_API_KEY ? 'set' : 'MISSING'})`);
});
