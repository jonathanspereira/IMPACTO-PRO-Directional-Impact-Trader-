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
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();
const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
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

function extractGeminiText(data) {
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  return steps
    .filter((step) => step?.type === 'model_output')
    .flatMap((step) => Array.isArray(step.content) ? step.content : [])
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

async function callGeminiFallback(payload) {
  if (!GEMINI_API_KEY) return null;
  const messages = Array.isArray(payload?.messages) ? payload.messages : [];
  const input = messages.map((message) => {
    const role = message?.role === 'assistant' ? 'Assistente' : message?.role === 'system' ? 'Instruções' : 'Usuário';
    return `${role}: ${typeof message?.content === 'string' ? message.content : JSON.stringify(message?.content ?? '')}`;
  }).join('\n\n');
  const response = await fetch(GEMINI_INTERACTIONS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
    body: JSON.stringify({
      model: GEMINI_MODEL,
      input,
      ...(payload?.response_format ? { response_format: payload.response_format } : {}),
    }),
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = null; }
  if (!response.ok) {
    const detail = data?.error?.message || raw.slice(0, 300) || `Gemini HTTP ${response.status}`;
    const error = new Error(detail);
    error.status = response.status;
    throw error;
  }
  const content = extractGeminiText(data);
  if (!content) throw new Error('Gemini respondeu sem conteúdo de texto.');
  return content;
}

async function sendGeminiFallback(res, payload, groqStatus) {
  try {
    const content = await callGeminiFallback(payload);
    if (content === null) return false;
    return send(res, 200, {
      id: 'gemini-fallback',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      provider: 'gemini',
      fallback: true,
      groqStatus,
    });
  } catch (error) {
    return send(res, 502, {
      error: { message: `Groq indisponível e o fallback Gemini falhou: ${error.message}` },
      provider: 'gemini',
      fallback: true,
      groqStatus,
    });
  }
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
  return true;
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
    return send(res, 200, { ok: true, service: 'groq-proxy', groqConfigured: Boolean(GROQ_API_KEY), geminiFallbackConfigured: Boolean(GEMINI_API_KEY), geminiModel: GEMINI_MODEL });
  }

  const isChat = req.method === 'POST' && (url === '/v1/chat/completions' || url === '/chat/completions');
  if (!isChat) return send(res, 404, { error: { message: 'not found' } });

  const groqIsCoolingDown = groqBlockedUntil > Date.now();

  let payload;
  try {
    const raw = await readBody(req);
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    return send(res, 400, { error: { message: 'JSON inválido no corpo.' } });
  }

  if (!GROQ_API_KEY) {
    const fallbackSent = await sendGeminiFallback(res, payload, 'groq_not_configured');
    if (fallbackSent) return;
    return send(res, 500, { error: { message: 'GROQ_API_KEY não configurada e fallback Gemini indisponível.' } });
  }

  // O proxy tenta Groq primeiro; Gemini entra automaticamente se Groq estiver em cooldown,
  // retornar erro HTTP ou falhar por rede. As duas chaves permanecem somente no servidor.
  if (groqIsCoolingDown) {
    const fallbackSent = await sendGeminiFallback(res, payload, 429);
    if (fallbackSent) return;
    const retryAfterSeconds = Math.ceil((groqBlockedUntil - Date.now()) / 1000);
    res.setHeader('Retry-After', String(retryAfterSeconds));
    return send(res, 429, {
      error: { message: 'Limite da Groq atingido e fallback Gemini não configurado.' },
      retryAfterSeconds,
      retryAt: new Date(groqBlockedUntil).toISOString(),
      rateLimited: true,
    });
  }

  // O modelo definido no servidor é sempre o autoritativo.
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
    if (upstream.status === 429) groqBlockedUntil = Date.now() + getRetryAfterMs(upstream);
    if (!upstream.ok) {
      const fallbackSent = await sendGeminiFallback(res, payload, upstream.status);
      if (fallbackSent) return;
    }
    cors(res);
    res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(text);
  } catch (err) {
    const fallbackSent = await sendGeminiFallback(res, payload, 'network_error');
    if (fallbackSent) return;
    return send(res, 502, { error: { message: `Falha ao contatar a Groq: ${err.message}` } });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[groq-proxy] ouvindo em 0.0.0.0:${PORT} → ${GROQ_BASE_URL} (model=${GROQ_MODEL}, key=${GROQ_API_KEY ? 'set' : 'MISSING'})`);
});
