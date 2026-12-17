import React, { useEffect, useState } from 'react';
import { Loader2, Radar, Sparkles } from 'lucide-react';
import { formatAIErrorMessage } from '@/api/base44Client';
import { invokeLLM } from '@/api/groqClient';
import { MARKET_OPENS } from '@/utils/constants';
import { formatCountdownMs } from '@/utils/datePtBr';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

function getNextUtcOccurrenceMs(utcHour, utcMinute, nowMs) {
  const now = new Date(nowMs);
  const candidate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), utcHour, utcMinute, 0, 0)
  );
  if (candidate.getTime() <= nowMs) {
    candidate.setUTCDate(candidate.getUTCDate() + 1);
  }
  return candidate.getTime();
}

export default function MarketOpenRadar() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loadingId, setLoadingId] = useState(null);
  const [results, setResults] = useState({});
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const analyzeMarketOpen = async (market) => {
    setLoadingId(market.id);
    setErrors((prev) => ({ ...prev, [market.id]: '' }));
    try {
      // Contexto REAL do backend Global Market Intelligence AI (não inventar; sem web-search embutido).
      const api = String(import.meta.env.VITE_ECONOMIC_INTELLIGENCE_URL ?? '').replace(/\/+$/, '');
      const sameOrigin = api === '/' || api === '.' || api.toLowerCase() === 'same-origin';
      const base = sameOrigin ? '' : api;
      let realContext = 'não fornecido';
      if (base || sameOrigin) {
        try {
          const [m, n] = await Promise.allSettled([
            fetch(`${base}/api/markets?limit=80`).then((r) => r.json()),
            fetch(`${base}/api/news?limit=20`).then((r) => r.json()),
          ]);
          const quotes = m.status === 'fulfilled' ? (m.value?.quotes || []) : [];
          const news = n.status === 'fulfilled' ? (n.value?.news || []) : [];
          realContext = JSON.stringify({
            quotes: quotes.filter((q) => (q.symbol || '').toUpperCase() === String(market.symbol).toUpperCase() || q.name === market.name).slice(0, 5),
            recent_news: news.slice(0, 8).map((x) => ({ title: x.title, source: x.source_name, published_at: x.published_at, country: x.country })),
          }).slice(0, 4000);
        } catch { /* sem contexto real */ }
      }
      const response = await invokeLLM({
        // Uma única chamada ao modelo configurado no proxy Groq.
        // O contexto real já vem do backend; não disparar Browser Search aqui
        // para evitar duas chamadas e consumo desnecessário do limite gratuito.
        add_context_from_internet: false,
        prompt: `Analise a próxima abertura do mercado "${market.name}" (${market.region}, ${market.symbol}, abertura às ${String(
          market.utcHour
        ).padStart(2, '0')}:${String(market.utcMinute).padStart(
          2,
          '0'
        )} UTC). Responda em português do Brasil com sinal CALL/PUT/NEUTRO, confiança (alta/média/baixa), sentimento do varejo, fluxo institucional, justificativa e níveis-chave.
REGRAS DE HONESTIDADE: NÃO invente cotações, preços, suporte, resistência, notícias ou probabilidades. Use SOMENTE dados reais fornecidos em CONTEXTO. Sem dados reais: signal=NEUTRO, confidence=baixa, retail_sentiment="informação insuficiente", institutional_flow="informação insuficiente", key_levels="não aplicável — sem dados reais", rationale honesta. NÃO determine compra/venda só por notícia; sem confirmação de preço diga isso. Não é recomendação financeira.
CONTEXTO REAL (se houver; não invente): ${realContext}`,
        response_json_schema: {
          type: 'object',
          properties: {
            signal: { type: 'string', enum: ['CALL', 'PUT', 'NEUTRO'] },
            confidence: { type: 'string', enum: ['alta', 'média', 'baixa'] },
            retail_sentiment: { type: 'string' },
            institutional_flow: { type: 'string' },
            rationale: { type: 'string' },
            key_levels: { type: 'string' },
          },
          required: [
            'signal',
            'confidence',
            'retail_sentiment',
            'institutional_flow',
            'rationale',
            'key_levels',
          ],
        },
      });
      setResults((prev) => ({ ...prev, [market.id]: response }));
    } catch (err) {
      const status = Number(err?.status || err?.response?.status || 0);
      const rawMessage = String(err?.message || '');
      const isRateLimited = status === 429 || /rate.?limit|limite.*(groq|gratuito)|too many requests/i.test(rawMessage);
      const retrySeconds = Number(err?.retryAfterSeconds || 0);
      const waitLabel = retrySeconds > 0
        ? `Nova tentativa liberada em aproximadamente ${Math.ceil(retrySeconds / 60)} minuto(s).`
        : 'Aguarde a renovação do limite antes de tentar novamente.';
      const message = isRateLimited
        ? `Limite gratuito da Groq atingido. ${waitLabel} O proxy pausou novas chamadas para evitar tentativas repetidas.`
        : formatAIErrorMessage(err);
      setErrors((prev) => ({ ...prev, [market.id]: message }));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Radar className="h-4 w-4 text-violet-400" />
          <CardTitle>Radar de Abertura de Mercados</CardTitle>
        </div>
        <CardDescription>
          Contagem regressiva para Nikkei 225 (00:00 UTC), DAX 40 (08:00 UTC) e Dow Jones (13:30 UTC), com alerta pulsante a 3 minutos.
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-3 md:grid-cols-3">
        {MARKET_OPENS.map((m) => {
          const targetMs = getNextUtcOccurrenceMs(m.utcHour, m.utcMinute, nowMs);
          const diff = targetMs - nowMs;
          const isPulse = diff <= 3 * 60 * 1000;
          const res = results[m.id];
          const err = errors[m.id];

          return (
            <div
              key={m.id}
              className={cn(
                'flex flex-col justify-between rounded-xl border p-4 transition',
                isPulse
                  ? 'animate-pulse border-rose-500/70 bg-rose-950/30'
                  : 'border-slate-800 bg-slate-950/60'
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{m.name}</span>
                  <Badge variant={isPulse ? 'danger' : 'cyan'}>
                    {String(m.utcHour).padStart(2, '0')}:{String(m.utcMinute).padStart(2, '0')} UTC
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {m.region} · {m.symbol}
                </p>

                <div className="mt-3 rounded-lg border border-slate-800/80 bg-slate-900/70 px-3 py-2 text-center">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Abre em
                  </span>
                  <span
                    className={cn(
                      'font-mono text-base font-bold',
                      isPulse ? 'text-rose-400' : 'text-cyan-300'
                    )}
                  >
                    {formatCountdownMs(diff)}
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-2.5">
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => analyzeMarketOpen(m)}
                  disabled={loadingId === m.id}
                >
                  {loadingId === m.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  )}
                  Analisar Abertura (IA)
                </Button>

                {err && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                    {err}
                  </p>
                )}

                {res && (
                  <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <Badge
                        variant={
                          res.signal === 'CALL'
                            ? 'success'
                            : res.signal === 'PUT'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {res.signal}
                      </Badge>
                      <span className="text-[11px] text-slate-300">
                        Confiança: <strong>{res.confidence}</strong>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      <strong>Varejo:</strong> {res.retail_sentiment}
                    </p>
                    <p className="text-[11px] text-slate-300">
                      <strong>Institucional:</strong> {res.institutional_flow}
                    </p>
                    <p className="text-[11px] text-slate-400">{res.rationale}</p>
                    <p className="text-[11px] text-cyan-300">
                      <strong>Níveis:</strong> {res.key_levels}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
