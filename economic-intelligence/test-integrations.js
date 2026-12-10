// Testa individualmente cada integração. NÃO marca 'connected' sem dados reais.
import { testAllIntegrations, runSource } from './src/scheduler.js';

const results = await testAllIntegrations();
let connected = 0;
for (const r of results) {
  let collection = null;
  if (r.status === 'connected') {
    collection = await runSource(r.id);
    if (collection.ok && collection.count > 0) connected++;
  }
  // eslint-disable-next-line no-console
  console.log(`${collection?.count > 0 ? '✅' : '⚠️'} ${r.id.padEnd(18)} ${collection ? `collected=${collection.count} status=${collection.ok ? 'ok' : collection.code || 'error'}` : `status=${r.status}`} sample=${r.sampleCount ?? 0} ${r.reason || r.error || collection?.error || ''}`);
}
// eslint-disable-next-line no-console
console.log(`\n${connected}/${results.length} fontes testadas e com registros normalizados persistidos.`);
process.exit(0);
