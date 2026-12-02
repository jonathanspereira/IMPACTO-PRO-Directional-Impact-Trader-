// Backend Groq (chave NUNCA no frontend). Reusa provider gratuito.
const GROQ_BASE = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
const KEY = () => (process.env.GROQ_API_KEY || '').trim();
const MODEL = () => (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
export function hasGroq() { return Boolean(KEY()); }

export async function groqChat(messages, opts = {}) {
  if (!hasGroq()) { const e = new Error('GROQ_API_KEY ausente no backend'); e.code = 'no_llm'; throw e; }
  const res = await fetch(`${GROQ_BASE.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY()}` },
    body: JSON.stringify({
      model: opts.model || MODEL(),
      messages,
      temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.2,
      max_tokens: opts.maxTokens || 2000,
      stream: false,
      ...(opts.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) { const t = await res.text().catch(() => ''); const e = new Error(`Groq HTTP ${res.status} ${t.slice(0, 200)}`); e.status = res.status; throw e; }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

export function parseJson(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  try { return JSON.parse(a >= 0 && b > a ? s.slice(a, b + 1) : s); } catch { return null; }
}
