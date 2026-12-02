// ============================================================
// signalAlert — persiste sinais do motor BB+MA14 (SignalAlert)
// ------------------------------------------------------------
// Substitui `telegramNotifier`. NÃO envia nada por Telegram:
// apenas grava o sinal (Base44 entities ou modo local).
// ============================================================

import { base44 } from '@/api/base44Client';

/**
 * Grava um SignalAlert. Não faz entrega externa.
 * @param {object} signal sinal detectado (direction 'buy'|'sell', entryPrice/entry_price, …)
 */
export async function persistSignalAlert(signal) {
  return base44.entities.SignalAlert.create({
    pair: signal.pair,
    direction: signal.direction,
    entry_price: Number(signal.entryPrice ?? signal.entry_price ?? 0),
    signal_time: signal.time || signal.signal_time || new Date().toISOString(),
    confidence: signal.confidence || 85,
    timeframe: signal.timeframe || '5m',
    result: signal.result || 'pending',
  });
}

export default { persistSignalAlert };
