// Motor de IA de inteligência econômica (Gemini gratuito por padrão). 
// Lê notícias COLETADAS (não internet); separa fatos/expectativas/hipóteses;
// classifica impacto; identifica ativos; NÃO dá buy/sell só por notícia;
// NÃO inventa; informa insuficiência; só diz "probabilidade" com histórico validado.
import { llmChat, hasLLM, parseJson } from './groq.js';

export const IMPACT_LEVELS = ['IMPACTO_MUITO_ALTO', 'IMPACTO_ALTO', 'IMPACTO_MODERADO', 'IMPACTO_BAIXO'];

const SYSTEM = `Você é um analista de inteligência financeira e econômica internacional do sistema GLOBAL MARKET INTELLIGENCE AI.
Responda em PORTUGUÊS do Brasil. Use SOMENTE as informações fornecidas. NUNCA invente notícias, cotações, datas, fontes ou números.
SEPARA explicitamente:
- facts: fatos CONFIRMADOS pela fonte;
- expectations: expectativas do mercado / consenso (se presentes; senão []);
- hypotheses: hipóteses de análise suas (claramente hipóteses; senão []).
Classifique impacto em EXATAMENTE um de: IMPACTO_MUITO_ALTO, IMPACTO_ALTO, IMPACTO_MODERADO, IMPACTO_BAIXO.
Identifique ativos potencialmente afetados e EXPLIQUE o motivo. NÃO determine COMPRA ou VENDA apenas pela notícia; indique se há confirmação pela reação de preços/juros/moedas/índices quando os dados fornecidos permitirem.
NÃO apresente probabilidade de acerto sem histórico estatístico validado fornecido. Informe quando não houver confirmação suficiente.
Retorne APENAS JSON válido.`;

/** Analisa uma notícia já coletada. Sem LLM → status unprocessed (nada inventado). */
export async function analyzeNews(item, { marketContext = null } = {}) {
  const base = {
    news_id: item.id || null,
    title: item.title || null,
    source: item.source_name || item.source || null,
    source_url: item.link || item.source_url || null,
    published_at: item.published_at || null,
    fetched_at: item.fetched_at || null,
  };
  if (!hasLLM()) return { ...base, ai_status: 'unprocessed', note: 'LLM (GEMINI_API_KEY) indisponível; nada inferido.' };

  const prompt = `Analise esta notícia econômica. Responda JSON com:
{"impact":"IMPACTO_MUITO_ALTO|IMPACTO_ALTO|IMPACTO_MODERADO|IMPACTO_BAIXO",
 "affected_assets":[{"asset":"...","reason":"...","direction_hint":"compra|venda|neutro|indefinido","confirmed_by_price":false}],
 "facts":["..."],"expectations":["..."],"hypotheses":["..."],
 "central_bank_decision":false,"volatility_risk":false,
 "forex_pairs":["EURUSD",...],"summary":"...","confirmation":"confirmado|parcial|sem_confirmacao"}
NOTÍCIA:
Título: ${item.title}
Fonte: ${item.source_name || item.source}
Publicado: ${item.published_at}
Resumo: ${item.summary || ''}
CONTEXTO DE MERCADO (se houver; não invente): ${marketContext ? JSON.stringify(marketContext).slice(0, 1500) : 'não fornecido'}`;

  try {
    const out = await llmChat([{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }], { jsonMode: true });
    const parsed = parseJson(out) || {};
    return {
      ...base,
      ai_status: 'processed',
      impact: IMPACT_LEVELS.includes(parsed.impact) ? parsed.impact : 'IMPACTO_BAIXO',
      affected_assets: Array.isArray(parsed.affected_assets) ? parsed.affected_assets : [],
      facts: Array.isArray(parsed.facts) ? parsed.facts : [],
      expectations: Array.isArray(parsed.expectations) ? parsed.expectations : [],
      hypotheses: Array.isArray(parsed.hypotheses) ? parsed.hypotheses : [],
      central_bank_decision: Boolean(parsed.central_bank_decision),
      volatility_risk: Boolean(parsed.volatility_risk),
      forex_pairs: Array.isArray(parsed.forex_pairs) ? parsed.forex_pairs : [],
      summary: parsed.summary || null,
      confirmation: parsed.confirmation || 'sem_confirmacao',
      buy_sell_from_news_alone: false, // nunca
    };
  } catch (e) {
    return { ...base, ai_status: 'error', error: String(e.message || e), note: 'nada inferido' };
  }
}

/** Relatório automático de mercado a partir de notícias + dados REAIS já coletados. */
export async function generateMarketReport({ news = [], indicators = [], quotes = [], decisions = [], since = null } = {}) {
  if (!hasLLM()) return { ai_status: 'unprocessed', note: 'LLM indisponível', generated_at: new Date().toISOString() };
  const prompt = `Gere um RELATÓRIO DE MERCADO objetivo em português. NÃO invente dados; use só o fornecido. Separe fatos, expectativas, hipóteses. Não dê recomendação de compra/venda baseada só em notícia. JSON:
{"headline":"...","summary":"...","key_facts":["..."],"market_movers":["..."],"central_bank_watch":["..."],"risks":["..."],"sectors_pairs":["..."],"confirmation":"..."}
NOTÍCIAS (${news.length}): ${JSON.stringify(news.slice(0, 40)).slice(0, 6000)}
INDICADORES (${indicators.length}): ${JSON.stringify(indicators.slice(0, 40)).slice(0, 4000)}
COTAÇÕES (${quotes.length}): ${JSON.stringify(quotes.slice(0, 40)).slice(0, 3000)}
DECISÕES BC (${decisions.length}): ${JSON.stringify(decisions.slice(0, 20)).slice(0, 2000)}
PERÍODO: ${since || 'n/a'}`;
  try {
    const out = await groqChat([{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }], { jsonMode: true, maxTokens: 3000 });
    return { ai_status: 'processed', generated_at: new Date().toISOString(), ...(parseJson(out) || {}) };
  } catch (e) { return { ai_status: 'error', error: String(e.message || e), generated_at: new Date().toISOString() }; }
}
