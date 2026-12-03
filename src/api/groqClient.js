// ============================================================
// Groq — provedor de IA GRATUITO (OpenAI-compatible)
// ------------------------------------------------------------
// Substitui o agente de IA do Base44 (`integrations.Core.InvokeLLM`
// + agente `signal_bot`). NÃO usa créditos Base44.
//
//   • API: https://api.groq.com/openai/v1/chat/completions
//   • Chave gratuita: https://console.groq.com/keys
//   • Modelos free (ex.): llama-3.3-70b-versatile (padrão),
//     llama-3.1-8b-instant, gemma2-9b-it, mixtral-8x7b-32768.
//
// ┌─────────────────────────────────────────────────────────────┐
// │ SEGURANÇA (app é SPA estática!)                              │
// │ `VITE_GROQ_API_KEY` é EMBUTIDA no bundle público no build.   │
// │ NUNCA use em produção assim. Em produção defina             │
// │ `VITE_GROQ_PROXY_URL` apontando para o proxy server-side     │
// │ (`groq-proxy/`), que guarda `GROQ_API_KEY` no servidor.      │
// └─────────────────────────────────────────────────────────────┘
//
// Limite Groq free tier: rate limits por minuto/dia (HTTP 429) e
// sem web search embutido. `add_context_from_internet` do Base44
// NÃO tem equivalente gratuito → no-op honesto (ver invokeLLM).
// ============================================================

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

// Modelo padrão gratuito e robusto para JSON + português.
export const GROQ_DEFAULT_MODEL = 'llama-3.3-70b-versatile';

const ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};

export function getGroqApiKey() {
  return (ENV.VITE_GROQ_API_KEY || '').trim();
}

export function getGroqModel() {
  const m = (ENV.VITE_GROQ_MODEL || GROQ_DEFAULT_MODEL).trim() || GROQ_DEFAULT_MODEL;
  // NUNCA usar modelos de classificação/safeguard como modelo de chat.
  return isClassificationModel(m) ? GROQ_DEFAULT_MODEL : m;
}

/**
 * Modelos Groq de CLASSIFICAÇÃO de texto / safeguard NÃO servem para chat
 * completions. Eles exigem "a single user message" (sem system) e rejeitam
 * nosso formato `[system, user]` →
 *   "messages must contains a single user message for text classification models".
 * Causa típica: `VITE_GROQ_MODEL`/`GROQ_MODEL`/`model` apontando para
 *   meta-llama/llama-prompt-guard-2-*, meta-llama/Llama-Guard-4-12B,
 *   openai/gpt-oss-safeguard-20b, *-classifier, *-moderation, etc.
 */
export function isClassificationModel(name) {
  const s = String(name || '').toLowerCase();
  if (!s) return false;
  return (
    s.includes('guard') ||
    s.includes('prompt-guard') ||
    s.includes('safeguard') ||
    s.includes('safe-guard') ||
    s.includes('classif') ||
    s.includes('moderation') ||
    s.includes('injection') ||
    s.includes('content-safety') ||
    s.endsWith('-classifier') ||
    /prompt[\s_-]?attack/.test(s)
  );
}

export function getGroqProxyUrl() {
  return (ENV.VITE_GROQ_PROXY_URL || '').trim().replace(/\/+$/, '');
}

/** Há como chamar a Groq? (proxy server-side OU chave direta dev) */
export function hasGroq() {
  return Boolean(getGroqProxyUrl() || getGroqApiKey());
}

/** true se está usando proxy (chave fica no servidor). */
export function usingGroqProxy() {
  return Boolean(getGroqProxyUrl());
}

const DEFAULT_SYSTEM =
  'Você é o agente de IA do Impacto Pro (Directional Impact Trader). ' +
  'Responda SEMPRE em português do Brasil, de forma clara, objetiva, correta e honesta. ' +
  'Nunca invente dados de mercado, cotações, notícias ou resultados; se não souber, diga. ' +
  'Você auxilia análise; NÃO é recomendação financeira. Lembre risco (1%–2% por operação).';

// Base44 usa nomes próprios (ex.: gemini_3_8_flash); Groq não. Ignorar.
const BASE44_MODEL_HINTS = new Set([
  'gemini_3_8_flash',
  'gemini_2_flash',
  'gemini',
  'gpt_4o',
  'gpt-4o',
  'claude',
  'sonnet',
]);

function resolveModel(requested) {
  const m = (requested || '').trim();
  if (!m || BASE44_MODEL_HINTS.has(m) || m.startsWith('gemini') || m.startsWith('gpt')) {
    return getGroqModel();
  }
  // Nome próprio: só aceita se NÃO for modelo de classificação/safeguard.
  if (isClassificationModel(m)) return getGroqModel();
  // Só aceita nome de modelo Groq se explicitamente um id Groq (heurística leve).
  return m;
}

function buildUrl() {
  const proxy = getGroqProxyUrl();
  if (proxy) return `${proxy}/v1/chat/completions`;
  return `${GROQ_BASE_URL}/chat/completions`;
}

/**
 * Chamada crua à Groq chat completions. Retorna o `content` da resposta.
 * @param {Array<{role:string,content:string}>} messages
 */
export async function groqChat(messages, opts = {}) {
  if (!hasGroq()) {
    throw new Error(
      'Groq não configurada: defina VITE_GROQ_PROXY_URL (recomendado) ou VITE_GROQ_API_KEY. Chave gratuita em https://console.groq.com/keys'
    );
  }

  const proxy = usingGroqProxy();
  const headers = { 'Content-Type': 'application/json' };
  // Com proxy, NÃO envie a chave do navegador; o servidor injeta.
  if (!proxy && getGroqApiKey()) headers.Authorization = `Bearer ${getGroqApiKey()}`;

  const baseBody = {
    model: resolveModel(opts.model || getGroqModel()),
    messages,
    temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.3,
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
    ...(opts.stream === true ? { stream: true } : { stream: false }),
  };

  const doRequest = async (body) => {
    let res;
    try {
      res = await fetch(buildUrl(), { method: 'POST', headers, body: JSON.stringify(body), signal: opts.signal });
    } catch (netErr) {
      throw new Error(`Falha de rede ao contatar a Groq${proxy ? ' via proxy' : ''}: ${netErr.message}`);
    }
    if (!res.ok) {
      let detail = '';
      try { const j = await res.json(); detail = j?.error?.message || j?.message || ''; }
      catch { try { detail = await res.text(); } catch { /* ignore */ } }
      const e = new Error(detail || `Groq HTTP ${res.status}`);
      e.status = res.status; e.provider = 'groq';
      // marca failed_generation para retry
      e.failedGeneration = isFailedGeneration(detail) || isFailedGeneration(e.message);
      throw e;
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content ?? '';
  };

  // JSON mode primeiro
  const body = opts.jsonMode ? { ...baseBody, response_format: { type: 'json_object' } } : baseBody;
  try {
    return await doRequest(body);
  } catch (err) {
    // ── Groq `failed_generation`: retry ONCE, mais simples ──
    // temperature=0 + DROP response_format; parser local extrai JSON (não inventa).
    if (err?.failedGeneration || isFailedGeneration(err?.message)) {
      const retry = { ...baseBody, temperature: 0 };
      delete retry.response_format;
      return await doRequest(retry);
    }
    throw err;
  }
}

/** Detecta erro Groq `failed_generation` / 'Failed to generate JSON'. */
export function isFailedGeneration(msg) {
  const s = String(msg || '').toLowerCase();
  return s.includes('failed_generation') || s.includes('failed to generate json') || s.includes('failed to generate');
}

// ── JSON robusto ────────────────────────────────────────────
function stripFences(text) {
  return String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function extractJsonSubstring(text) {
  const s = stripFences(text);
  // tenta objeto {...}
  const oStart = s.indexOf('{');
  const oEnd = s.lastIndexOf('}');
  if (oStart !== -1 && oEnd !== -1 && oEnd > oStart) {
    try { return JSON.parse(s.slice(oStart, oEnd + 1)); } catch { /* fallthrough */ }
  }
  // tenta array [...]
  const aStart = s.indexOf('[');
  const aEnd = s.lastIndexOf(']');
  if (aStart !== -1 && aEnd !== -1 && aEnd > aStart) {
    try { return JSON.parse(s.slice(aStart, aEnd + 1)); } catch { /* fallthrough */ }
  }
  // tenta direto
  return JSON.parse(s);
}

function unwrapArray(parsed, schema) {
  if (schema?.type !== 'array') return parsed;
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    for (const key of ['items', 'results', 'data', 'candles', 'array', 'list']) {
      if (Array.isArray(parsed[key])) return parsed[key];
    }
    const firstArray = Object.values(parsed).find((v) => Array.isArray(v));
    if (firstArray) return firstArray;
  }
  return [];
}

function schemaInstruction(schema) {
  const isArray = schema?.type === 'array';
  const base =
    '\n\nResponda APENAS com JSON válido, sem markdown, sem texto antes/depois, ' +
    'seguindo EXATAMENTE este JSON Schema:\n' +
    JSON.stringify(schema, null, 0);
  if (isArray) {
    return (
      base +
      '\n\nA lista deve vir dentro de um objeto no formato {"items": [ ... ]} ' +
      '(a propriedade "items" contém o array exigido pelo schema).'
    );
  }
  return base + '\n\nA resposta deve ser um único objeto JSON (não array).';
}

/**
 * Substituto drop-in de `base44.integrations.Core.InvokeLLM`.
 *
 * Compatível com o subconjunto usado no app:
 *   { prompt, response_json_schema, add_context_from_internet,
 *     model, temperature, max_tokens, file_urls, system }
 *
 * Retorna:
 *   • sem `response_json_schema`: string (conteúdo da resposta);
 *   • com `response_json_schema`: objeto/array parseado (conforme schema).
 *
 * Notas honestas:
 *   • `model` do Base44 (ex.: gemini_3_8_flash) é IGNORADO → modelo Groq.
 *   • `add_context_from_internet` é NO-OP (Groq free não tem web search);
 *     o modelo é instruído a não inventar notícias/cotações.
 *   • `file_urls` não é suportado (Groq visão não está no escopo gratuito aqui).
 */
export async function invokeLLM(options = {}) {
  const {
    prompt = '',
    response_json_schema = null,
    add_context_from_internet = false,
    model = null,
    temperature = null,
    max_tokens = null,
    maxTokens = null,
    file_urls = null,
    system = null,
  } = options;

  if (!prompt || !String(prompt).trim()) {
    throw new Error('InvokeLLM: `prompt` é obrigatório.');
  }

  let systemPrompt = (system && String(system)) || DEFAULT_SYSTEM;

  if (add_context_from_internet) {
    systemPrompt +=
      '\n\nIMPORTANTE: você NÃO tem acesso à internet em tempo real nesta chamada. ' +
      'Não invente manchetes, cotações ou dados "mais recentes"; use apenas o que está no pedido ' +
      'e indique quando faltar informação atual.';
  }

  if (file_urls && (Array.isArray(file_urls) ? file_urls.length : true)) {
    systemPrompt +=
      '\n\n(Arquivos anexados não são suportados pela integração Groq; responda com base no texto.)';
  }

  const wantsJson = Boolean(response_json_schema);
  if (wantsJson) systemPrompt += schemaInstruction(response_json_schema);

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: String(prompt) },
  ];

  let content;
  try {
    content = await groqChat(messages, {
      model: model || undefined,
      temperature: typeof temperature === 'number' ? temperature : undefined,
      maxTokens: max_tokens || maxTokens || undefined,
      jsonMode: wantsJson, // Groq exige "json" nas mensagens; system já contém.
    });
  } catch (genErr) {
    // `failed_generation` persistente após retry → NÃO inventa; erro honesto.
    if (isFailedGeneration(genErr?.message)) {
      const e = new Error('Groq não conseguiu gerar JSON válido (failed_generation). Simplifique o schema/pedido.');
      e.provider = 'groq'; e.failedGeneration = true; e.cause = genErr;
      throw e;
    }
    throw genErr;
  }

  if (!wantsJson) return content;

  let parsed;
  try {
    parsed = extractJsonSubstring(content);
  } catch (err) {
    // uma segunda tentativa de reparo honesta
    const repair = await groqChat(
      [
        { role: 'system', content: systemPrompt + '\n\nSua resposta anterior não era JSON válido. Reemita SOMENTE o JSON.' },
        { role: 'user', content: String(prompt) },
        { role: 'assistant', content: content },
        { role: 'user', content: 'Reemita agora SOMENTE o JSON válido.' },
      ],
      { model: model || undefined, jsonMode: true, temperature: 0 }
    );
    try {
      parsed = extractJsonSubstring(repair);
    } catch {
      const e = new Error('Groq retornou JSON inválido para o schema solicitado.');
      e.raw = content;
      e.cause = err;
      throw e;
    }
  }

  return unwrapArray(parsed, response_json_schema);
}

export default { invokeLLM, groqChat, hasGroq, getGroqModel, usingGroqProxy };
