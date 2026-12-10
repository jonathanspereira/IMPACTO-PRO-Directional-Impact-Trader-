// Backend Groq (chave NUNCA no frontend). Reusa provider gratuito.
const GROQ_BASE = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
const KEY = () => (process.env.GROQ_API_KEY || '').trim();
const GKEY = () => (process.env.GEMINI_API_KEY || '').trim();
const PROVIDER = () => (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const GMODEL = () => (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
const MODEL = () => (process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim();
export function getAIProvider() { return PROVIDER() === 'gemini' ? 'gemini' : 'groq'; }
export function getAIModel() { return getAIProvider() === 'gemini' ? GMODEL() : MODEL(); }
export function hasLLM() { return getAIProvider() === 'gemini' ? Boolean(GKEY()) : Boolean(KEY()); }
// Compatibilidade com imports antigos; representa o provedor LLM ativo, não apenas Groq.
export const hasGroq = hasLLM;

async function geminiChat(messages, opts = {}) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
  const contents = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const generationConfig = { temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.2, maxOutputTokens: opts.maxTokens || 2000 };
  if (opts.jsonMode) { generationConfig.responseMimeType = 'application/json'; }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GMODEL()}:generateContent`;
  const body = { contents, ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), generationConfig };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GKEY() }, body: JSON.stringify(body) });
  if (!res.ok) { const t = await res.text().catch(() => ''); throw new Error(`Gemini HTTP ${res.status} ${t.slice(0, 200)}`); }
  const data = await res.json();
  return (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
}

export function isFailedGeneration(msg) {
  const s = String(msg || '').toLowerCase();
  return s.includes('failed_generation') || s.includes('failed to generate json') || s.includes('failed to generate');
}

export async function llmChat(messages, opts = {}) {
  if (!hasLLM()) { const e = new Error(PROVIDER() === 'gemini' ? 'GEMINI_API_KEY ausente no backend' : 'GROQ_API_KEY ausente no backend'); e.code = 'no_llm'; throw e; }
  if (PROVIDER() === 'gemini') return geminiChat(messages, opts);
  const url = `${GROQ_BASE.replace(/\/$/, '')}/chat/completions`;
  const baseBody = {
    model: opts.model || MODEL(),
    messages,
    temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.2,
    max_tokens: opts.maxTokens || 2000,
    stream: false,
  };
  const doRequest = async (body) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const t = await res.text().catch(() => ''); const e = new Error(`Groq HTTP ${res.status} ${t.slice(0, 200)}`); e.status = res.status; throw e; }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content ?? '';
  };
  const body = opts.jsonMode ? { ...baseBody, response_format: { type: 'json_object' } } : baseBody;
  try { return await doRequest(body); }
  catch (err) {
    // Groq `failed_generation`: retry ONCE temperature=0 + drop response_format; parser local; nada inventado.
    if (isFailedGeneration(err?.message)) { const retry = { ...baseBody, temperature: 0 }; delete retry.response_format; return await doRequest(retry); }
    throw err;
  }
}

export function parseJson(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  try { return JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s); } catch { return null; }
}

// Alias legado para módulos que ainda importem groqChat.
export const groqChat = llmChat;
