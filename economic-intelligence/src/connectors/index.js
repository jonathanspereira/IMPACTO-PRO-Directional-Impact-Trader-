import { centralBanks } from './centralBanks.js';
import { internationalOrgs } from './internationalOrgs.js';
import { dataProviders } from './dataProviders.js';
import { newsSources } from './news.js';
import { MARKET_INSTRUMENTS, ALL_INSTRUMENTS } from './markets.js';

export const connectors = [...centralBanks, ...internationalOrgs, ...dataProviders, ...newsSources];

const byId = new Map(connectors.map((c) => [c.id, c]));
export function getConnector(id) { return byId.get(id) || null; }
export function listConnectors() { return connectors.map((c) => c.publicStatus()); }
export { MARKET_INSTRUMENTS, ALL_INSTRUMENTS };
