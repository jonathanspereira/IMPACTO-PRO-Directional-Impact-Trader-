import React, { useState } from 'react';
import { Loader2, Radio, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { base44, formatAIErrorMessage } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import CountdownTimer from './CountdownTimer';
import { formatSaoPaulo } from '@/utils/datePtBr';
import { cn } from '@/lib/utils';

function getAttentionVariant(diff) {
  if (diff <= 10 * 60 * 1000) return { label: '≤ 10 MIN', cls: 'text-rose-400 animate-pulse', bv: 'danger' };
  if (diff <= 57 * 60 * 1000) return { label: '≤ 57 MIN', cls: 'text-cyan-300', bv: 'cyan' };
  return null;
}

export default function EventImpactRadar({ events = [] }) {
  const [loadingId, setLoadingId] = useState(null);
  const [results, setResults] = useState({});
  const [errors, setErrors] = useState({});

  const upcoming = events
    .filter((e) => {
      const diff = new Date(e.event_date).getTime() - Date.now();
      return diff > 0 && diff <= 24 * 3600 * 1000;
    })
    .sort((a, b) => new Date(a.event_date) - new Date(b.event_date));

  const analyzeImpact = async (ev) => {
    setLoadingId(ev.id);
    setErrors((prev) => ({ ...prev, [ev.id]: '' }));
    try {
      const r = await base44.integrations.Core.InvokeLLM({
        model: 'gemini_3_8_flash',
        add_context_from_internet: true,
        prompt: `Analise o impacto iminente do evento econômico "${ev.title}" (${ev.country}), par ${ev.currency_pair || 'N/A'}, anterior="${ev.previous || 'N/A'}", previsão="${ev.forecast || 'N/A'}". Responda em português do Brasil com: direção esperada (compra/venda/neutro), confiança %, probabilidade do real ficar acima da previsão, pares mais afetados, manchetes recentes relacionadas e principais riscos.`,
        response_json_schema: {
          type: 'object',
          properties: {
            direction: { type: 'string', enum: ['compra', 'venda', 'neutro'] },
            confidence: { type: 'number' },
            prob_above_forecast: { type: 'number' },
            affected_pairs: { type: 'string' },
            recent_headlines: { type: 'string' },
            risks: { type: 'string' },
          },
          required: ['direction', 'confidence', 'prob_above_forecast', 'affected_pairs', 'risks'],
        },
      });
      setResults((prev) => ({ ...prev, [ev.id]: r }));
    } catch (err) {
      setErrors((prev) => ({ ...prev, [ev.id]: formatAIErrorMessage(err) }));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-violet-400" />
          <CardTitle>Radar de Impacto de Eventos</CardTitle>
        </div>
        <CardDescription>
          Eventos das próximas 24h com contagem regressiva e análise de impacto por IA (sob demanda).
        </CardDescription>
      </CardHeader>

      <CardContent>
        {upcoming.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhum evento cadastrado para as próximas 24h.</p>
        ) : (
          <div className="space-y-3">
            {upcoming.map((ev) => {
              const diff = new Date(ev.event_date).getTime() - Date.now();
              const attn = getAttentionVariant(diff);
              const res = results[ev.id];
              const err = errors[ev.id];

              return (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <Badge variant="cyan">{ev.country}</Badge>
                        {attn && <Badge variant={attn.bv}>{attn.label}</Badge>}
                      </div>
                      <p className={cn('text-sm font-semibold', attn ? attn.cls : 'text-slate-100')}>
                        {ev.title}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatSaoPaulo(ev.event_date, 'dd/MM HH:mm')} BRT · Par: {ev.currency_pair || '—'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <CountdownTimer targetDate={ev.event_date} />
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => analyzeImpact(ev)}
                        disabled={loadingId === ev.id}
                        className="text-xs"
                      >
                        {loadingId === ev.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                        )}
                        Analisar impacto em tempo real
                      </Button>
                    </div>
                  </div>

                  {err && (
                    <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                      {err}
                    </p>
                  )}

                  {res && (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap gap-2 items-center">
                        <Badge variant={res.direction === 'compra' ? 'success' : res.direction === 'venda' ? 'danger' : 'neutral'}>
                          {res.direction === 'compra' ? <TrendingUp className="h-3 w-3" /> : res.direction === 'venda' ? <TrendingDown className="h-3 w-3" /> : null}
                          {res.direction?.toUpperCase()}
                        </Badge>
                        <span className="text-cyan-300 font-semibold">Confiança: {res.confidence}%</span>
                        <span className="text-slate-300">P(real &gt; previsão): {res.prob_above_forecast}%</span>
                      </div>
                      <p className="text-slate-300"><strong>Pares afetados:</strong> {res.affected_pairs}</p>
                      {res.recent_headlines && <p className="text-slate-400"><strong>Manchetes:</strong> {res.recent_headlines}</p>}
                      <p className="text-amber-300"><strong>Riscos:</strong> {res.risks}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
