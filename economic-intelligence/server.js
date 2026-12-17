// ============================================================
// GLOBAL MARKET INTELLIGENCE AI — backend
// Node 22 + node:sqlite + node:http (sem deps externas).
//   PORT (Render injeta; default 8787)
//   EI_DB_PATH  (default ./data/economic-intelligence.db)
//   EI_POLL_INTERVAL_MS (default 120000)
//   EI_CORS_ORIGIN
//   AI_PROVIDER=gemini (padrão), GEMINI_API_KEY + GEMINI_MODEL; Groq é fallback opcional
//   Chaves de provedores: FRED_API_KEY, FINNHUB_API_KEY, TWELVEDATA_API_KEY,
//   ALPHAVANTAGE_API_KEY, TRADINGECONOMICS_API_KEY, BENZINGA_API_KEY,
//   WTO_API_KEY, REUTERS_*, BLOOMBERG_*, FT_*, CNBC_*, MARKETWATCH_*,
//   FXSTREET_*, INVESTING_*, ... (ver GET /api/sources → missing_env)
// Segredos só por env; NUNCA retornados pela API.
// ============================================================
import http from 'node:http';
import { db, query, run, dbPath } from './src/store.js';
import { connectors, listConnectors, getConnector, MARKET_INSTRUMENTS, ALL_INSTRUMENTS } from './src/connectors/index.js';
import { ECONOMIC_INDICATORS } from './src/economicIndicators.js';
import { startScheduler, runSource, testIntegration, testAllIntegrations, recentRuns, events, getAlertPrefs, setAlertPrefs } from './src/scheduler.js';
import { generateMarketReport } from './src/economicIntelligence.js';
import { hasLLM, getAIProvider, getAIModel, llmChat, parseJson } from './src/groq.js';

const PORT = Number(process.env.PORT || 8787);

// Tradução editorial das notícias para pt-BR. Mantém título original no banco
// e guarda a tradução para não consumir tokens novamente em cada atualização.
async function translateNewsToPtBr(items) {
  const pending = items.filter((item) => !item.title_pt_br && item.title);
  if (!pending.length || !hasLLM()) return items;
  try {
    const input = pending.map((item) => ({ id: item.id, title: item.title, summary: item.summary || '' }));
    const answer = await llmChat([
      { role: 'system', content: 'Você é tradutor profissional de notícias financeiras. Traduza fielmente para português do Brasil. Preserve nomes próprios, empresas, tickers, números, moedas, valores, percentuais e sentido financeiro. Não resuma, não acrescente fatos e não altere números. Retorne somente JSON válido no formato {"translations":[{"id":"...","title_pt_br":"...","summary_pt_br":"..."}]}. Se summary estiver vazio, mantenha vazio.' },
      { role: 'user', content: JSON.stringify(input) },
    ], { temperature: 0, maxTokens: 6000, jsonMode: true });
    const parsed = parseJson(answer);
    for (const translated of (parsed?.translations || [])) {
      if (!translated?.id) continue;
      const title = String(translated.title_pt_br || '').trim();
      const summary = String(translated.summary_pt_br || '').trim();
      if (!title) continue;
      run('UPDATE news SET title_pt_br=?, summary_pt_br=? WHERE id=?', [title, summary, translated.id]);
    }
  } catch (error) {
    // A notícia original continua disponível se o provedor de IA estiver indisponível.
    console.warn('[news-translation] tradução pt-BR indisponível:', String(error?.message || error).slice(0, 180));
  }
  const translatedRows = query('SELECT * FROM news WHERE id IN (' + items.map(() => '?').join(',') + ')', items.map((item) => item.id));\n  const byId = new Map(translatedRows.map((row) => [row.id, row]));\n  return items.map((item) => byId.get(item.id) || item);
}

const CORS = process.env.EI_CORS_ORIGIN || '*';

function cors(res) { res.setHeader('Access-Control-Allow-Origin', CORS); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization'); }
function json(res, status, obj) { cors(res); res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }
function readBody(req) { return new Promise((r) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => r(d)); }); }

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = u.pathname.replace(/\/+$/, '') || '/';
  const q = Object.fromEntries(u.searchParams);

  try {
    if (p === '/health') return json(res, 200, { ok: true, service: 'global-market-intelligence-ai', db: dbPath(), llm_ready: hasLLM(), llm_provider: getAIProvider(), llm_model: getAIModel(), sources: connectors.length });

    // SSE — atualização contínua
    if (p === '/events') {
      cors(res); res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
      const onAlert = (a) => res.write(`event: alert\ndata: ${JSON.stringify(a)}\n\n`);
      events.on('alert', onAlert);
      req.on('close', () => events.off('alert', onAlert));
      return;
    }

    // Fontes / Gerenciamento das Fontes e APIs
    if (p === '/api/sources' && req.method === 'GET') return json(res, 200, { sources: listConnectors() });
    if (p === '/api/sources/test-all' && req.method === 'POST') return json(res, 200, { results: await testAllIntegrations() });
    let m;
    if ((m = p.match(/^\/api\/sources\/([^/]+)$/)) && req.method === 'GET') { const c = getConnector(m[1]); return c ? json(res, 200, c.publicStatus()) : json(res, 404, { error: 'unknown source' }); }
    if ((m = p.match(/^\/api\/sources\/([^/]+)\/test$/)) && req.method === 'POST') { try { return json(res, 200, await testIntegration(m[1])); } catch (e) { return json(res, 404, { error: String(e.message || e) }); } }
    // Campo SEGURO de configuração de credencial: define env SÓ em memória no backend;
    // NUNCA persiste em disco/repo, NUNCA retorna o valor, NUNCA expõe no frontend.
    if ((m = p.match(/^\/api\/sources\/([^/]+)\/credentials$/)) && req.method === 'POST') {
      const c = getConnector(m[1]); if (!c) return json(res, 404, { error: 'unknown source' });
      const body = JSON.parse((await readBody(req)) || '{}');
      const allowed = new Set(c.auth?.env || []);
      const set = [];
      for (const [k, v] of Object.entries(body || {})) {
        if (!allowed.has(k)) continue;           // só envs declaradas pelo conector
        if (v == null || v === '') continue;
        process.env[k] = String(v);              // runtime; não gravado em disco
        set.push(k);                             // devolve NOMES, nunca valores
      }
      return json(res, 200, { id: c.id, set, note: 'credencial em memória no backend; prefira env segura; não persistida; não exposta', public: c.publicStatus() });
    }
    // config não-secreta
    if ((m = p.match(/^\/api\/sources\/([^/]+)\/config$/)) && req.method === 'GET') { const c = getConnector(m[1]); return c ? json(res, 200, c.publicStatus()) : json(res, 404, { error: 'unknown' }); }
    if ((m = p.match(/^\/api\/run\/([^/]+)$/)) && req.method === 'POST') return json(res, 200, await runSource(m[1]));

    // Diagnóstico
    if (p === '/api/diagnostics') {
      const sources = listConnectors();
      return json(res, 200, {
        service: 'global-market-intelligence-ai',
        db: dbPath(),
        llm_ready: hasLLM(), llm_provider: getAIProvider(), llm_model: getAIModel(),
        counts: {
          sources: sources.length,
          connected: sources.filter((s) => s.status === 'connected').length,
          needs_credentials: sources.filter((s) => s.status === 'needs_credentials' || (s.auth_required && !s.credentials_present)).length,
          unlicensed: sources.filter((s) => s.status === 'unlicensed').length,
          news: query('SELECT COUNT(*) c FROM news')[0].c,
          indicators: query('SELECT COUNT(*) c FROM indicators')[0].c,
          quotes: query('SELECT COUNT(*) c FROM market_quotes')[0].c,
          alerts: query('SELECT COUNT(*) c FROM alerts')[0].c,
          runs: query('SELECT COUNT(*) c FROM collection_runs')[0].c,
        },
        recent_runs: recentRuns(20),
        sources,
      });
    }
    if (p === '/api/runs') return json(res, 200, { runs: recentRuns(Number(q.limit || 100)) });

    // CENTRAL GLOBAL DE NOTÍCIAS (mais recente → mais antiga; sem duplicadas por id)
    if (p === '/api/news') {
      const limit = Math.min(Number(q.limit || 100), 500);
      const where = []; const params = [];
      if (q.country) { where.push('country=?'); params.push(q.country); }
      if (q.source) { where.push('source=?'); params.push(q.source); }
      const sql = `SELECT * FROM news ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY COALESCE(published_at, fetched_at) DESC LIMIT ?`;
      const rows = query(sql, [...params, limit]);
      const localized = await translateNewsToPtBr(rows);
      return json(res, 200, { news: localized });
    }
    if (p === '/api/history/news') return json(res, 200, { news: query('SELECT * FROM news ORDER BY fetched_at DESC LIMIT ?', [Math.min(Number(q.limit || 500), 2000)]) });
    if (p === '/api/central-bank') return json(res, 200, { decisions: query('SELECT * FROM central_bank_decisions ORDER BY COALESCE(published_at, fetched_at) DESC LIMIT ?', [Math.min(Number(q.limit || 100), 500)]) });
    if (p === '/api/indicators') return json(res, 200, { indicators: query('SELECT * FROM indicators ORDER BY event_time DESC LIMIT ?', [Math.min(Number(q.limit || 100), 500)]), monitored: ECONOMIC_INDICATORS });
    if (p === '/api/events-economic') return json(res, 200, { events: query('SELECT * FROM economic_events ORDER BY event_time DESC LIMIT ?', [Math.min(Number(q.limit || 100), 500)]) });

    // Monitoramento das bolsas / Forex / juros / commodities / volatilidade
    if (p === '/api/markets/instruments') return json(res, 200, { instruments: MARKET_INSTRUMENTS, all: ALL_INSTRUMENTS });
    if (p === '/api/markets') return json(res, 200, { quotes: query('SELECT * FROM market_quotes ORDER BY as_of DESC LIMIT ?', [Math.min(Number(q.limit || 200), 1000)]) });

    // Análises da IA
    if (p === '/api/analyses') return json(res, 200, { analyses: query('SELECT * FROM analyses ORDER BY created_at DESC LIMIT ?', [Math.min(Number(q.limit || 100), 500)]) });

    // Alertas inteligentes
    if (p === '/api/alerts') {
      const conds = []; const params = [];
      if (q.unread) conds.push('read=0');
      if (q.country) { conds.push('country=?'); params.push(q.country); }
      if (q.currency) { conds.push('currency=?'); params.push(q.currency); }
      if (q.asset) { conds.push('asset=?'); params.push(q.asset); }
      if (q.type) { conds.push('type=?'); params.push(q.type); }
      if (q.severity) { conds.push('severity=?'); params.push(q.severity); }
      const sql = `SELECT * FROM alerts ${conds.length ? 'WHERE ' + conds.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?`;
      return json(res, 200, { alerts: query(sql, [...params, Math.min(Number(q.limit || 100), 500)]) });
    }
    if (p === '/api/alerts/preferences' && req.method === 'GET') return json(res, 200, getAlertPrefs());
    if (p === '/api/alerts/preferences' && req.method === 'POST') { const body = JSON.parse((await readBody(req)) || '{}'); return json(res, 200, setAlertPrefs(body)); }
    if ((m = p.match(/^\/api\/alerts\/([^/]+)\/read$/)) && req.method === 'POST') { run('UPDATE alerts SET read=1 WHERE id=?', [m[1]]); return json(res, 200, { ok: true }); }

    // Relatório automático de mercado
    if (p === '/api/report') {
      const news = query('SELECT * FROM news ORDER BY COALESCE(published_at, fetched_at) DESC LIMIT 60');
      const indicators = query('SELECT * FROM indicators ORDER BY event_time DESC LIMIT 40');
      const quotes = query('SELECT * FROM market_quotes ORDER BY as_of DESC LIMIT 40');
      const decisions = query('SELECT * FROM central_bank_decisions ORDER BY COALESCE(published_at, fetched_at) DESC LIMIT 20');
      return json(res, 200, await generateMarketReport({ news, indicators, quotes, decisions, since: q.since || null }));
    }

    // ingestão manual (dados reais fornecidos; nunca inventados)
    if (p === '/api/ingest' && req.method === 'POST') { const body = JSON.parse((await readBody(req)) || '{}'); const { ingest } = await import('./src/scheduler.js'); return json(res, 200, ingest(body.source || 'manual', body.items || [])); }

    return json(res, 404, { error: 'not found', path: p });
  } catch (err) {
    return json(res, 500, { error: String(err?.message || err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[global-market-intelligence-ai] http://0.0.0.0:${PORT} db=${dbPath()} llm=${getAIProvider()}:${hasLLM() ? 'on' : 'off'}`);
  startScheduler();
});
