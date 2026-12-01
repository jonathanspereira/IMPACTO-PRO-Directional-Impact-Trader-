# Impacto Pro · Directional Impact Trader

Aplicação web de trading que implementa o **Método de Impacto Direcional** — antecipação de direção de ativos a partir de eventos econômicos, confirmada pelo gatilho técnico **Bandas de Bollinger (20, 2.0) + MA14**, com envio automático de sinais para o Telegram e registro em Diário de Trades.

🌐 **App publicado:** <https://directional-impact-trade.base44.app>

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | React 18 + Vite + JSX |
| Estilo | Tailwind CSS 3 |
| Ícones | lucide-react |
| Backend/DB | Base44 (SDK + entidades + Telegram) |
| Estado | @tanstack/react-query |
| Datas | date-fns (pt-BR) |
| Container | Docker (multi-stage) + Nginx |

---

## Pré-requisitos

- **Node.js ≥ 22** e **npm ≥ 9** *(para rodar localmente sem Docker)*
- **Docker ≥ 24** + **Docker Compose ≥ 2.20** *(para rodar em container)*

---

## Rodando localmente (sem Docker)

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/IMPACTO-PRO-Directional-Impact-Trader-.git
cd IMPACTO-PRO-Directional-Impact-Trader-

# 2. Instale as dependências
npm install

# 3. Configure as variáveis de ambiente
cp .env.example .env
# Edite .env e preencha VITE_BASE44_APP_ID (opcional — sem ele roda em modo local)

# 4. Inicie o servidor de desenvolvimento
npm run dev
# → http://localhost:5173

# 5. Rodando os testes do motor de sinais
npm test

# 6. Build de produção
npm run build
npm run preview   # → http://localhost:4173
```

---

## 🐳 Docker

### Configuração inicial

```bash
# Copie o arquivo de variáveis de ambiente
cp .env.example .env

# Edite .env com os seus valores (Base44 App ID, portas, etc.)
nano .env
```

### Produção (Nginx + build Vite)

Imagem final com ~25 MB, servida pelo **Nginx 1.27 Alpine**.

```bash
# Build + start (porta padrão: 3000)
docker compose --profile prod up --build -d

# Verificar logs
docker compose logs -f impacto-pro

# Parar
docker compose --profile prod down
```

Acesse: **http://localhost:3000**

#### Variáveis de build (injetadas em tempo de build)

```bash
# Passando via --build-arg (alternativa ao .env)
docker build \
  --build-arg VITE_BASE44_APP_ID=meu-app-id \
  --build-arg VITE_BASE44_SERVER_URL= \
  -t impacto-pro:latest .
```

> **Importante:** variáveis `VITE_*` são embutidas no JavaScript estático durante o `npm run build`. Alterar o `.env` após o build requer reconstruir a imagem.

---

### Desenvolvimento (Vite HMR)

Servidor de desenvolvimento com **hot-reload** via bind-mount do código-fonte.

```bash
docker compose --profile dev up --build

# → http://localhost:5173
```

Edições nos arquivos locais refletem imediatamente no container.

---

### Comandos úteis

```bash
# Rodar ambos (dev + prod) simultaneamente
docker compose --profile all up -d

# Inspecionar health-check da produção
docker inspect --format='{{json .State.Health}}' impacto-pro | jq

# Executar os testes dentro do container de build
docker run --rm impacto-pro:dev npm test

# Limpeza total (containers, imagens, volumes)
docker compose down --rmi all --volumes
```

---

## Variáveis de ambiente

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `VITE_BASE44_APP_ID` | ID do app Base44 (persistência na nuvem + Telegram; **não** é mais IA) | *(vazio — modo local)* |
| `VITE_BASE44_SERVER_URL` | URL customizada do servidor Base44 | *(padrão da plataforma)* |
| `PORT` | Porta exposta pelo container de produção | `3000` |
| `DEV_PORT` | Porta do servidor Vite (desenvolvimento) | `5173` |

> Sem `VITE_BASE44_APP_ID` o app roda em **modo local** com dados persistidos no `localStorage` do navegador.
> A **IA agora é Groq (gratuita)**, não Base44 — ver seção [Substituir Base44 AI por Groq](#-substituir-base44-ai-por-groq-gratuito).

---

## Estrutura de arquivos Docker

```
├── Dockerfile          # Multi-stage: build (Node 22) → serve (Nginx 1.27 Alpine)
├── Dockerfile.dev      # Servidor de desenvolvimento Vite com HMR
├── docker-compose.yml  # Orquestra prod (profile: prod) e dev (profile: dev)
├── nginx.conf          # Configuração Nginx (SPA fallback, gzip, cache, segurança)
├── .dockerignore       # Exclui node_modules, .git, .env, dist do contexto de build
└── .env.example        # Modelo de variáveis de ambiente
```

---

## Motor de sinais (BB + MA14)

- **Bollinger Bands:** período 20, desvio padrão 2,0
- **MA14:** média móvel simples de 14 períodos
- **Warmup:** avaliação a partir da 22ª vela, mínimo de 25 velas
- **Squeeze → Expansão → 3 velas + rompimento + MA14 na mesma direção**
- **Filtro de notícias:** sinais bloqueados entre 12h e 18h UTC (09h–15h BRT)
- **Backtest automático:** TP 15 pips / SL 10 pips nas 5 velas seguintes

```bash
# Rodar testes do motor de sinais
npm test
# ✔ 5 testes passando — 44 combinações (11 pares × 4 timeframes)
```

---

## Licença

Consulte o arquivo [LICENSE](./LICENSE).

---

## 🚀 Deploy no Render

App **SPA estático** (React 18 + Vite). Requer **Node.js ≥ 22** (`NODE_VERSION=22`, `.node-version`, `engines`). Sem `VITE_BASE44_APP_ID` roda em **modo local** (localStorage); com ele usa o backend Base44.

### Opção recomendada — Static Site via Blueprint

Já existe `render.yaml` na raiz. No Render: **New → Blueprint**, selecione o repo e publique. Ou crie um **Static Site** manualmente:

| Campo | Valor |
|-------|-------|
| Build Command | `bash scripts/render-build.sh` (ou `npm run render:build`) |
| Publish Directory | `dist` |
| Node version | `22` (`NODE_VERSION=22`) |

**Builder:** [`scripts/render-build.sh`](./scripts/render-build.sh) — valida Node, `npm ci`, `npm test`, `npm run build`, verifica `dist/index.html`. `RENDER_SKIP_TESTS=1` pula testes (não recomendado).

**SPA rewrite (obrigatório):** `/* → /index.html`. **Variáveis `VITE_*` são embutidas em tempo de build** — defina `VITE_BASE44_APP_ID` / `VITE_BASE44_SERVER_URL` antes; alterá-las exige rebuild. Nunca versione `.env`.

### Opção Docker — Web Service (`$PORT`)

[`Dockerfile.render`](./Dockerfile.render): build Node 22 + Nginx servindo na **porta `$PORT`** (Render injeta `PORT`, default `10000`), health `GET /health`. Use **runtime Docker**, `dockerfilePath ./Dockerfile.render`, `healthCheckPath /health`. (O `Dockerfile` original listena em **80** — ideal local/Docker Compose; no Render Docker use `Dockerfile.render`.)

> Segurança do Render: proteja o app com auth/Base44 conforme necessário; nada de segredos no código.

---

## 🤖 Substituir Base44 AI por Groq (gratuito)

O **agente de IA do Base44** foi substituído pela **Groq** (provedor **gratuito**, compatível com OpenAI). **Não consome créditos Base44.**

### O que mudou
- `base44.integrations.Core.InvokeLLM(...)` → **Groq** (`src/api/groqClient.js` → `invokeLLM`). Mesma assinatura usada no app (`prompt`, `response_json_schema`, `model`, `temperature`, `max_tokens`, `add_context_from_internet`, `file_urls`, `system`). Funciona **com ou sem** `VITE_BASE44_APP_ID`.
- Agente **`signal_bot`** → **Groq** (`src/api/signalBot.js` → `signalBotReply`), reaproveitando as instruções de `base44/agents/signal_bot.jsonc`; `/sinais`, `/ajuda`, sinais recentes (`SignalAlert`).
- `formatAIErrorMessage` cobre erros Groq (chave, 429 rate limit, modelo, JSON).
- `model: 'gemini_3_8_flash'` etc. do Base44 são **ignorados** → modelo Groq.
- **Base44 continua** para **persistência** (`entities`), **conversas** (`agents` storage) e **conexão Telegram**.
  Toda inferência que **este app inicia** usa Groq (`InvokeLLM` + `signalBotReply`).
  **Ressalva honesta (Base44 cloud):** com `VITE_BASE44_APP_ID`, `base44.agents.addMessage` ainda chama o Base44, que
  **pode executar o agente `signal_bot` do Base44** (LLM próprio) + Telegram. Para **garantir inferência 100% Groq**,
  **remova/desative o agente `signal_bot` no Base44** e use `signalBotReply`, ou rode **modo local** (sem `VITE_BASE44_APP_ID`).
  No **modo local**, `signal_bot` já é **Groq** (`agents.addMessage` gera resposta via Groq).

### Ativar a Groq (chave grátis)
1. Crie chave em **https://console.groq.com/keys** (free tier).
2. Escolha **uma** opção (variáveis `VITE_*` são **embutidas no build estático**; rebuild após mudar):

**🔒 Produção — proxy server-side (recomendado).** Não exponha a chave no browser.
```bash
# serviço separado: groq-proxy/ (Node, sem deps)
cd groq-proxy && GROQ_API_KEY=gsk_xxx PORT=10000 npm start
# app:
VITE_GROQ_PROXY_URL=https://seu-proxy.onrender.com   # SEM VITE_GROQ_API_KEY no browser
VITE_GROQ_MODEL=llama-3.3-70b-versatile
```
Render: veja `groq-proxy/README.md` e o bloco comentado `GROQ PROXY` em `render.yaml`; `CORS_ORIGIN` = domínio da app.

**⚠️ Desenvolvimento — chave direta (NÃO usar em produção).**
```bash
VITE_GROQ_API_KEY=gsk_xxx
VITE_GROQ_MODEL=llama-3.3-70b-versatile
```
Em SPA estática, `VITE_GROQ_API_KEY` vai no JS público — qualquer um pode usar sua chave (rate-limit). **Prefira o proxy.**

### Modelos Groq (free)
`llama-3.3-70b-versatile` (padrão), `llama-3.1-8b-instant`, `gemma2-9b-it`, `mixtral-8x7b-32768`. Ver https://console.groq.com/docs/models. Free tier tem **rate limits** (HTTP 429).

### Limitações honestas vs Base44
- **Sem web search embutido.** `add_context_from_internet: true` é **no-op**; o modelo é instruído a **não inventar** notícias/cotações. Recursos que pediam "manchetes recentes" (ex.: `LiveMarketNews`) **não** têm fonte real-time sem provedor de notícias/web-search adicional.
- **`file_urls`** não suportado (sem visão Groq aqui).
- **Dados de mercado reais** (velas ao vivo em `BollingerStrategy`, que antes usavam Base44 + internet) **não** são fornecidos pela Groq; o app tem **motor BB+MA14 determinístico local** (`src/utils`, `npm test`) como fonte de verdade para sinais. A IA é análise/formatação, **não recomendação financeira**.
- **Entrega no Telegram** continua via **Base44** (conector Telegram do `signal_bot`); trocar a IA **não** remove a necessidade de Base44 para envio no Telegram. Sem Base44, `dispatchSignalNotification` não tem conversas para entregar. Para Telegram 100% independente, seria preciso bot próprio (`sendMessage` da Bot API) — fora deste escopo.
- Sem `VITE_GROQ_PROXY_URL`/`VITE_GROQ_API_KEY`, recursos de IA ficam indisponíveis; **app segue funcionando** com o motor local.
