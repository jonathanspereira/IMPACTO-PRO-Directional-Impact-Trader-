// ============================================================
// Gemini API (Google) — provider de IA com WEB SEARCH + JSON.
//   POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
//   header X-goog-api-key (NUNCA no frontend em produção; use proxy/backend)
//   Google Search grounding: não disponível no nível gratuito do Gemini 3.8 Flash; não simular pesquisa.
//   JSON: generationConfig.responseMimeType='application/json' + responseSchema
// NOTA: google_search + responseMimeType JSON não combinam numa só chamada → 2 passos.
// ============================================================

const ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
export const GEMINI_DEFAULT_MODEL = 'gemini-3.8-flash';

function key() { return (ENV.VITE_GEMINI_API_KEY || '').trim(); }
function proxy() { return (ENV.VITE_GEMINI_PROXY_URL || '').trim().replace(/\/+$/, ''); }
export function hasGemini() { return Boolean(proxy() || key()); }
export function getGeminiModel() { return (ENV.VITE_GEMINI_MODEL || GEMINI_DEFAULT_MODEL).trim() || GEMINI_DEFAULT_MODEL; }

const BASE44_HINTS = new Set(['gemini_3_8_flash', 'gemini_2_flash', 'gemini', 'gpt_4o', 'gpt-4o', 'claude', 'sonnet', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant']);
function resolveModel(m) {
  const s = (m || '').trim();
  if (!s || BASE44_HINTS.has(s) || s.startsWith('llama') || s.startsWith('gpt') || s.startsWith('groq/')) return getGeminiModel();
  return s; // id Gemini explícito (gemini-2.5-flash, gemini-flash-latest, gemini-2.5-pro...)
}

function stripFences(t = '') { return String(t).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim(); }
function extractJson(text) {
  const s = stripFences(text); const a = s.indexOf('{'); const b = s.lastIndexOf('}'); const c = s.indexOf('['); const d = s.lastIndexOf(']');
  try { if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1)); } catch { /* */ }
  try { if (c >= 0 && d > c) return JSON.parse(s.slice(c, d + 1)); } catch { /* */ }
  return JSON.parse(s);
}

// Converte schema (minúsculo Base44) → Gemini `responseSchema`. Mantém subconjunto seguro.
function toGeminiSchema(schema) {
  if (!schema) return null;
  const conv = (s) => {
    if (!s || typeof s !== 'object') return {};
    const o = {};
    if (s.type) o.type = s.type.toUpperCase();
    if (s.description) o.description = s.description;
    if (Array.isArray(s.enum)) o.enum = s.enum;
    if (s.items) o.items = conv(s.items);
    if (s.properties) { o.properties = {}; for (const [k, v] of Object.entries(s.properties)) o.properties[k] = conv(v); }
    if (Array.isArray(s.required)) o.required = s.required;
    return o;
  };
  return conv(schema);
}

async function generate(contents, { systemInstruction, tools, generationConfig, model } = {}) {
  if (!hasGemini()) throw new Error('Gemini não configurada: defina GEMINI_API_KEY no backend/proxy (nunca no frontend em produção).');
  const base = proxy() || BASE;
  const url = `${base}/models/${resolveModel(model)}:generateContent`;
  const body = { contents, ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}), ...(tools ? { tools } : {}), ...(generationConfig ? { generationConfig } : {}) };
  const headers = { 'Content-Type': 'application/json' };
  if (!proxy() && key()) headers['X-goog-api-key'] = key(); // com proxy, chave fica no servidor
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) { const t = await res.text().catch(() => ''); const e = new Error(`Gemini HTTP ${res.status} ${t.slice(0, 200)}`); e.status = res.status; e.provider = 'gemini'; throw e; }
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join('');
  return { text, raw: data, grounding: data?.candidates?.[0]?.groundingMetadata || null };
}

/** Chat genérico usado pelo agente signal_bot quando Gemini é o provedor ativo. */
export async function geminiChat(messages = [], opts = {}) {
  const systemInstruction = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
  const contents = messages.filter((m) => m.role !== 'system').map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }));
  const generationConfig = {
    temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.3,
    ...(opts.maxTokens ? { maxOutputTokens: opts.maxTokens } : {}),
    ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {}),
  };
  const out = await generate(contents, { systemInstruction, generationConfig, model: opts.model });
  return out.text;
}

/**
 * Substituto drop-in de `base44.integrations.Core.InvokeLLM` (provider Gemini).
 */
export async function invokeLLM(options = {}) {
  const { prompt = '', response_json_schema = null, add_context_from_internet = false, model = null, temperature = null, max_tokens = null, maxTokens = null, system = null, file_urls = null } = options;
  if (!String(prompt).trim()) throw new Error('InvokeLLM: `prompt` é obrigatório.');
  if (!hasGemini()) throw new Error('Gemini não configurada: defina VITE_GEMINI_PROXY_URL (proxy) ou GEMINI_API_KEY/VITE_GEMINI_API_KEY (não no frontend em produção).');

  if (add_context_from_internet) {
    const e = new Error('Busca Google Search (grounding) não está disponível no nível gratuito do Gemini 3.8 Flash. Esta análise não foi executada sem pesquisa.');
    e.provider = 'gemini'; e.code = 'grounding_unavailable'; throw e;
  }

  let systemInstruction = system || 'Você é um analista de inteligência financeira e econômica internacional. Português do Brasil. NUNCA invente dados/notícias/cotações; se não souber, diga. Não é recomendação financeira.';
  const userContent = String(prompt) + (file_urls ? '\n(arquivos não suportados nesta integração)' : '');

  // No nível gratuito, Google Search grounding não é oferecido para este modelo.
  // Não simular pesquisa nem continuar silenciosamente sem fontes.
  const groundedText = userContent;

  const wantsJson = Boolean(response_json_schema);
  const generationConfig = { temperature: typeof temperature === 'number' ? temperature : 0.2, ...(max_tokens || maxTokens ? { maxOutputTokens: max_tokens || maxTokens } : {}) };
  if (wantsJson) { generationConfig.responseMimeType = 'application/json'; const schema = toGeminiSchema(response_json_schema); if (schema) generationConfig.responseSchema = schema; }

  // Passo 2: geração final (com JSON se pedido). tools de search NÃO junto com JSON.
  let contentsText = wantsJson ? `${groundedText}\n\nResponda APENAS JSON válido conforme o schema.` : groundedText;
  const out = await generate([{ role: 'user', parts: [{ text: contentsText }] }], { systemInstruction, generationConfig, model });

  if (!wantsJson) return out.text;
  try { return extractJson(out.text); } catch {
    // retry simples
    const retry = await generate([{ role: 'user', parts: [{ text: contentsText + '\nReemita SOMENTE JSON válido.' }] }], { systemInstruction, generationConfig: { ...generationConfig, temperature: 0 }, model });
    return extractJson(retry.text);
  }
}

export default { invokeLLM, geminiChat, hasGemini, getGeminiModel };
