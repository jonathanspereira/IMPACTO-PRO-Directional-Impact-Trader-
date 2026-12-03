// Backend Groq (chave NUNCA no frontend). Reusa provider gratuito.
const GROQ_BASE = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
const KEY = () => (process.env.GROQ_API_KEY || '').trim();
const MODEL = () => (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
export function hasGroq() { return Boolean(KEY()); }

export function isFailedGeneration(msg) {
  const s = String(msg || '').toLowerCase();
  return s.includes('failed_generation') || s.includes('failed to generate json') || s.includes('failed to generate');
}

export async function groqChat(messages, opts = {}) {
  if (!hasGroq()) { const e = new Error('GROQ_API_KEY ausente no backend'); e.code = 'no_llm'; throw e; }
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
