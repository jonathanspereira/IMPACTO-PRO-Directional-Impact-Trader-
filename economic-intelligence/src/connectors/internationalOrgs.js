// Instituições internacionais — BIS, FMI, Banco Mundial, OCDE, OMC.
import { Connector, fetchJson, fetchText, provenance } from './base.js';

class OrgConnector extends Connector {
  constructor(cfg) { super({ kind: 'organization', official: true, free: true, ...cfg }); this.testPath = cfg.testPath; this._collectFn = cfg.collectFn; }

  async _test() {
    if (!this.testPath) return { ok: false, sampleCount: 0, error: 'no test endpoint' };
    const url = this.baseUrl.replace(/\/$/, '') + this.testPath;
    try {
      const txt = await fetchText(url, {}, { timeoutMs: 20000 });
      const count = (txt.match(/<[A-Za-z]|":|,/g) || []).length; // presença de payload
      // exigir conteúdo não-vazio real
      const hasData = txt.trim().length > 40;
      return { ok: hasData, sampleCount: hasData ? 1 : 0, sample: txt.slice(0, 200) };
    } catch (e) { return { ok: false, sampleCount: 0, error: String(e.message || e) }; }
  }
  async _collect(opts = {}) { return this._collectFn ? this._collectFn(opts, this.credentials()) : []; }
}

export const internationalOrgs = [
  new OrgConnector({
    id: 'bis', name: 'Bank for International Settlements (BIS)', homepage: 'https://www.bis.org',
    baseUrl: 'https://stats.bis.org/api/v1', license: 'BIS terms; SDMX API',
    testPath: '/data/WS_CBPOL/D.AU?lastNObservations=1',
    capabilities: ['central_bank_policies', 'statistics', 'sdmx'],
    notes: 'BIS Statistics SDMX. Também publica papers/RSS (bis.org).',
  }),
  new OrgConnector({
    id: 'imf', name: 'International Monetary Fund (FMI/IMF)', homepage: 'https://www.imf.org',
    baseUrl: 'https://api.imf.org/external/sdmx/2.1', license: 'IMF terms; SDMX + data.imf.org',
    testPath: '/dataflow/IMF.STA', 
    capabilities: ['weo', 'world_economic_outlook', 'statistics', 'sdmx'],
    notes: 'IMF SDMX API (api.imf.org) + data.imf.org. WEO. Sem chave para uso básico.',
  }),
  new OrgConnector({
    id: 'worldbank', name: 'World Bank (Banco Mundial)', homepage: 'https://www.worldbank.org',
    baseUrl: 'https://api.worldbank.org/v2', license: 'CC-BY 4.0; API terms',
    testPath: '/country/BR/indicator/NY.GDP.MKTP.CD?format=json&per_page=1',
    capabilities: ['indicators', 'wdi', 'gdp', 'poverty', 'development'],
    notes: 'World Bank API v2 (sem chave). Verificado: retorna dados reais.',
  }),
  new OrgConnector({
    id: 'oecd', name: 'Organisation for Economic Co-operation and Development (OCDE/OECD)', homepage: 'https://www.oecd.org',
    baseUrl: 'https://sdmx.oecd.org', license: 'OECD terms; SDMX API',
    testPath: '/public/rest/dataflow/all',
    capabilities: ['statistics', 'sdmx', 'cli', 'poverty', 'trade'],
    notes: 'OECD SDMX (sdmx.oecd.org). Sem chave para uso básico.',
  }),
  new OrgConnector({
    id: 'wto', name: 'World Trade Organization (OMC/WTO)', homepage: 'https://www.wto.org',
    baseUrl: 'https://api.wto.org', license: 'WTO terms; API requires subscription key for full access',
    testPath: '/timeseries/v1/data?i=ITS_MTV_AM&r=World&fmt=json',
    auth: { type: 'api_key', required: true, env: ['WTO_API_KEY'], docs: 'https://apiportal.wto.org/' },
    capabilities: ['trade', 'tariffs', 'timeseries'],
    notes: 'WTO API (api.wto.org). Sem WTO_API_KEY não há conexão; não marcado conectado.',
  }),
];
