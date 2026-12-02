// Bancos centrais — conectores independentes (APIs oficiais/feeds autorizados, sem scraping).
import { Connector, fetchText, fetchJson, provenance, SOURCE_STATUS } from './base.js';
import { parseRss } from '../rss.js';

class CentralBankConnector extends Connector {
  constructor(cfg) {
    super({
      kind: 'central_bank',
      official: true,
      ...cfg,
      capabilities: cfg.capabilities || ['press_releases', 'policy_decisions', 'speeches', 'statistics', 'calendar'],
    });
    this.rssFeeds = cfg.rssFeeds || [];
    this.indicatorsApi = cfg.indicatorsApi || null; // fn(env)->{url, parse}
    this.webcasts = cfg.webcasts || null;
  }

  async _test() {
    // 1) provar dados reais: preferir RSS oficial; senão API estatística; senão contar.
    if (this.indicatorsApi) {
      try {
        const { url, parse } = this.indicatorsApi(this.credentials());
        const raw = await fetchText(url, {}, { timeoutMs: 15000 });
        const parsed = parse ? parse(raw) : [];
        const count = Array.isArray(parsed) ? parsed.length : 0;
        if (count > 0) return { ok: true, sampleCount: count, channel: 'official_api', sample: parsed.slice(0, 2) };
      } catch { /* tenta RSS */ }
    }
    for (const feed of this.rssFeeds) {
      try {
        const xml = await fetchText(feed, {}, { timeoutMs: 15000 });
        const items = parseRss(xml, { source: this.id, sourceName: this.name });
        if (items.length > 0) return { ok: true, sampleCount: items.length, channel: 'official_rss', sample: items.slice(0, 2) };
      } catch { /* tenta próximo */ }
    }
    return { ok: false, sampleCount: 0, error: 'no official feed/api reachable or empty' };
  }

  async _collect({ limit = 50 } = {}) {
    const out = [];
    for (const feed of this.rssFeeds) {
      try {
        const xml = await fetchText(feed, {}, { timeoutMs: 15000 });
        const items = parseRss(xml, { source: this.id, sourceName: this.name });
        for (const it of items.slice(0, limit)) {
          out.push({
            type: 'central_bank_release',
            title: it.title,
            summary: it.summary,
            link: it.link,
            published_at: it.published_at,
            ...provenance({
              source: this.id, sourceName: this.name, sourceUrl: it.link || this.homepage,
              fetchedAt: new Date().toISOString(), publishedAt: it.published_at, provider: this.name,
            }),
            country: this.country, currency: this.currency,
          });
        }
      } catch { /* ignora feed com falha, registra no scheduler */ }
    }
    return out;
  }
}

// ── Conectores por banco central (endpoints oficiais; sem chave quando disponível) ──
export const centralBanks = [
  new CentralBankConnector({
    id: 'fed', name: 'Federal Reserve (FED)', country: 'US', currency: 'USD',
    homepage: 'https://www.federalreserve.gov', license: 'US public domain; RSS + FRED terms', free: true,
    baseUrl: 'https://www.federalreserve.gov',
    rssFeeds: [
      'https://www.federalreserve.gov/feeds/press_monetary.xml',
      'https://www.federalreserve.gov/feeds/press_all.xml',
    ],
    webcasts: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
    notes: 'FOMC + comunicados. Para séries macro use FRED (FRED_API_KEY).',
  }),
  new CentralBankConnector({
    id: 'ecb', name: 'European Central Bank (ECB)', country: 'EU', currency: 'EUR',
    homepage: 'https://www.ecb.europa.eu', license: 'ECB terms; SDW API + RSS', free: true,
    baseUrl: 'https://data-api.ecb.europa.eu',
    rssFeeds: ['https://www.ecb.europa.eu/rss/press.html', 'https://www.ecb.europa.eu/rss/webcasts.html'],
    indicatorsApi: () => ({
      url: 'https://data-api.ecb.europa.eu/service/data/EXR/M.USD.EUR.SP00.A?lastNObservations=1&format=csvdata',
      parse: (csv) => csv.trim().split(/\r?\n/).filter(Boolean).slice(1),
    }),
  }),
  new CentralBankConnector({
    id: 'boj', name: 'Bank of Japan (BOJ)', country: 'JP', currency: 'JPY',
    homepage: 'https://www.boj.or.jp', license: 'BOJ terms; official RSS/statistics', free: true,
    baseUrl: 'https://www.boj.or.jp',
    rssFeeds: ['https://www.boj.or.jp/en/rss/whatsnew.xml', 'https://www.boj.or.jp/rss/whatsnew.xml'],
  }),
  new CentralBankConnector({
    id: 'boe', name: 'Bank of England (BOE)', country: 'GB', currency: 'GBP',
    homepage: 'https://www.bankofengland.co.uk', license: 'OGL; RSS + statistical API', free: true,
    baseUrl: 'https://www.bankofengland.co.uk',
    rssFeeds: ['https://www.bankofengland.co.uk/rss/news', 'https://www.bankofengland.co.uk/rss/publications'],
  }),
  new CentralBankConnector({
    id: 'pboc', name: "People's Bank of China (PBOC)", country: 'CN', currency: 'CNY',
    homepage: 'https://www.pbc.gov.cn', license: 'PBOC terms; official announcements', free: true,
    baseUrl: 'https://www.pbc.gov.cn',
    rssFeeds: [], // sem RSS estável público; ver notes
    notes: 'Sem RSS/API pública estável; séries via BIS/FRED. Não marcado conectado sem dados reais.',
  }),
  new CentralBankConnector({
    id: 'boc', name: 'Bank of Canada (BOC)', country: 'CA', currency: 'CAD',
    homepage: 'https://www.bankofcanada.ca', license: 'BoC terms; Valet API + RSS', free: true,
    baseUrl: 'https://www.bankofcanada.ca',
    rssFeeds: ['https://www.bankofcanada.ca/rss/press-releases', 'https://www.bankofcanada.ca/rss/news'],
    indicatorsApi: () => ({
      url: 'https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=1',
      parse: (txt) => { try { const j = JSON.parse(txt); return j.observations || []; } catch { return []; } },
    }),
  }),
  new CentralBankConnector({
    id: 'snb', name: 'Swiss National Bank (SNB)', country: 'CH', currency: 'CHF',
    homepage: 'https://www.snb.ch', license: 'SNB terms; official data + RSS', free: true,
    baseUrl: 'https://www.snb.ch',
    rssFeeds: ['https://www.snb.ch/en/rss/pressreleases', 'https://www.snb.ch/en/rss/news'],
  }),
  new CentralBankConnector({
    id: 'rba', name: 'Reserve Bank of Australia (RBA)', country: 'AU', currency: 'AUD',
    homepage: 'https://www.rba.gov.au', license: 'RBA terms; RSS + CSV', free: true,
    baseUrl: 'https://www.rba.gov.au',
    rssFeeds: ['https://www.rba.gov.au/rss/rss-cb-speeches.xml', 'https://www.rba.gov.au/rss/rss-cb-media-releases.xml'],
  }),
  new CentralBankConnector({
    id: 'rbnz', name: 'Reserve Bank of New Zealand (RBNZ)', country: 'NZ', currency: 'NZD',
    homepage: 'https://www.rbnz.govt.nz', license: 'RBNZ terms; RSS + data', free: true,
    baseUrl: 'https://www.rbnz.govt.nz',
    rssFeeds: ['https://www.rbnz.govt.nz/rss/news', 'https://www.rbnz.govt.nz/rss/speeches'],
  }),
  new CentralBankConnector({
    id: 'bcb', name: 'Banco Central do Brasil (BCB)', country: 'BR', currency: 'BRL',
    homepage: 'https://www.bcb.gov.br', license: 'BCB terms; SGS API + calendário', free: true,
    baseUrl: 'https://api.bcb.gov.br',
    rssFeeds: ['https://www.bcb.gov.br/rss/noticias', 'https://www.bcb.gov.br/api/servico/sitebcb/noticias'],
    indicatorsApi: () => ({
      // SGS 432 = Selic diária; exige janela <=10 anos.
      url: `https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json&dataInicial=${(() => {
        const d = new Date(); d.setFullYear(d.getFullYear() - 1);
        return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
      })()}`,
      parse: (txt) => { try { return JSON.parse(txt); } catch { return []; } },
    }),
  }),
];
