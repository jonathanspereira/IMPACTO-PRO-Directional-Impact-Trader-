// Testa individualmente cada integração. NÃO marca 'connected' sem dados reais.
import { testAllIntegrations } from './src/scheduler.js';

const results = await testAllIntegrations();
let connected = 0;
for (const r of results) {
  if (r.status === 'connected') connected++;
  // eslint-disable-next-line no-console
  console.log(`${r.status === 'connected' ? '✅' : '⚠️'} ${r.id.padEnd(18)} ${r.status.padEnd(18)} ok=${r.ok} n=${r.sampleCount ?? 0} ${r.reason || r.error || ''}`);
}
// eslint-disable-next-line no-console
console.log(`\n${connected}/${results.length} fontes com dados reais confirmados.`);
process.exit(0);
