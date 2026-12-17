// ============================================================
// Groq — provedor de IA GRATUITO (OpenAI-compatible)
// ------------------------------------------------------------
// Substitui o agente de IA do Base44 (`integrations.Core.InvokeLLM`
// + agente `signal_bot`). NÃO usa créditos Base44.
//
//   • API: https://api.groq.com/openai/v1/chat/completions
//   • Chave gratuita: https://console.groq.com/keys
//   • Modelos free (ex.): openai/gpt-oss-120b (padrão).
//
// ┌─────────────────────────────────────────────────────────────┐
// │ SEGURANÇA (app é SPA estática!)                              │
// │ `VITE_GROQ_API_KEY` é EMBUTIDA no bundle público no build.   │
// │ NUNCA use em produção assim. Em produção defina             │
// │ `VITE_GROQ_PROXY_URL` apontando para o proxy server-side     │
// │ (`groq-proxy/`), que guarda `GROQ_API_KEY` no servidor.      │
// └─────────────────────────────────────────────────────────────┘
//
// Limite Groq free tier: rate limits (429).
// BROWSER SEARCH embutido em `openai/gpt-oss-*` (`tools:[{type:'browser_search'}]`, `tool_choice:'required'`, server-side, Exa).
// `add_context_from_internet` → browser search; browser search NÃO combina com structured outputs → 2 passos.
// ============================================================

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

// Modelo padrão gratuito e robusto para JSON + português.
export const GROQ_DEFAULT_MODEL = 'openai/gpt-oss-120b';
// Modelos que suportam Browser Search (Groq built-in):
export const GROQ_BROWSER_SEARCH_MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'openai/gpt-oss-safeguard-20b'];
export const GROQ_BROWSER_SEARCH_DEFAULT_MODEL = 'openai/gpt-oss-120b';
export function getGroqBrowserSearchModel() {
  const m = (ENV.VITE_GROQ_BROWSER_SEARCH_MODEL || GROQ_BROWSER_SEARCH_DEFAULT_MODEL).trim();
  return GROQ_BROWSER_SEARCH_MODELS.includes(m) ? m : GROQ_BROWSER_SEARCH_DEFAULT_MODEL;
}

const ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};

export function getGroqApiKey() {
  return (ENV.VITE_GROQ_API_KEY || '').trim();
}

export function getGroqModel() {
  const m = (ENV.VITE_GROQ_MODEL || GROQ_DEFAULT_MODEL).trim() || GROQ_DEFAULT_MODEL;
  // NUNCA usar modelo de classificação/safeguard como chat.
  if (isClassificationModel(m)) return GROQ_DEFAULT_MODEL;
  // NUNCA devolver nome NÃO-Groq (gemini/claude/gpt-4o...) como modelo Groq → 404.
  // Para usar Gemini, defina VITE_AI_PROVIDER=gemini; NÃO VITE_GROQ_MODEL=gemini-*.
  if (m.startsWith('gemini') || m.startsWith('claude') || m.startsWith('gpt-4') || m.startsWith('gpt_')) return GROQ_DEFAULT_MODEL;
  return m;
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
    ...(opts.maxCompletionTokens ? { max_completion_tokens: opts.maxCompletionTokens } : {}),
    ...(opts.topP != null ? { top_p: opts.topP } : {}),
    ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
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
      let errorPayload = null;
      try { errorPayload = await res.json(); detail = errorPayload?.error?.message || errorPayload?.message || ''; }
      catch { try { detail = await res.text(); } catch { /* ignore */ } }
      const e = new Error(detail || `Groq HTTP ${res.status}`);
      e.status = res.status; e.provider = 'groq';
      e.retryAfterSeconds = Number(errorPayload?.retryAfterSeconds || res.headers.get('Retry-After') || 0) || null;
      e.retryAt = errorPayload?.retryAt || null;
      // marca failed_generation para retry
      e.failedGeneration = isFailedGeneration(detail) || isFailedGeneration(e.message);
      throw e;
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content ?? '';
  };

  // Groq BROWSER SEARCH (built-in): tools:[{type:'browser_search'}], tool_choice:'required'.
  // NOTA: browser search NÃO é compatível com structured outputs.
  if (opts.browserSearch) {
    const bs = { ...baseBody, tools: [{ type: 'browser_search' }], tool_choice: 'required' };
    delete bs.response_format;
    return await doRequest(bs);
  }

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
 *   • `add_context_from_internet` → Groq BROWSER SEARCH (`openai/gpt-oss-*`);
 *     browser search NOT compatible with structured outputs → 2 passos; não inventa.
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

  // `add_context_from_internet` agora usa GROQ BROWSER SEARCH (openai/gpt-oss-*);
  // instrução anti-invenção permanece, mas NÃO dizer "sem internet".
  if (add_context_from_internet) {
    systemPrompt +=
      '\n\nUse busca web (Groq browser_search) quando disponível; NUNCA invente manchetes, cotações ou dados "mais recentes"; ' +
      'cite fontes; indique quando faltar informação; grounding != verificação.';
  }

  if (file_urls && (Array.isArray(file_urls) ? file_urls.length : true)) {
    systemPrompt +=
      '\n\n(Arquivos anexados não são suportados pela integração Groq; responda com base no texto.)';
  }

  const wantsJson = Boolean(response_json_schema);
  // Groq BROWSER SEARCH + JSON: NOT compatible → 2 passos. Também `add_context_from_internet`.
  const useBrowserSearch = Boolean(add_context_from_internet);
  const browserModel = useBrowserSearch ? getGroqBrowserSearchModel() : undefined;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: String(prompt) },
  ];

  // ── Passo 1 (web search): SEM structured outputs. ──────────
  let searchText = null;
  if (useBrowserSearch) {
    try {
      searchText = await groqChat(
        [{ role: 'user', content: String(prompt) + '\n\nPesquise na web; responda com informações reais e fontes; não invente.' }],
        { model: browserModel, browserSearch: true, temperature: 1, maxCompletionTokens: max_tokens || maxTokens || 2048 }
      );
    } catch { searchText = null; } // segue sem web (honesto)
  }

  // ── `wantsJson` + browser search → 2 passos. ───────────────
  const jsonModel = model || undefined;
  let jsonMessages = messages;
  if (wantsJson) {
    systemPrompt += schemaInstruction(response_json_schema); // já embutido acima; reforça
  }
  if (useBrowserSearch && searchText) {
    jsonMessages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `${prompt}\n\n--- INFORMAÇÕES DA WEB (Groq browser_search; use; não invente; cite fonte) ---\n${searchText}` },
    ];
  } else {
    jsonMessages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: String(prompt) }];
  }

  // ── Resposta final. ────────────────────────────────────────
  let content;
  if (!wantsJson) {
    // sem JSON: browser search numa só chamada
    if (useBrowserSearch && !searchText) {
      return await groqChat(jsonMessages.filter((m) => m.role === 'user'), { model: browserModel, browserSearch: true, temperature: 1, maxCompletionTokens: max_tokens || maxTokens || 2048 });
    }
    content = useBrowserSearch ? searchText : await groqChat(jsonMessages, { model: jsonModel, temperature: typeof temperature === 'number' ? temperature : undefined, maxTokens: max_tokens || maxTokens || undefined });
    return content;
  }

  // JSON estruturado (SEM browser_search nesta chamada).
  try {
    content = await groqChat(jsonMessages, {
      model: jsonModel,
      temperature: typeof temperature === 'number' ? temperature : undefined,
      maxTokens: max_tokens || maxTokens || undefined,
      jsonMode: true,
    });
  } catch (genErr) {
    if (isFailedGeneration(genErr?.message)) {
      const e = new Error('Groq não conseguiu gerar JSON válido (failed_generation). Simplifique o schema/pedido.');
      e.provider = 'groq'; e.failedGeneration = true; e.cause = genErr; throw e;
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
