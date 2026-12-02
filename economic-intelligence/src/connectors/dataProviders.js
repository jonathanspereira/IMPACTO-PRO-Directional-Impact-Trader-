// Provedores de dados/APIs — chave OBRIGATÓRIA via env (segredos nunca no frontend).
// NÃO marcado 'connected' sem testIntegration real com a credencial presente.
import { Connector, fetchJson, provenance } from './base.js';

class DataProviderConnector extends Connector {
  constructor(cfg) { super({ kind: 'data_provider', ...cfg }); this.testUrl = cfg.testUrl; this.keyEnv = cfg.auth?.env?.[0]; this.keyParam = cfg.keyParam || 'api_key'; }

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
    const ok = count > 0 && !data?.error && !data?.['Error Message'] && !data?.Information;
    return { ok, sampleCount: ok ? count : 0, error: ok ? null : (data?.error || data?.['Error Message'] || data?.Information || 'empty'), sample: Array.isArray(data) ? data.slice(0, 1) : undefined };
  }
  async _collect() { return []; } // coleta específica por provedor nas rotas; aqui só leitura autenticada.
}

export const dataProviders = [
  new DataProviderConnector({
    id: 'fred', name: 'FRED (Federal Reserve Economic Data)', homepage: 'https://fred.stlouisfed.org',
    baseUrl: 'https://api.stlouisfed.org/fred', license: 'FRED API terms; free key required', free: true, official: true,
    auth: { type: 'api_key', required: true, env: ['FRED_API_KEY'], docs: 'https://fred.stlouisfed.org/docs/api/api_key.html' },
    keyParam: 'api_key', capabilities: ['indicators', 'timeseries', 'macro'],
    testUrl: (c) => `https://api.stlouisfed.org/fred/series?series_id=GDP&file_type=json`, // api_key anexado
    notes: 'Chave GRÁTIS (cadastro FRED). Séries macro (CPI, PCE, GDP, UNRATE, DGS10...).',
  }),
  new DataProviderConnector({
    id: 'tradingeconomics', name: 'Trading Economics', homepage: 'https://tradingeconomics.com',
    baseUrl: 'https://api.tradingeconomics.com', license: 'Commercial; API key required', free: false,
    auth: { type: 'api_key', required: true, env: ['TRADINGECONOMICS_API_KEY'], docs: 'https://docs.tradingeconomics.com/' },
    keyParam: 'c', capabilities: ['indicators', 'calendar', 'forecasts', 'markets'],
    testUrl: 'https://api.tradingeconomics.com/calendar?f=json', // c=KEY anexado
    notes: 'Requer chave Trading Economics (comercial). Sem chave não conectado.',
  }),
  new DataProviderConnector({
    id: 'finnhub', name: 'Finnhub', homepage: 'https://finnhub.io',
    baseUrl: 'https://finnhub.io/api/v1', license: 'Finnhub API terms; free tier + key', free: true,
    auth: { type: 'api_key', required: true, env: ['FINNHUB_API_KEY'], docs: 'https://finnhub.io/docs/api' },
    keyParam: 'token', capabilities: ['markets', 'news', 'calendar', 'forex'],
    testUrl: 'https://finnhub.io/api/v1/quote?symbol=AAPL', // token anexado
    notes: 'Chave grátis (tier). Notícias/mercado. Rate limit no free.',
  }),
  new DataProviderConnector({
    id: 'twelvedata', name: 'Twelve Data', homepage: 'https://twelvedata.com',
    baseUrl: 'https://api.twelvedata.com', license: 'Twelve Data terms; free tier + key', free: true,
    auth: { type: 'api_key', required: true, env: ['TWELVEDATA_API_KEY'], docs: 'https://twelvedata.com/docs' },
    keyParam: 'apikey', capabilities: ['markets', 'forex', 'commodities', 'timeseries'],
    testUrl: 'https://api.twelvedata.com/price?symbol=EUR/USD', // apikey anexado
    notes: 'Chave grátis (tier). Forex/índices/commodities. Rate limit.',
  }),
  new DataProviderConnector({
    id: 'alphavantage', name: 'Alpha Vantage', homepage: 'https://www.alphavantage.co',
    baseUrl: 'https://www.alphavantage.co/query', license: 'Alpha Vantage terms; free tier + key', free: true,
    auth: { type: 'api_key', required: true, env: ['ALPHAVANTAGE_API_KEY'], docs: 'https://www.alphavantage.co/documentation/' },
    keyParam: 'apikey', capabilities: ['markets', 'forex', 'indicators', 'news'],
    testUrl: 'https://www.alphavantage.co/query?function=CURRENCY_EXCHANGE_RATE&from_currency=EUR&to_currency=USD', // apikey anexado
    notes: 'Chave grátis (tier). Macro + forex + news sentiment. Rate limit baixo no free.',
  }),
  new DataProviderConnector({
    id: 'benzinga', name: 'Benzinga', homepage: 'https://www.benzinga.com',
    baseUrl: 'https://api.benzinga.com/api/v2', license: 'Commercial; API key required', free: false,
    auth: { type: 'api_key', required: true, env: ['BENZINGA_API_KEY'], docs: 'https://docs.benzinga.com/' },
    keyParam: 'token', capabilities: ['news', 'calendar', 'markets'],
    testUrl: 'https://api.benzinga.com/api/v2/news?pageSize=1', // token anexado
    notes: 'Requer chave Benzinga (comercial). Notícias. Sem chave não conectado.',
  }),
];
