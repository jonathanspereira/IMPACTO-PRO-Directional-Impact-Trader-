# Impacto Pro · Directional Impact Trader

Aplicação web de trading que implementa o **Método de Impacto Direcional** — antecipação de direção de ativos a partir de eventos econômicos, confirmada pelo gatilho técnico **Bandas de Bollinger (20, 2.0) + MA14**, com registro de sinais em Diário de Trades (sem Telegram).

🌐 **App publicado:** <https://directional-impact-trade.base44.app>

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | React 18 + Vite + JSX |
| Estilo | Tailwind CSS 3 |
| Ícones | lucide-react |
| Backend/DB | Base44 (SDK + entidades) |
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
| `VITE_BASE44_APP_ID` | ID do app Base44 (persistência na nuvem; **não** é mais IA) | *(vazio — modo local)* |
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
- **Backtest demonstrativo:** TP 15 ticks / SL 10 ticks configurados por ativo, nas 5 velas seguintes. Não equivale a backtest validado e não inclui spread, slippage ou custos.

```bash
# Rodar testes do motor de sinais
npm test
# Os testes incluem validação OHLC/timestamps, exclusão da vela em formação e cálculo de backtest por tick-size. A simulação cobre 44 combinações (11 ativos × 4 timeframes); isso não constitui validação de rentabilidade.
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
- **Base44 continua** apenas para **persistência** (`entities`, `agents` storage); **sem Telegram**.
  Toda inferência que **este app inicia** usa Groq (`InvokeLLM` + `signalBotReply`).
  **Ressalva honesta (Base44 cloud):** com `VITE_BASE44_APP_ID`, `base44.agents.addMessage` ainda chama o Base44, que
  **pode executar o agente `signal_bot` do Base44** (LLM próprio). Para **garantir inferência 100% Groq**,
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
VITE_GROQ_MODEL=openai/gpt-oss-120b
```
Render: veja `groq-proxy/README.md` e o bloco comentado `GROQ PROXY` em `render.yaml`; `CORS_ORIGIN` = domínio da app.

**⚠️ Desenvolvimento — chave direta (NÃO usar em produção).**
```bash
VITE_GROQ_API_KEY=gsk_xxx
VITE_GROQ_MODEL=openai/gpt-oss-120b
```
Em SPA estática, `VITE_GROQ_API_KEY` vai no JS público — qualquer um pode usar sua chave (rate-limit). **Prefira o proxy.**

### Modelos Groq (free)
`openai/gpt-oss-120b` (padrão) e `openai/gpt-oss-20b`. Consulte https://console.groq.com/docs/models para a lista atualizada. Modelos podem ser descontinuados; confirme o ID ativo no painel da Groq.

### Limitações honestas vs Base44
- **Sem web search embutido.** `add_context_from_internet: true` é **no-op**; o modelo é instruído a **não inventar** notícias/cotações. Recursos que pediam "manchetes recentes" (ex.: `LiveMarketNews`) **não** têm fonte real-time sem provedor de notícias/web-search adicional.
- **`file_urls`** não suportado (sem visão Groq aqui).
- **Dados de mercado reais** não são fornecidos pela Groq. O painel BB+MA14 permanece em **modo demonstração com candles sintéticos** até que um feed OHLC verificável seja conectado; IA não é fonte de cotação. A simulação não gera alertas operacionais nem é apresentada como dado ao vivo. A IA é análise/formatação, **não recomendação financeira**.
- **Sem Telegram.** Sinais são gravados como `SignalAlert` (`src/utils/signalAlert.js` → `persistSignalAlert`); nenhuma entrega externa. Aba/página Telegram e `telegramNotifier` removidos.
- Sem `VITE_GROQ_PROXY_URL`/`VITE_GROQ_API_KEY`, recursos de IA ficam indisponíveis; **app segue funcionando** com o motor local.

---

## 🌍 GLOBAL MARKET INTELLIGENCE AI

Módulo **GLOBAL MARKET INTELLIGENCE AI** (app `/GlobalMarketIntelligence`, aba **Global AI**) + **backend real** em [`economic-intelligence/`](./economic-intelligence) (Node 22, **SQLite persistente `node:sqlite`**, **agendador automático**, **SSE**, **cache**, **logs**, **alertas**, **diagnóstico**). **Não é só tela visual.** Preserva funcionalidades/identidade existentes.

### Backend
```bash
cd economic-intelligence && npm start          # PORT=8787; EI_DB_PATH; EI_POLL_INTERVAL_MS
node economic-intelligence/test-integrations.js # testa CADA integração individualmente
```
Render: serviço `economic-intelligence` (rootDir `economic-intelligence`, `npm start`, `/health`, **disco persistente** `EI_DB_PATH`, ou **Postgres externo**); app `VITE_ECONOMIC_INTELLIGENCE_URL=https://...`. Bloco comentado em `render.yaml`. 

### Conectores por fonte (`src/connectors/*`)
Cada fonte = conector independente (`auth`, `fetch`, `normalize`, `testIntegration`, **rate-limit**, **tratamento de erros**, `license`, `status`). **Sem scraping; só APIs oficiais/feeds autorizados.**

- **Notícias:** Reuters, Bloomberg, Financial Times, CNBC, MarketWatch, FXStreet, Investing.com → **licenciados**; requerem **API/feed autorizado** + credencial (`*_FEED_URL`/`*_API_KEY`). Sem credencial → `unlicensed`/`needs_credentials`, **nunca** marcados conectados.
- **Bancos centrais:** FED, ECB, BOJ, BOE, PBOC, BOC, SNB, RBA, RBNZ, BCB → **feeds/APIs oficiais**. *(Verificado neste ambiente: FED, ECB, BOJ, BOE, BOC, RBA, BCB, BIS, FMI, Banco Mundial, OCDE retornam dados reais. PBOC/SNB/RBNZ `unavailable` por falta de feed público estável — não marcados conectados.)*
- **Instituições:** BIS, FMI (IMF), Banco Mundial, OCDE (OECD), OMC (WTO; `WTO_API_KEY`).
- **Dados/APIs:** FRED coleta séries macro (GDP, CPI, desemprego, Fed Funds, Treasury 10Y); Finnhub/Twelve Data/Alpha Vantage coletam cotações de amostra; Trading Economics coleta calendário; Benzinga coleta notícias. Exigem chave via env (segredos nunca no frontend). A tela mostra apenas registros coletados e seus timestamps; fontes que respondem sem registros normalizados não permanecem `connected`.

### Monitoramento
- **Indicadores:** CPI/Inflação, PCE, PIB, NFP, desemprego, PMI industrial/serviços, varejo, decisões de juros, atas, discursos, pedidos seguro-desemprego, balança comercial, estoques petróleo, dívida pública, rendimentos. Campos: **anterior, previsão, divulgado, horário, país, fonte, impacto esperado**.
- **Mercados:** Ásia (Nikkei 225, China A50, Hang Seng), Europa (DAX 40, CAC 40, FTSE 100), EUA (Nasdaq 100, Dow, S&P 500), **Forex** (DXY, EUR/USD, USD/JPY, GBP/USD, USD/CAD, AUD/USD, USD/CHF), **Juros** (US10Y, US02Y + internacionais), **Commodities** (ouro, prata, petróleo, gás), **Volatilidade** (VIX). Preços **reais** só com provedor conectado; **nada inventado**.
- **`GET /api/markets/instruments`.**

### IA (Groq gratuito, **chave no backend** `GROQ_API_KEY`, não frontend)
Lê notícias **coletadas**; **não inventa**; informa indisponível; separa **fatos confirmados × expectativas × hipóteses**; classifica **IMPACTO MUITO ALTO/ALTO/MODERADO/BAIXO**; ativos afetados + motivo; identifica **decisões BC**, **mudanças expectativas de juros**, **divergências**, **volatilidade**; **cruza** moedas/índices/juros/commodities; **não dá compra/venda só pela notícia** (confirma reação de preços/juros); **não mostra probabilidade sem histórico estatístico validado**; **relatórios automáticos** (`/api/report`); distingue **publicação × coleta**; mostra fonte/link. Sem `GROQ_API_KEY` → `unprocessed`, nada inferido.

### Alertas (`/api/alerts`, `/api/alerts/preferences`, SSE `/events`)
Banco central, notícia alto impacto, indicador divulgado, expectativa de juros inesperada, divergência entre ativos correlacionados, risco de volatilidade. **Dedupe** (não duplica). **Filtros por país, moeda, ativo, importância** (+ tipo; `min_severity`).

### Banco de dados persistente
`news`, `indicators`, `central_bank_decisions`, `market_quotes`, `economic_events`, `analyses`, `alerts`, `alert_preferences`, `sources`, `collection_runs`, `cache`. Cada info: **fonte, timestamp (publicação + coleta), status de validação, id da atualização**. Cache. 

### Diagnóstico / qualidade
`GET /api/diagnostics`, `POST /api/sources/:id/test`, `POST /api/sources/test-all`, `GET /api/runs`. **`connected` só após dados reais e coleta normalizada persistida.** `unavailable`, `needs_credentials`, `unlicensed`, `error`, `untested`. Logs de execução. Segredos só `env`, **nunca** retornados. Execute `npm test` e `npm run build` antes de publicar. 

> **Realidade honesta:** sem credenciais/licença (`FRED_API_KEY`, Finnhub, Twelve Data, Alpha Vantage, Trading Economics, Benzinga, WTO, feeds Reuters/Bloomberg/FT/…) essas fontes ficam `needs_credentials`/`unlicensed`. Sem `GROQ_API_KEY` backend, IA `unprocessed`. Fontes oficiais **gratuitas sem chave** já funcionam (verificado). **WebSocket opcional**; usa **SSE**. Não garante 100% tempo real onde a fonte não oferece.

---

## 🤖 Provider Gemini (Google) — web search + JSON

**Provider IA selecionável:** `VITE_AI_PROVIDER=groq` (default) **ou `gemini`** (app); backend GMIA `AI_PROVIDER=groq|gemini`. 

**Gemini** `geminiClient.js` `invokeLLM` (drop-in `InvokeLLM`):
- `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header **`X-goog-api-key`**, `systemInstruction`, `contents`, `temperature`, `maxOutputTokens`. 
- **Web search REAL:** `add_context_from_internet=true` → `tools:[{google_search:{}}]` (**Gemini SIM tem grounding**, diferente de Groq grátis!). 
- **JSON estruturado:** `response_json_schema`→`generationConfig.responseMimeType="application/json"`+`responseSchema`. 
- ⚠️ **`google_search` + JSON estruturado NÃO combinam numa chamada → 2 passos.** 
- **`model` Base44/Groq ignorado** → `VITE_GEMINI_MODEL`/`GEMINI_MODEL` (`gemini-2.5-flash`, `gemini-flash-latest`, `gemini-2.5-pro`). 
- **failed_generation** retry; **não inventa**. 

**🔒 SEGURANÇA — chave NUNCA no frontend em produção.** `X-goog-api-key` **não** vai no browser. Use **`VITE_GEMINI_PROXY_URL`** (proxy server-side) + backend **`GEMINI_API_KEY`**. **Não use `VITE_GEMINI_API_KEY` em produção** (SPA expõe). `VITE_GEMINI_API_KEY` só dev. `VITE_*` rebuild. 

**🔑 Chave GRÁTIS:** https://aistudio.google.com/apikey · env `GEMINI_API_KEY` (backend) / `VITE_GEMINI_API_KEY` (dev app). **`Groq` permanece default; nada removido.** `npm test`+build OK.
