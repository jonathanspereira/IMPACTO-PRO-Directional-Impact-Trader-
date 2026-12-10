// Tarefas automáticas de coleta + monitoramento + alertas + logs.
import { db, upsert, query, run, logRun, cacheGet, cacheSet } from './store.js';
import { connectors } from './connectors/index.js';
import { dedupeNews, newsId } from './dedupe.js';
import { analyzeNews } from './economicIntelligence.js';

const running = new Map();

export async function runSource(sourceId, { limit = 50 } = {}) {
  const conn = connectors.find((c) => c.id === sourceId);
  if (!conn) throw new Error(`unknown source ${sourceId}`);
  if (running.get(sourceId)) return { skipped: 'already_running' };
  running.set(sourceId, true);
  const startedAt = new Date().toISOString();
  try {
    const items = await conn.collect({ limit });
    const res = ingest(sourceId, items);
    logRun(sourceId, startedAt, { ok: true, count: res.count });
    // 'connected' SÓ com dados reais recebidos nesta coleta.
    if (res.count > 0) { conn._status = 'connected'; conn._lastError = null; }
    else if (conn._status === 'connected') { conn._status = 'unavailable'; conn._lastError = 'API respondeu, mas não retornou registros normalizados para persistência.'; }
    persistSource(conn);
    return { ok: true, count: res.count };
  } catch (err) {
    const code = err?.code || 'error';
    logRun(sourceId, startedAt, { ok: false, count: 0, error: String(err?.message || err) });
    conn._status = code === 'needs_credentials' ? 'needs_credentials' : code === 'unlicensed' ? 'unlicensed' : 'error';
    conn._lastError = String(err?.message || err);
    persistSource(conn);
    return { ok: false, code, error: String(err?.message || err) };
  } finally { running.set(sourceId, false); }
}

function persistSource(conn) {
  upsert('sources', conn.id, {
    name: conn.name, kind: conn.kind, status: conn._status,
    last_test: conn._lastTest ? JSON.stringify(conn._lastTest) : null,
    last_error: conn._lastError ? String(conn._lastError).slice(0, 300) : null,
    last_fetch_at: conn._lastFetchAt || null, last_count: conn._lastCount || 0, updated_at: new Date().toISOString(),
  });
}

export function ingest(sourceId, items) {
  let count = 0;
  const fetchedAt = new Date().toISOString();
  for (const raw of items) {
    if (raw.type === 'indicator') {
      const id = raw.id || `${sourceId}_${raw.indicator}_${raw.reference_period || raw.event_time || 'latest'}`;
      upsert('indicators', id, { indicator: raw.indicator || raw.title || null, country: raw.country || null, currency: raw.currency || null, source: raw.source || sourceId, source_name: raw.source_name || null, previous: raw.previous ?? null, forecast: raw.forecast ?? null, actual: raw.actual ?? null, unit: raw.unit || null, reference_period: raw.reference_period || null, event_time: raw.event_time || null, impact_expected: raw.impact_expected || null, published_at: raw.published_at || null, fetched_at: raw.fetched_at || fetchedAt, last_update: fetchedAt, validation_status: raw.validation_status || 'unconfirmed', raw: JSON.stringify(raw) });
      count++;
      continue;
    }
    if (raw.type === 'market_quote') {
      const price = Number(raw.price);
      if (!Number.isFinite(price) || price <= 0 || !raw.symbol) continue;
      upsert('market_quotes', raw.id || `${sourceId}_${raw.symbol}`, { symbol: raw.symbol, name: raw.name || raw.symbol, region: raw.region || null, country: raw.country || null, currency_pair: raw.currency_pair || null, price, change: Number.isFinite(Number(raw.change)) ? Number(raw.change) : null, change_pct: Number.isFinite(Number(raw.change_pct)) ? Number(raw.change_pct) : null, source: raw.source || sourceId, as_of: raw.as_of || null, fetched_at: fetchedAt, validation_status: raw.validation_status || 'unconfirmed' });
      count++;
      continue;
    }
    if (raw.type === 'economic_event') {
      if (!raw.title) continue;
      upsert('economic_events', raw.id || `${sourceId}_${raw.title}_${raw.event_time || ''}`, { title: raw.title, country: raw.country || null, currency: raw.currency || null, event_time: raw.event_time || null, impact_expected: raw.impact_expected || null, previous: raw.previous || null, forecast: raw.forecast || null, actual: raw.actual || null, source: raw.source || sourceId, fetched_at: fetchedAt });
      count++;
      continue;
    }
    if (raw.type === 'news' || raw.type === 'central_bank_release') {
      const it = { ...raw, source: raw.source || sourceId, fetched_at: raw.fetched_at || fetchedAt };
      const id = newsId(it);
      upsert('news', id, {
        source: it.source, source_name: it.source_name || null, provider: it.provider || null, source_url: it.source_url || it.link || null,
        title: it.title || null, summary: it.summary || null, link: it.link || null, country: it.country || null,
        institution: it.institution || it.source_name || null, currency: it.currency || null,
        published_at: it.published_at || null, fetched_at: it.fetched_at, last_update: fetchedAt,
        validation_status: it.validation_status || 'unconfirmed', raw: JSON.stringify(raw),
      });
      // alerta: notícia de alto impacto / decisão BC — processa IA async
      maybeProcessNews(id, it);
      if (raw.type === 'central_bank_release') {
        upsert('central_bank_decisions', id, {
          bank: it.source_name, country: it.country || null, currency: it.currency || null,
          decision: it.title, published_at: it.published_at || null, fetched_at: it.fetched_at,
          source: it.source, source_url: it.link || null, raw: JSON.stringify(raw),
        });
        emitAlert({ type: 'central_bank_decision', severity: 'IMPACTO_ALTO', title: `Decisão/comunicado BC: ${it.title}`, message: it.summary || '', source: it.source, source_url: it.link, news_id: id, country: it.country, currency: it.currency });
      }
      count++;
    }
  }
  return { count };
}

async function maybeProcessNews(id, it) {
  try {
    const a = await analyzeNews(it);
    if (a.ai_status !== 'processed') return;
    upsert('analyses', `a_${id}`, {
      news_id: id, kind: 'news_impact', impact: a.impact,
      affected_assets: JSON.stringify(a.affected_assets), facts: JSON.stringify(a.facts),
      expectations: JSON.stringify(a.expectations), hypotheses: JSON.stringify(a.hypotheses),
      divergence: a.confirmation, summary: a.summary, provider: 'groq', created_at: new Date().toISOString(),
    });
    if (a.impact === 'IMPACTO_MUITO_ALTO' || a.impact === 'IMPACTO_ALTO') {
      emitAlert({ type: 'high_impact_news', severity: a.impact, title: it.title, message: a.summary || it.summary || '', source: it.source, source_url: it.link, news_id: id, country: it.country, currency: it.currency, filters: { assets: a.affected_assets } });
    }
    if (a.volatility_risk) emitAlert({ type: 'volatility', severity: a.impact, title: `Volatilidade: ${it.title}`, message: a.summary || '', source: it.source, source_url: it.link, news_id: id, filters: { pairs: a.forex_pairs } });
  } catch { /* análise assíncrona não quebra coleta */ }
}

const SEV_RANK = { IMPACTO_BAIXO: 1, IMPACTO_MODERADO: 2, IMPACTO_ALTO: 3, IMPACTO_MUITO_ALTO: 4 };

export function getAlertPrefs() {
  const row = query("SELECT * FROM alert_preferences WHERE id='default'")[0];
  const parse = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
  return {
    countries: parse(row?.countries, []), currencies: parse(row?.currencies, []),
    assets: parse(row?.assets, []), types: parse(row?.types, []),
    min_severity: row?.min_severity || 'IMPACTO_MODERADO',
  };
}
export function setAlertPrefs(p) {
  upsert('alert_preferences', 'default', {
    countries: JSON.stringify(p.countries || []), currencies: JSON.stringify(p.currencies || []),
    assets: JSON.stringify(p.assets || []), types: JSON.stringify(p.types || []),
    min_severity: p.min_severity || 'IMPACTO_MODERADO', updated_at: new Date().toISOString(),
  });
  return getAlertPrefs();
}
function matchFilters(a, prefs) {
  if (SEV_RANK[a.severity] != null && SEV_RANK[a.severity] < (SEV_RANK[prefs.min_severity] ?? 2)) return false;
  if (prefs.types?.length && !prefs.types.includes(a.type)) return false;
  if (prefs.countries?.length && a.country && !prefs.countries.includes(a.country)) return false;
  if (prefs.currencies?.length && a.currency && !prefs.currencies.includes(a.currency)) return false;
  if (prefs.assets?.length) {
    const aa = (a.filters?.assets || a.filters?.pairs || []).map((x) => (x.asset || x || '').toUpperCase());
    if (a.asset) aa.push(String(a.asset).toUpperCase());
    if (!aa.some((x) => prefs.assets.map((y) => y.toUpperCase()).includes(x))) return false;
  }
  return true;
}

export function emitAlert(a) {
  if (!matchFilters(a, getAlertPrefs())) return null;
  // id ESTÁVEL → não duplica alertas repetidos (notícia duplicada não gera novo alerta).
  const stable = `${a.type}|${a.news_id || ''}|${(a.title || '').toLowerCase().trim()}|${a.source || ''}`;
  const id = `alert_${createHash('sha256').update(stable).digest('hex').slice(0, 24)}`;
  // INSERT OR IGNORE: não re-emite/reseta alerta já existente; não duplica.
  run(`INSERT OR IGNORE INTO alerts
    (id, type, severity, title, message, country, currency, asset, source, source_url, news_id, created_at, read, filters)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?)`, [
    id, a.type, a.severity || null, a.title || null, a.message || null,
    a.country || null, a.currency || null, a.asset || null, a.source || null,
    a.source_url || null, a.news_id || null, new Date().toISOString(),
    a.filters ? JSON.stringify(a.filters) : null,
  ]);
  events.emit('alert', { id, ...a });
}

// SSE bus simples
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
export const events = new EventEmitter();
events.setMaxListeners(0);

export async function testIntegration(sourceId) {
  const conn = connectors.find((c) => c.id === sourceId);
  if (!conn) throw new Error(`unknown source ${sourceId}`);
  const result = await conn.testIntegration();
  persistSource(conn);
  return { id: conn.id, ...result, status: conn._status, public: conn.publicStatus() };
}

export async function testAllIntegrations() {
  const results = [];
  for (const conn of connectors) { results.push(await testIntegration(conn.id)); }
  return results;
}

// ── Scheduler ───────────────────────────────────────────────
let timer = null;
const DEFAULT_INTERVAL_MS = Number(process.env.EI_POLL_INTERVAL_MS || 120000); // 2 min

export function startScheduler(intervalMs = DEFAULT_INTERVAL_MS) {
  if (timer) return;
  const tick = async () => {
    for (const conn of connectors) {
      // só coleta fontes que exigem credencial E estão configuradas; fontes gratuitas sempre
      const needs = conn.auth?.required;
      if (needs && !conn.configured()) continue;
      if (conn._unlicensed) continue;
      // testIntegration REAL primeiro (prova dados reais), depois coleta.
      await testIntegration(conn.id);
      await runSource(conn.id);
    }
    cacheSet('scheduler_last_tick', new Date().toISOString(), intervalMs);
  };
  timer = setInterval(tick, intervalMs);
  tick(); // roda já
  return timer;
}
export function stopScheduler() { if (timer) clearInterval(timer); timer = null; }

export function recentRuns(limit = 100) { return query('SELECT * FROM collection_runs ORDER BY finished_at DESC LIMIT ?', [limit]); }
