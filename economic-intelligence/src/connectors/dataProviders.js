// Provedores de dados/APIs — chave OBRIGATÓRIA via env (segredos nunca no frontend).
// NÃO marcado 'connected' sem testIntegration real com a credencial presente.
import { Connector, fetchJson, provenance } from './base.js';

class DataProviderConnector extends Connector {
  constructor(cfg) { super({ kind: 'data_provider', ...cfg }); this.testUrl = cfg.testUrl; this.collector = cfg.collector || null; this.keyEnv = cfg.auth?.env?.[0]; this.keyParam = cfg.keyParam || 'api_key'; }

  async _test() {
    const creds = this.credentials();
    let url = this.testUrl;
    if (typeof url === 'function') url = url(creds);
    if (!url) return { ok: false, sampleCount: 0, error: 'no test url' };
    const key = this.keyEnv ? creds[this.keyEnv] : '';
    let finalUrl = url;
    if (key && this.keyParam) finalUrl += (url.includes('?') ? '&' : '?') + `${this.keyParam}=${encodeURIComponent(key)}`;
    const headers = {};
    if (key && this.keyParam === null) headers.Authorization = `Bearer ${key}`;
    if (key && this.keyParam === 'token') { /* alguns usam ?token= */ }
    const data = await fetchJson(finalUrl, { headers }, { timeoutMs: 20000 });
    const count = Array.isArray(data) ? data.length
      : Array.isArray(data?.data) ? data.data.length
      : Array.isArray(data?.results) ? data.results.length
      : data && typeof data === 'object' ? Object.keys(data).length : 0;
    const providerError = data?.error || data?.['Error Message'] || data?.Information || data?.Note || data?.note || data?.status === 'error' || data?.s === 'no_data';
    const ok = count > 0 && !providerError;
    return { ok, sampleCount: ok ? count : 0, error: ok ? null : (data?.error || data?.['Error Message'] || data?.Information || 'empty'), sample: Array.isArray(data) ? data.slice(0, 1) : undefined };
  }
  async _collect({ limit = 50 } = {}) {
    if (typeof this.collector !== 'function') return [];
    return this.collector(this.credentials(), { limit, source: this });
  }
}

export const dataProviders = [
  new DataProviderConnector({
    id: 'fred', name: 'FRED (Federal Reserve Economic Data)', homepage: 'https://fred.stlouisfed.org',
    baseUrl: 'https://api.stlouisfed.org/fred', license: 'FRED API terms; free key required', free: true, official: true,
    auth: { type: 'api_key', required: true, env: ['FRED_API_KEY'], docs: 'https://fred.stlouisfed.org/docs/api/api_key.html' },
    keyParam: 'api_key', capabilities: ['indicators', 'timeseries', 'macro'],
    testUrl: (c) => `https://api.stlouisfed.org/fred/series?series_id=GDP&file_type=json`, // api_key anexado
    collector: async (creds, { limit }) => {
      const key = creds.FRED_API_KEY;
      const series = ['GDP', 'CPIAUCSL', 'UNRATE', 'FEDFUNDS', 'DGS10'];
      const out = [];
      for (const id of series.slice(0, Math.max(1, Math.min(limit, series.length)))) {
        const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${encodeURIComponent(key)}&file_type=json&sort_order=desc&limit=2`;
        const data = await fetchJson(url, {}, { timeoutMs: 20000 });
        const observations = (data.observations || []).filter((row) => row.value !== '.' && Number.isFinite(Number(row.value)));
        if (!observations.length) continue;
        const latest = observations[0]; const previous = observations[1] || null;
        out.push({ type: 'indicator', id: `fred_${id}`, indicator: id, country: 'US', currency: 'USD', source: 'fred', source_name: 'FRED', actual: latest.value, previous: previous?.value ?? null, reference_period: latest.date, event_time: latest.date, published_at: latest.date, validation_status: 'validated', raw: observations });
      }
      return out;
    },
    notes: 'Chave GRÁTIS (cadastro FRED). Séries macro (CPI, PCE, GDP, UNRATE, DGS10...).',
  }),
  new DataProviderConnector({
    id: 'tradingeconomics', name: 'Trading Economics', homepage: 'https://tradingeconomics.com',
    baseUrl: 'https://api.tradingeconomics.com', license: 'Commercial; API key required', free: false,
    auth: { type: 'api_key', required: true, env: ['TRADINGECONOMICS_API_KEY'], docs: 'https://docs.tradingeconomics.com/' },
    keyParam: 'c', capabilities: ['indicators', 'calendar', 'forecasts', 'markets'],
    testUrl: 'https://api.tradingeconomics.com/calendar?f=json', // c=KEY anexado
    collector: async (creds, { limit }) => {
      const rows = await fetchJson(`https://api.tradingeconomics.com/calendar?c=${encodeURIComponent(creds.TRADINGECONOMICS_API_KEY)}&f=json`, {}, { timeoutMs: 20000 });
      return (Array.isArray(rows) ? rows : []).slice(0, limit).filter((r) => r.Event || r.event).map((r, i) => ({ type: 'economic_event', id: `te_${r.CalendarId || r.ID || `${r.Date || r.date}_${i}`}`, title: r.Event || r.event, country: r.Country || r.country || null, currency: r.Currency || null, event_time: r.Date || r.date || null, impact_expected: r.Importance || r.importance || null, previous: r.Prev || r.previous || null, forecast: r.Forecast || r.forecast || null, actual: r.Actual || r.actual || null, source: 'tradingeconomics', fetched_at: new Date().toISOString() }));
    },
    notes: 'Requer chave Trading Economics (comercial). Sem chave não conectado.',
  }),
  new DataProviderConnector({
    id: 'finnhub', name: 'Finnhub', homepage: 'https://finnhub.io',
    baseUrl: 'https://finnhub.io/api/v1', license: 'Finnhub API terms; free tier + key', free: true,
    auth: { type: 'api_key', required: true, env: ['FINNHUB_API_KEY'], docs: 'https://finnhub.io/docs/api' },
    keyParam: 'token', capabilities: ['markets', 'news', 'calendar', 'forex'],
    testUrl: 'https://finnhub.io/api/v1/quote?symbol=AAPL', // token anexado
    collector: async (creds) => {
      const symbols = ['AAPL', 'MSFT', 'NVDA']; const out = [];
      for (const symbol of symbols) {
        const q = await fetchJson(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${encodeURIComponent(creds.FINNHUB_API_KEY)}`, {}, { timeoutMs: 15000 });
        if (Number.isFinite(Number(q.c)) && Number(q.c) > 0) out.push({ type: 'market_quote', id: `finnhub_${symbol}`, symbol, name: symbol, price: Number(q.c), change: Number(q.d) || 0, change_pct: Number(q.dp) || 0, source: 'finnhub', as_of: q.t ? new Date(Number(q.t) * 1000).toISOString() : new Date().toISOString(), validation_status: 'validated' });
      }
      return out;
    },
    notes: 'Chave grátis (tier). Notícias/mercado. Rate limit no free.',
  }),
  new DataProviderConnector({
    id: 'twelvedata', name: 'Twelve Data', homepage: 'https://twelvedata.com',
    baseUrl: 'https://api.twelvedata.com', license: 'Twelve Data terms; free tier + key', free: true,
    auth: { type: 'api_key', required: true, env: ['TWELVEDATA_API_KEY'], docs: 'https://twelvedata.com/docs' },
    keyParam: 'apikey', capabilities: ['markets', 'forex', 'commodities', 'timeseries'],
    testUrl: 'https://api.twelvedata.com/price?symbol=EUR/USD', // apikey anexado
    collector: async (creds) => {
      const symbols = ['EUR/USD', 'GBP/USD', 'USD/JPY']; const out = [];
      for (const symbol of symbols) {
        const q = await fetchJson(`https://api.twelvedata.com/price?symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(creds.TWELVEDATA_API_KEY)}`, {}, { timeoutMs: 15000 });
        if (Number.isFinite(Number(q.price)) && Number(q.price) > 0) out.push({ type: 'market_quote', id: `twelvedata_${symbol.replace('/', '_')}`, symbol, name: symbol, price: Number(q.price), source: 'twelvedata', as_of: q.datetime || new Date().toISOString(), validation_status: 'validated' });
      }
      return out;
    },
    notes: 'Chave grátis (tier). Forex/índices/commodities. Rate limit.',
  }),
  new DataProviderConnector({
    id: 'alphavantage', name: 'Alpha Vantage', homepage: 'https://www.alphavantage.co',
    baseUrl: 'https://www.alphavantage.co/query', license: 'Alpha Vantage terms; free tier + key', free: true,
    auth: { type: 'api_key', required: true, env: ['ALPHAVANTAGE_API_KEY'], docs: 'https://www.alphavantage.co/documentation/' },
    keyParam: 'apikey', capabilities: ['markets', 'forex', 'indicators', 'news'],
    testUrl: 'https://www.alphavantage.co/query?function=CURRENCY_EXCHANGE_RATE&from_currency=EUR&to_currency=USD', // apikey anexado
    collector: async (creds) => {
      const q = await fetchJson(`https://www.alphavantage.co/query?function=CURRENCY_EXCHANGE_RATE&from_currency=EUR&to_currency=USD&apikey=${encodeURIComponent(creds.ALPHAVANTAGE_API_KEY)}`, {}, { timeoutMs: 20000 });
      const row = q['Realtime Currency Exchange Rate'] || {};
      const price = Number(row['5. Exchange Rate']);
      return Number.isFinite(price) && price > 0 ? [{ type: 'market_quote', id: 'alphavantage_EUR_USD', symbol: 'EUR/USD', name: 'EUR/USD', price, source: 'alphavantage', as_of: row['6. Last Refreshed'] || new Date().toISOString(), validation_status: 'validated' }] : [];
    },
    notes: 'Chave grátis (tier). Macro + forex + news sentiment. Rate limit baixo no free.',
  }),
  new DataProviderConnector({
    id: 'benzinga', name: 'Benzinga', homepage: 'https://www.benzinga.com',
    baseUrl: 'https://api.benzinga.com/api/v2', license: 'Commercial; API key required', free: false,
    auth: { type: 'api_key', required: true, env: ['BENZINGA_API_KEY'], docs: 'https://docs.benzinga.com/' },
    keyParam: 'token', capabilities: ['news', 'calendar', 'markets'],
    testUrl: 'https://api.benzinga.com/api/v2/news?pageSize=1', // token anexado
    collector: async (creds, { limit }) => {
      const rows = await fetchJson(`https://api.benzinga.com/api/v2/news?pageSize=${Math.min(limit, 50)}&token=${encodeURIComponent(creds.BENZINGA_API_KEY)}`, {}, { timeoutMs: 20000 });
      return (Array.isArray(rows) ? rows : []).map((r) => ({ type: 'news', title: r.title || r.headline, summary: r.teaser || r.body || '', link: r.url || r.url_news || null, published_at: r.created || r.updated || null, source: 'benzinga', source_name: 'Benzinga', provider: 'Benzinga', validation_status: 'validated', fetched_at: new Date().toISOString() })).filter((r) => r.title && r.link);
    },
    notes: 'Requer chave Benzinga (comercial). Notícias. Sem chave não conectado.',
  }),
];
