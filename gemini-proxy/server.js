// ============================================================
// Gemini Proxy (server-side) — mantém GEMINI_API_KEY fora do frontend.
// Node >=18, sem dependências.
//   POST /models/:model:generateContent
//   POST /v1beta/models/:model:generateContent
//   → https://generativelanguage.googleapis.com/v1beta/models/:model:generateContent
//   header X-goog-api-key injetado no servidor.
// Env: GEMINI_API_KEY, GEMINI_BASE_URL, CORS_ORIGIN, PORT (Render injeta).
// ============================================================
'use strict';
const http = require('http');

const PORT = Number(process.env.PORT || 10000);
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 30;
const rateBuckets = new Map();
const BASE = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const MAX_BODY = 4 * 1024 * 1024;

function cors(res) { res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN); res.setHeader('Access-Control-Allow-Methods', 'POST,GET,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); }
function send(res, status, obj) { const body = typeof obj === 'string' ? obj : JSON.stringify(obj); cors(res); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(body); }
function readBody(req) { return new Promise((r, j) => { let s = 0; const c = []; req.on('data', (x) => { s += x.length; if (s > MAX_BODY) { j(new Error('too large')); req.destroy(); return; } c.push(x); }); req.on('end', () => r(Buffer.concat(c).toString('utf8'))); req.on('error', j); }); }

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
  const url = (req.url || '').split('?')[0];
  if (req.method === 'GET' && (url === '/health' || url === '/')) return send(res, 200, { ok: true, service: 'gemini-proxy', geminiConfigured: Boolean(GEMINI_API_KEY), model: GEMINI_MODEL });
  if (!GEMINI_API_KEY) return send(res, 500, { error: { message: 'GEMINI_API_KEY não configurada no servidor.' } });

  // /models/X:generateContent ou /v1beta/models/X:generateContent
  const m = url.match(/\/(?:v1beta\/)?models\/([^/:]+):generateContent$/);
  if (req.method === 'POST' && m) {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
    const now = Date.now();
    const bucket = rateBuckets.get(ip) || { start: now, count: 0 };
    if (now - bucket.start >= RATE_WINDOW_MS) { bucket.start = now; bucket.count = 0; }
    bucket.count += 1; rateBuckets.set(ip, bucket);
    if (bucket.count > RATE_LIMIT) return send(res, 429, { error: { message: 'Limite temporário do proxy atingido. Aguarde um minuto.' } });
    let payload;
    try { const raw = await readBody(req); payload = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: { message: 'JSON inválido.' } }); }
    // O cliente não escolhe o modelo: o proxy fixa o modelo configurado no servidor.
    const target = `${BASE}/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
    try {
      const upstream = await fetch(target, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_API_KEY }, body: JSON.stringify(payload) });
      const text = await upstream.text();
      cors(res); res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(text);
    } catch (err) { return send(res, 502, { error: { message: `Falha ao contatar Gemini: ${err.message}` } }); }
    return;
  }
  return send(res, 404, { error: { message: 'not found' } });
});

server.listen(PORT, '0.0.0.0', () => { console.log(`[gemini-proxy] :${PORT} → ${BASE}/v1beta model=${GEMINI_MODEL} key=${GEMINI_API_KEY ? 'set' : 'MISSING'}`); });
