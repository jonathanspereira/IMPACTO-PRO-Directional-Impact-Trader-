// Agências de notícias — FEEDS AUTORIZADOS/LICENCIADOS apenas. SEM scraping.
// Reuters, Bloomberg, FT, CNBC, MarketWatch, FXStreet, Investing.com exigem
// licença/API oficial. NÃO marcado 'connected' sem credencial + dados reais.
import { Connector, env, hasEnv, fetchText, provenance } from './base.js';
import { parseRss } from '../rss.js';

class LicensedNewsConnector extends Connector {
  constructor(cfg) {
    const id = cfg.id;
    super({
      kind: 'news',
      ...cfg,
      auth: cfg.auth || {
        type: 'licensed_feed',
        required: true,
        env: [cfg.feedUrlEnv || `${id.toUpperCase()}_FEED_URL`, cfg.apiKeyEnv || `${id.toUpperCase()}_API_KEY`],
        docs: cfg.docs || null,
      },
    });
    this.feedUrlEnv = cfg.feedUrlEnv || `${id.toUpperCase()}_FEED_URL`;
    this.apiKeyEnv = cfg.apiKeyEnv || `${id.toUpperCase()}_API_KEY`;
  }

  // considerado "configurado" se houver feed autorizado OU chave oficial
  configured() { return hasEnv(this.feedUrlEnv) || hasEnv(this.apiKeyEnv); }

  async _test() {
    const feedUrl = env(this.feedUrlEnv);
    if (!feedUrl) {
      return { ok: false, sampleCount: 0, reason: 'needs_licensed_feed', error: `sem ${this.feedUrlEnv} (feed autorizado) nem ${this.apiKeyEnv}` };
    }
    const key = env(this.apiKeyEnv);
    const sep = feedUrl.includes('?') ? '&' : '?';
    const url = key ? `${feedUrl}${sep}apikey=${encodeURIComponent(key)}` : feedUrl;
    try {
      const xml = await fetchText(url, {}, { timeoutMs: 15000 });
      const items = parseRss(xml, { source: this.id, sourceName: this.name });
      return { ok: items.length > 0, sampleCount: items.length, channel: 'licensed_feed', sample: items.slice(0, 1) };
    } catch (e) { return { ok: false, sampleCount: 0, error: String(e.message || e) }; }
  }

  async _collect({ limit = 50 } = {}) {
    const feedUrl = env(this.feedUrlEnv);
    if (!feedUrl) { const e = new Error('unlicensed: needs licensed official feed'); e.code = 'unlicensed'; throw e; }
    const key = env(this.apiKeyEnv);
    const sep = feedUrl.includes('?') ? '&' : '?';
    const url = key ? `${feedUrl}${sep}apikey=${encodeURIComponent(key)}` : feedUrl;
    const xml = await fetchText(url, {}, { timeoutMs: 15000 });
    const items = parseRss(xml, { source: this.id, sourceName: this.name });
    const fetchedAt = new Date().toISOString();
    return items.slice(0, limit).map((it) => ({
      type: 'news',
      title: it.title, summary: it.summary, link: it.link, published_at: it.published_at,
      ...provenance({ source: this.id, sourceName: this.name, sourceUrl: it.link, fetchedAt, publishedAt: it.published_at, provider: this.name }),
    }));
  }
}

const LICENSED = 'Licensed; requires official API/feed credentials. NOT scraped.';

export const newsSources = [
  new LicensedNewsConnector({ id: 'reuters', name: 'Reuters', homepage: 'https://www.reuters.com', license: LICENSED, docs: 'https://www.reuters.com/resources/ (Reuters Connect licensed)', notes: 'Reuters Connect/licensed feed. Sem feed autorizado não conectado.' }),
  new LicensedNewsConnector({ id: 'bloomberg', name: 'Bloomberg', homepage: 'https://www.bloomberg.com', license: LICENSED, docs: 'https://www.bloomberg.com/professional/product/api/', apiKeyEnv: 'BLOOMBERG_API_KEY', feedUrlEnv: 'BLOOMBERG_FEED_URL', notes: 'Bloomberg Terminal/BLPAPI ou enterprise. Sem credencial não conectado.' }),
  new LicensedNewsConnector({ id: 'ft', name: 'Financial Times', homepage: 'https://www.ft.com', license: LICENSED, docs: 'https://developer.ft.com/', notes: 'FT API/feed licenciado. Sem credencial não conectado.' }),
  new LicensedNewsConnector({ id: 'cnbc', name: 'CNBC', homepage: 'https://www.cnbc.com', license: LICENSED, notes: 'Sem API pública oficial ampla; feed autorizado/parceria. Sem credencial não conectado.' }),
  new LicensedNewsConnector({ id: 'marketwatch', name: 'MarketWatch', homepage: 'https://www.marketwatch.com', license: LICENSED, notes: 'Feed autorizado/parceria. Sem credencial não conectado.' }),
  new LicensedNewsConnector({ id: 'fxstreet', name: 'FXStreet', homepage: 'https://www.fxstreet.com', license: LICENSED, docs: 'https://www.fxstreet.com/rss', notes: 'FXStreet API/feed licenciado. Sem credencial não conectado.' }),
  new LicensedNewsConnector({ id: 'investing', name: 'Investing.com', homepage: 'https://www.investing.com', license: LICENSED, notes: 'Sem API pública oficial; parceria/feed autorizado. Sem credencial não conectado.' }),
];
