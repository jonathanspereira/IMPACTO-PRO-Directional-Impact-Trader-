import { createClient } from '@base44/sdk';
// IA padrão: Gemini Developer API; Groq permanece como alternativa configurável.
import { invokeLLM as groqInvokeLLM, hasGroq } from './groqClient.js';
import { invokeLLM as geminiInvokeLLM, hasGemini } from './geminiClient.js';
import { signalBotReply } from './signalBot.js';

const APP_ID = import.meta.env?.VITE_BASE44_APP_ID;
const SERVER_URL = import.meta.env?.VITE_BASE44_SERVER_URL;

const STORAGE_PREFIX = 'impacto_pro_local_';

function loadStore(key, fallback) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStore(key, data) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function seedInitialEvents() {
  const now = Date.now();
  const min = 60 * 1000;
  return [
    {
      id: 'evt_seed_1',
      title: 'Payroll Não-Agrícola (NFP)',
      country: 'USD',
      event_date: new Date(now + 8 * min).toISOString(),
      impact: 'high',
      previous: '185K',
      forecast: '195K',
      actual: '',
      currency_pair: 'EUR/USD',
      notes: 'Monitorar desvio acima de 20K em relação à previsão.',
      created_date: new Date(now - 3600 * 1000).toISOString(),
    },
    {
      id: 'evt_seed_2',
      title: 'Decisão Taxa de Juros BCE',
      country: 'EUR',
      event_date: new Date(now + 42 * min).toISOString(),
      impact: 'high',
      previous: '3,25%',
      forecast: '3,00%',
      actual: '',
      currency_pair: 'EUR/USD',
      notes: 'Foco no comunicado sobre próximos cortes.',
      created_date: new Date(now - 7200 * 1000).toISOString(),
    },
    {
      id: 'evt_seed_3',
      title: 'IPCA Mensal (Inflação Brasil)',
      country: 'BRL',
      event_date: new Date(now + 3 * 3600 * 1000).toISOString(),
      impact: 'high',
      previous: '0,44%',
      forecast: '0,48%',
      actual: '',
      currency_pair: 'USD/BRL',
      notes: 'Impacto direto em WDO, WIN e curva DI.',
      created_date: new Date(now - 10800 * 1000).toISOString(),
    },
    {
      id: 'evt_seed_4',
      title: 'Índice PMI Industrial ISM',
      country: 'USD',
      event_date: new Date(now + 26 * 3600 * 1000).toISOString(),
      impact: 'medium',
      previous: '48,7',
      forecast: '49,2',
      actual: '',
      currency_pair: 'USD/JPY',
      notes: 'Acima de 50 indica expansão industrial.',
      created_date: new Date(now - 14400 * 1000).toISOString(),
    },
  ];
}

function createLocalEntity(name, defaultSeed = []) {
  const key = `entity_${name}`;
  const getAll = () => {
    const existing = loadStore(key, null);
    if (existing === null) {
      saveStore(key, defaultSeed);
      return [...defaultSeed];
    }
    return existing;
  };

  const sortList = (items, sort) => {
    if (!sort) return items;
    const desc = sort.startsWith('-');
    const field = desc ? sort.slice(1) : sort;
    return [...items].sort((a, b) => {
      const va = a[field] ?? '';
      const vb = b[field] ?? '';
      if (va < vb) return desc ? 1 : -1;
      if (va > vb) return desc ? -1 : 1;
      return 0;
    });
  };

  return {
    async list(sort, limit) {
      let items = sortList(getAll(), sort);
      if (typeof limit === 'number') items = items.slice(0, limit);
      return items;
    },
    async filter(query = {}, sort, limit) {
      let items = getAll().filter((item) =>
        Object.entries(query).every(([k, v]) => item[k] === v)
      );
      items = sortList(items, sort);
      if (typeof limit === 'number') items = items.slice(0, limit);
      return items;
    },
    async get(id) {
      return getAll().find((item) => item.id === id) || null;
    },
    async create(data) {
      const items = getAll();
      const now = new Date().toISOString();
      const record = {
        ...data,
        id: `${name.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        created_date: now,
        updated_date: now,
      };
      items.unshift(record);
      saveStore(key, items);
      return record;
    },
    async update(id, data) {
      const items = getAll();
      const idx = items.findIndex((item) => item.id === id);
      if (idx === -1) throw new Error(`Registro ${id} não encontrado.`);
      items[idx] = { ...items[idx], ...data, updated_date: new Date().toISOString() };
      saveStore(key, items);
      return items[idx];
    },
    async delete(id) {
      const items = getAll().filter((item) => item.id !== id);
      saveStore(key, items);
    },
  };
}

function createLocalClient() {
  const entities = {
    EconomicEvent: createLocalEntity('EconomicEvent', seedInitialEvents()),
    TradeSetup: createLocalEntity('TradeSetup', []),
    SignalAlert: createLocalEntity('SignalAlert', []),
  };

  const convKey = 'agent_conversations';

  const agents = {
    async listConversations(filterParams = {}) {
      const list = loadStore(convKey, []);
      if (filterParams.agent_name) {
        return list.filter((c) => c.agent_name === filterParams.agent_name);
      }
      return list;
    },
    async createConversation({ agent_name = 'signal_bot', metadata = {} } = {}) {
      const list = loadStore(convKey, []);
      const conv = {
        id: `conv_${Date.now()}`,
        agent_name,
        metadata,
        messages: [],
        created_date: new Date().toISOString(),
      };
      list.push(conv);
      saveStore(convKey, list);
      return conv;
    },
    async addMessage(conversation, message) {
      const list = loadStore(convKey, []);
      const idx = list.findIndex((c) => c.id === conversation?.id);
      const msg = {
        id: `msg_${Date.now()}`,
        role: message?.role || 'user',
        content: message?.content || '',
        created_date: new Date().toISOString(),
      };
      if (idx >= 0) {
        list[idx].messages = [...(list[idx].messages || []), msg];
        saveStore(convKey, list);

        // ── signal_bot com GROQ (substitui agente Base44 no modo local) ──
        // Apenas para mensagens do usuário; não quebra o fluxo se a IA falhar.
        if (msg.role !== 'assistant' && list[idx].agent_name === 'signal_bot' && hasAIConfigured()) {
          try {
            const history = list[idx].messages.slice(0, -1); // exclui a msg recém-adicionada
            let recentSignals = [];
            if (msg.content.trim().toLowerCase().startsWith('/sinais')) {
              recentSignals = await entities.SignalAlert.list('-signal_time', 20);
            }
            const reply = await signalBotReply(msg.content, { history, recentSignals });
            const assistantMsg = {
              id: `msg_${Date.now() + 1}`,
              role: 'assistant',
              content: reply,
              created_date: new Date().toISOString(),
            };
            const list2 = loadStore(convKey, []);
            const idx2 = list2.findIndex((c) => c.id === conversation?.id);
            if (idx2 >= 0) {
              list2[idx2].messages = [...(list2[idx2].messages || []), assistantMsg];
              saveStore(convKey, list2);
            }
          } catch {
            // IA indisponível → conversa mantida sem resposta do agente.
          }
        }
      }
      return msg;
    },
  };

  const integrations = {
    Core: {
      // Substituído por Groq (gratuito); ver `withGroqAI`.
      async InvokeLLM(options) {
        return aiProvider() === 'gemini' ? geminiInvokeLLM(options) : groqInvokeLLM(options);
      },
    },
  };

  const auth = {
    async isAuthenticated() {
      return true;
    },
    async me() {
      return { id: 'local_trader', full_name: 'Trader Impacto Pro', email: 'trader@local' };
    },
    login() {},
    async logout() {},
  };

  return { entities, agents, integrations, auth, isLocalFallback: true };
}

// Base44 continua para PERSISTÊNCIA (entities/auth/conversas); sem Telegram.
// A IA NÃO usa mais Base44.
const rawBase44 = APP_ID
  ? createClient({
      appId: APP_ID,
      ...(SERVER_URL ? { serverUrl: SERVER_URL } : {}),
      requiresAuth: false,
    })
  : createLocalClient();

/**
 * Substitui `integrations.Core.InvokeLLM` pelo provedor configurado.
 * Mantém o resto do cliente Base44 (entities/agents/auth) intacto.
 * Não muta o SDK: usa prototype chain + reatribuição protegida.
 */
function aiProvider() {
  try { return String(import.meta.env?.VITE_AI_PROVIDER || import.meta.env?.AI_PROVIDER || 'gemini').toLowerCase(); } catch { return 'gemini'; }
}

function hasAIConfigured() {
  return aiProvider() === 'gemini' ? hasGemini() : hasGroq();
}

function withConfiguredAI(client) {
  try {
    const integrations = client.integrations || { Core: {} };
    const Core = integrations.Core || {};
    const newIntegrations = Object.create(integrations);
    newIntegrations.Core = Object.create(Core);
    // InvokeLLM usa o provedor configurado, com ou sem Base44 configurado.
    newIntegrations.Core.InvokeLLM = (options) => (aiProvider() === 'gemini' ? geminiInvokeLLM(options) : groqInvokeLLM(options));
    client.integrations = newIntegrations;
  } catch {
    // Se o SDK bloquear reatribuição, seta direto no Core.
    try { client.integrations.Core.InvokeLLM = (options) => (aiProvider() === 'gemini' ? geminiInvokeLLM(options) : groqInvokeLLM(options)); } catch { /* ignore */ }
  }
  return client;
}

export const base44 = withConfiguredAI(rawBase44);

/**
 * Converte erros dos provedores de IA em mensagens amigáveis em português.
 */
export function formatAIErrorMessage(err) {
  const msg = String(err?.message || err || '');
  const status = err?.status || err?.response?.status;
  const provider = err?.provider || '';

  // ── Gemini ─────────────────────────────────────────────
  if (provider === 'gemini' || /gemini|X-goog|googleapis/i.test(msg)) {
    if (status === 401 || status === 403 || /api key not valid|API_KEY_INVALID|permission/i.test(msg)) return 'Chave Gemini inválida/ausente. Verifique GEMINI_API_KEY (backend/proxy).';
    if (status === 429 || /rate.?limit|quota|RESOURCE_EXHAUSTED/i.test(msg)) return 'Limite gratuito da Gemini atingido (quota). Aguarde.';
    return msg || 'Erro na IA Gemini.';
  }
  // ── Groq (IA gratuita) ──────────────────────────────────
  const isGroq = provider === 'groq' || /groq|VITE_GROQ|console\.groq/i.test(msg);
  if (isGroq && (status === 401 || status === 403 || /invalid api key|unauthorized|forbidden/i.test(msg))) {
    return 'Chave da Groq inválida ou ausente. Verifique VITE_GROQ_PROXY_URL (proxy) ou VITE_GROQ_API_KEY. Chave gratuita: https://console.groq.com/keys';
  }
  if (isGroq && (status === 429 || /rate.?limit|too many requests|quota/i.test(msg))) {
    return 'Limite gratuito da Groq atingido (rate limit). Aguarde alguns instantes e tente novamente.';
  }
  if (isGroq && (status === 404 || /model.*(not found|decommissioned)|unknown model/i.test(msg))) {
    return 'Modelo da Groq indisponível. Ajuste VITE_GROQ_MODEL (ex.: llama-3.3-70b-versatile ou llama-3.1-8b-instant).';
  }
  if (/Groq não configurada|signal_bot \(Groq\) não configurado|VITE_GROQ_PROXY_URL|VITE_GROQ_API_KEY/i.test(msg)) {
    return msg;
  }
  if (/failed_generation|Failed to generate JSON/i.test(msg)) {
    return 'A Groq não conseguiu gerar JSON válido (failed_generation). Simplifique o pedido/schema e tente novamente.';
  }
  if (/JSON inválido|não era JSON/i.test(msg)) {
    return 'A IA retornou uma resposta que não pôde ser interpretada. Tente novamente.';
  }

  // ── Base44 remanescente (persistência; não é mais IA) ─
  if (
    status === 402 ||
    status === 429 ||
    /credit|quota|limit|integration|plano|insufficient/i.test(msg)
  ) {
    return 'Limite atingido ou indisponível no momento. Aguarde e tente novamente mais tarde.';
  }
  if (/VITE_BASE44_APP_ID|modo local/i.test(msg)) {
    return msg;
  }
  return msg || 'Não foi possível concluir a análise por IA. Tente novamente em instantes.';
}
