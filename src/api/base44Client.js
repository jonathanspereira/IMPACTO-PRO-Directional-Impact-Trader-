import { createClient } from '@base44/sdk';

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
      }
      return msg;
    },
  };

  const integrations = {
    Core: {
      async InvokeLLM() {
        throw new Error(
          'Integração de IA Base44 indisponível no modo local (configure VITE_BASE44_APP_ID para usar créditos de IA da plataforma Base44).'
        );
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

export const base44 = APP_ID
  ? createClient({
      appId: APP_ID,
      ...(SERVER_URL ? { serverUrl: SERVER_URL } : {}),
      requiresAuth: false,
    })
  : createLocalClient();

/**
 * Converte erros da Base44 (incluindo limite de créditos mensais) em mensagem amigável em português.
 */
export function formatAIErrorMessage(err) {
  const msg = String(err?.message || err || '');
  const status = err?.status || err?.response?.status;
  if (
    status === 402 ||
    status === 429 ||
    /credit|quota|limit|integration|plano|insufficient/i.test(msg)
  ) {
    return 'Limite mensal de créditos de integração atingido ou indisponível no momento. Aguarde a renovação do plano ou tente novamente mais tarde.';
  }
  if (/VITE_BASE44_APP_ID|modo local/i.test(msg)) {
    return msg;
  }
  return msg || 'Não foi possível concluir a análise por IA. Tente novamente em instantes.';
}
