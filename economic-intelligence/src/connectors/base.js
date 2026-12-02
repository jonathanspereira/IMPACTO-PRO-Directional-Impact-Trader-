// ============================================================
// Conector base — GLOBAL MARKET INTELLIGENCE AI
// ------------------------------------------------------------
// Cada fonte tem conector independente: config, auth, fetch,
// normalização, tratamento de erros, rate-limit e testIntegration.
//
// REGRAS DE HONESTIDADE:
//  • status 'connected' SÓ é marcado após testIntegration() confirmar
//    DADOS REAIS recebidos (não "página carregou", não mock).
//  • Sem credencial → 'needs_credentials'. Fonte licenciada sem chave
//    oficial → 'unlicensed'. Nunca simular conexão nem inventar dados.
//  • Não fazemos scraping; só APIs oficiais/feeds autorizados.
// ============================================================

export const SOURCE_STATUS = {
  NOT_CONFIGURED: 'not_configured',
  NEEDS_CREDENTIALS: 'needs_credentials',
  UNTESTED: 'untested',
  CONNECTED: 'connected',
  ERROR: 'error',
  UNAVAILABLE: 'unavailable',
  UNLICENSED: 'unlicensed',
};

export function env(name, fallback = '') {
  const v = process.env[name];
  return v == null || v === '' ? fallback : v;
}

export function hasEnv(name) {
  return Boolean(env(name));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch com timeout + retries leves + User-Agent identificado. */
export async function httpFetch(url, opts = {}, { timeoutMs = 15000, retries = 1, headers = {} } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...opts,
        signal: ctrl.signal,
        headers: {
          'User-Agent': 'ImpactoPro-GlobalMarketIntelligence/1.0 (+https://directional-impact-trade.base44.app)',
          Accept: 'application/json, text/csv, application/xml, text/xml, */*',
          ...(opts.headers || {}),
          ...headers,
        },
      });
      clearTimeout(t);
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        const e = new Error(`HTTP ${res.status} ${res.statusText} :: ${body.slice(0, 300)}`);
        e.status = res.status;
        throw e;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(400 * (attempt + 1));
    }
  }
  clearTimeout(t);
  throw lastErr;
}

export async function fetchJson(url, opts = {}, cfg = {}) {
  const res = await httpFetch(url, opts, cfg);
  return res.json();
}
export async function fetchText(url, opts = {}, cfg = {}) {
  const res = await httpFetch(url, opts, cfg);
  return res.text();
}

/** Campos comuns de proveniência exigidos (fontes/timestamps/validação). */
export function provenance({ source, sourceName, sourceUrl, fetchedAt, publishedAt = null, status = 'validated', provider }) {
  return {
    source,                 // id do conector
    source_name: sourceName,
    source_url: sourceUrl,  // link original
    provider: provider || sourceName,
    published_at: publishedAt,   // horário de publicação
    fetched_at: fetchedAt,       // horário de coleta
    last_update: new Date().toISOString(),
    validation_status: status,   // validated | unconfirmed | stale | error
  };
}

/**
 * Classe base. Subclasses implementam `_test()` e `_collect()`.
 */
export class Connector {
  constructor(meta) {
    this.id = meta.id;
    this.name = meta.name;
    this.kind = meta.kind;               // news | central_bank | indicator | market | commodity | volatility | organization | data_provider
    this.country = meta.country || null; // ex.: 'US', 'BR', 'EU', null=global
    this.currency = meta.currency || null;
    this.homepage = meta.homepage || null;
    this.license = meta.license || 'unknown';
    this.official = Boolean(meta.official);
    this.free = Boolean(meta.free);
    this.baseUrl = meta.baseUrl || null;
    this.auth = meta.auth || { type: 'none', required: false, env: [], docs: null };
    this.rateLimit = meta.rateLimit || null; // {perMinute, perDay}
    this.capabilities = meta.capabilities || []; // ex.: ['news','indicators','rates','calendar']
    this.notes = meta.notes || '';
    this._status = SOURCE_STATUS.UNTESTED;
    this._lastTest = null;
    this._lastError = null;
    this._lastFetchAt = null;
    this._lastCount = 0;
  }

  /** Secrets vêm SEMPRE de env; nunca versionados; nunca devolvidos na API. */
  credentials() {
    const creds = {};
    for (const name of this.auth?.env || []) creds[name] = env(name);
    return creds;
  }

  configured() {
    if (!this.auth?.required) return true;
    return (this.auth?.env || []).every((n) => hasEnv(n));
  }

  /** Diagnóstico seguro (NUNCA expõe valores de chaves). */
  publicStatus() {
    const requiredEnv = this.auth?.env || [];
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      country: this.country,
      currency: this.currency,
      homepage: this.homepage,
      license: this.license,
      official: this.official,
      free: this.free,
      capabilities: this.capabilities,
      auth_type: this.auth?.type || 'none',
      auth_required: Boolean(this.auth?.required),
      credentials_env: requiredEnv,              // NOMES das envs, não valores
      credentials_present: this.configured(),    // booleano
      missing_env: requiredEnv.filter((n) => !hasEnv(n)),
      auth_docs: this.auth?.docs || null,
      rate_limit: this.rateLimit,
      status: this._status,
      last_test: this._lastTest,
      last_error: this._lastError ? String(this._lastError).slice(0, 300) : null,
      last_fetch_at: this._lastFetchAt,
      last_count: this._lastCount,
      notes: this.notes,
    };
  }

  /**
   * testIntegration — REAL. Chama a fonte; só 'connected' se houver dados reais.
   */
  async testIntegration() {
    const at = new Date().toISOString();
    // Sem credencial exigida → não podemos afirmar conexão.
    if (this.auth?.required && !this.configured()) {
      this._status = SOURCE_STATUS.NEEDS_CREDENTIALS;
      this._lastTest = { ok: false, at, reason: 'missing_credentials', missing_env: (this.auth?.env || []).filter((n) => !hasEnv(n)) };
      return this._lastTest;
    }
    if (this._unlicensed) {
      this._status = SOURCE_STATUS.UNLICENSED;
      this._lastTest = { ok: false, at, reason: 'requires_licensed_official_feed' };
      return this._lastTest;
    }
    try {
      const result = await this._test();
      const ok = Boolean(result?.ok) && Number(result?.sampleCount || 0) > 0;
      this._status = ok ? SOURCE_STATUS.CONNECTED : SOURCE_STATUS.UNAVAILABLE;
      this._lastTest = { ok, at, ...result };
      this._lastError = ok ? null : (result?.error || 'no real data returned');
      return this._lastTest;
    } catch (err) {
      this._status = SOURCE_STATUS.ERROR;
      this._lastError = String(err?.message || err);
      this._lastTest = { ok: false, at, reason: 'exception', error: this._lastError };
      return this._lastTest;
    }
  }

  /** Coleta. Lança se indisponível; o scheduler registra falha. */
  async collect(opts = {}) {
    if (this.auth?.required && !this.configured()) {
      const e = new Error(`needs_credentials: ${(this.auth?.env || []).join(', ')}`);
      e.code = 'needs_credentials';
      throw e;
    }
    if (this._unlicensed) {
      const e = new Error('unlicensed: requires licensed official feed');
      e.code = 'unlicensed';
      throw e;
    }
    const items = await this._collect(opts);
    this._lastFetchAt = new Date().toISOString();
    this._lastCount = Array.isArray(items) ? items.length : 0;
    return Array.isArray(items) ? items : [];
  }

  async _test() { return { ok: false, sampleCount: 0, error: 'not implemented' }; }
  async _collect() { return []; }
}
