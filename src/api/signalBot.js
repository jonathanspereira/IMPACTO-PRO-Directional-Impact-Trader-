// ============================================================
// signal_bot — agente de IA do Impacto Pro, Gemini por padrão; Groq opcional
// ------------------------------------------------------------
// Substitui o agente Base44 `signal_bot`. Reaproveita as instruções
// de `base44/agents/signal_bot.jsonc` como system prompt. Sem Telegram.
//
// Conversa (mensagens/histórico) e persistência (Base44 entities)
// são responsabilidades SEPARADAS; aqui só geramos a resposta do LLM.
// ============================================================

import { groqChat, hasGroq } from './groqClient.js';
import { geminiChat, hasGemini } from './geminiClient.js';
// signal_bot.jsonc é JSON puro com extensão .jsonc; carregar como texto.
import signalBotRaw from '../../base44/agents/signal_bot.jsonc?raw';

export const SIGNAL_BOT_AGENT_NAME = 'signal_bot';

function useGemini() {
  return String(import.meta.env?.VITE_AI_PROVIDER || 'gemini').toLowerCase() === 'gemini';
}
function hasConfiguredAI() { return useGemini() ? hasGemini() : hasGroq(); }

function safeParse(raw, fallback = {}) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

export const signalBotConfig = safeParse(signalBotRaw, {});
export const SIGNAL_BOT_INSTRUCTIONS = signalBotConfig.instructions || '';

const AJUDA_FALLBACK =
  'Comandos: /sinais — listar sinais recentes; /ajuda — ver comandos e regras. ' +
  'Motor BB(20,2.0)+MA14; janela de notícias 12h–18h UTC bloqueada; SL 10 pips / TP 15 pips; risco 1%–2%.';

function formatRecentSignals(recentSignals = []) {
  if (!Array.isArray(recentSignals) || recentSignals.length === 0) {
    return 'Nenhum sinal recente registrado.';
  }
  return recentSignals
    .slice(0, 20)
    .map((s) => {
      const dir = s.direction === 'buy' ? 'COMPRA 🟢' : s.direction === 'sell' ? 'VENDA 🔴' : s.direction || '—';
      return `• ${s.pair || s.asset || '—'} ${dir} @ ${s.entry_price ?? s.entryPrice ?? '—'} ` +
        `(${s.timeframe || '5m'}, conf ${s.confidence ?? '—'}%, ${s.result || 'pending'}, ` +
        `${s.signal_time || s.created_date || ''})`;
    })
    .join('\n');
}

function normalizeHistory(history = []) {
  return (Array.isArray(history) ? history : [])
    .filter((m) => m && m.content)
    .map((m) => ({
      role: m.role === 'assistant' || m.role === 'system' ? (m.role === 'system' ? 'system' : 'assistant') : 'user',
      content: String(m.content),
    }))
    .filter((m) => m.role !== 'system'); // system só no início
}

/**
 * Gera a resposta do signal_bot via provedor configurado (Gemini por padrão).
 * @param {string} userMessage texto do usuário (pode ser /sinais, /ajuda, sinal…)
 * @param {object} opts
 *   - history: [{role,content}] conversa anterior
 *   - recentSignals: SignalAlert[] para /sinais (app pode injetar; senão o bot usa o que recebeu)
 *   - temperature
 */
export async function signalBotReply(userMessage, opts = {}) {
  const { history = [], recentSignals = [], temperature = 0.4 } = opts;

  if (!hasConfiguredAI()) {
    throw new Error(useGemini()
      ? 'signal_bot (Gemini) não configurado: defina VITE_GEMINI_PROXY_URL e GEMINI_API_KEY no proxy.'
      : 'signal_bot (Groq) não configurado: defina VITE_GROQ_PROXY_URL ou VITE_GROQ_API_KEY.');
  }

  const text = String(userMessage || '').trim();
  const lower = text.toLowerCase();

  let system = (SIGNAL_BOT_INSTRUCTIONS ||
    'Você é o agente signal_bot do Impacto Pro. Responda em português do Brasil, objetivo, com gestão de risco.') +
    '\n\nNUNCA invente dados de mercado; use apenas sinais fornecidos. Não é recomendação financeira.';

  // /ajuda — resposta garantida pelas instruções; ainda assim deixamos o LLM formatar.
  if (lower === '/ajuda' || lower.startsWith('/ajuda ')) {
    system += `\n\nO usuário pediu /ajuda. Explique os comandos e o funcionamento. Contexto:\n${AJUDA_FALLBACK}`;
  }

  // /sinais — injeta sinais recentes reais do app.
  if (lower === '/sinais' || lower.startsWith('/sinais ')) {
    system += `\n\nSinais recentes (SignalAlert) para o comando /sinais:\n${formatRecentSignals(recentSignals)}`;
  }

  const messages = [
    { role: 'system', content: system },
    ...normalizeHistory(history),
    { role: 'user', content: text || 'Olá' },
  ];

  return useGemini() ? geminiChat(messages, { temperature }) : groqChat(messages, { temperature });
}

export default { signalBotReply, SIGNAL_BOT_AGENT_NAME, signalBotConfig };
