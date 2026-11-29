import { base44 } from '@/api/base44Client';
import { formatAssetPrice } from './constants';
import { formatSaoPaulo } from './datePtBr';

export function formatTelegramSignalMessage(signal) {
  const isBuy = signal.direction === 'buy';
  const dirLabel = isBuy ? 'COMPRA 🟢' : 'VENDA 🔴';
  const pair = signal.pair || 'EURUSD';
  const entryFormatted = formatAssetPrice(Number(signal.entryPrice ?? signal.entry_price), pair);
  const bbLabel = isBuy ? 'BB Upper' : 'BB Lower';
  const bbVal = isBuy ? signal.upperBand : signal.lowerBand;
  const bbFormatted = bbVal !== undefined && bbVal !== null ? formatAssetPrice(Number(bbVal), pair) : '—';
  const maFormatted =
    signal.ma14 !== undefined && signal.ma14 !== null
      ? formatAssetPrice(Number(signal.ma14), pair)
      : '—';
  const timeFormatted = formatSaoPaulo(signal.time || signal.signal_time || new Date(), 'dd/MM/yyyy HH:mm');

  return [
    '🚨 NOVO SINAL DETECTADO',
    `📊 Ativo: ${pair}`,
    `🎯 Direção: ${dirLabel}`,
    `💰 Entrada: ${entryFormatted}`,
    `⏱️ Timeframe: ${signal.timeframe || '5m'}`,
    `⚡ Confiança: ${signal.confidence || 85}%`,
    `📈 ${bbLabel}: ${bbFormatted}`,
    `📉 MA14: ${maFormatted}`,
    `🕒 Horário (BRT): ${timeFormatted}`,
    '✅ 3 velas · ✅ Rompimento de Bollinger · ✅ MA14 confirmando.',
  ].join('\n');
}

/**
 * Grava um SignalAlert e encaminha a mensagem formatada para todas as conversas do agente "signal_bot".
 * Conforme regra do app, sinais gravados mantêm notified_telegram: false por padrão.
 */
export async function dispatchSignalNotification(signal, { persist = true } = {}) {
  let savedAlert = null;
  if (persist) {
    savedAlert = await base44.entities.SignalAlert.create({
      pair: signal.pair,
      direction: signal.direction,
      entry_price: Number(signal.entryPrice ?? signal.entry_price ?? 0),
      signal_time: signal.time || new Date().toISOString(),
      confidence: signal.confidence || 85,
      timeframe: signal.timeframe || '5m',
      notified_telegram: false,
      result: signal.result || 'pending',
    });
  }

  const content = formatTelegramSignalMessage(signal);
  const conversations = await base44.agents.listConversations({ agent_name: 'signal_bot' });

  let deliveredCount = 0;
  if (Array.isArray(conversations) && conversations.length > 0) {
    await Promise.all(
      conversations.map(async (conv) => {
        await base44.agents.addMessage(conv, {
          role: 'user',
          content,
        });
        deliveredCount += 1;
      })
    );
  }

  return {
    savedAlert,
    deliveredCount,
    totalConversations: Array.isArray(conversations) ? conversations.length : 0,
    formattedMessage: content,
  };
}
