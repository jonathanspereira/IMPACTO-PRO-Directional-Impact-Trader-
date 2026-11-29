import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Sparkles, X } from 'lucide-react';
import { base44, formatAIErrorMessage } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import CountdownTimer from './CountdownTimer';
import { cn } from '@/lib/utils';

export default function NewsSignalBar({ events = [] }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedIds, setDismissedIds] = useState([]);
  const [analyzingId, setAnalyzingId] = useState(null);
  const [analyses, setAnalyses] = useState({});
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const imminentEvents = events.filter((ev) => {
    if (ev.impact !== 'high') return false;
    if (dismissedIds.includes(ev.id)) return false;
    const diff = new Date(ev.event_date).getTime() - nowMs;
    return diff > 0 && diff <= 10 * 60 * 1000;
  });

  if (imminentEvents.length === 0) return null;

  const handleAnalyze = async (ev) => {
    setAnalyzingId(ev.id);
    setErrors((prev) => ({ ...prev, [ev.id]: '' }));
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        model: 'gemini_3_8_flash',
        add_context_from_internet: true,
        prompt: `Analise o evento econômico iminente "${ev.title}" (${ev.country}), par ${
          ev.currency_pair || 'N/A'
        }, anterior: "${ev.previous || 'N/A'}", previsão: "${
          ev.forecast || 'N/A'
        }". Responda em português do Brasil com sinal CALL, PUT ou NEUTRO, confiança (%) e justificativa concisa.`,
        response_json_schema: {
          type: 'object',
          properties: {
            signal: { type: 'string', enum: ['CALL', 'PUT', 'NEUTRO'] },
            confidence: { type: 'number' },
            rationale: { type: 'string' },
          },
          required: ['signal', 'confidence', 'rationale'],
        },
      });
      setAnalyses((prev) => ({ ...prev, [ev.id]: result }));
    } catch (err) {
      setErrors((prev) => ({ ...prev, [ev.id]: formatAIErrorMessage(err) }));
    } finally {
      setAnalyzingId(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {imminentEvents.map((ev) => {
        const diff = new Date(ev.event_date).getTime() - nowMs;
        const isCritical = diff <= 3 * 60 * 1000;
        const analysis = analyses[ev.id];
        const errorMsg = errors[ev.id];

        return (
          <div
            key={ev.id}
            className={cn(
              'rounded-2xl border p-4 backdrop-blur-xl transition-all',
              isCritical
                ? 'animate-pulse border-rose-500/70 bg-gradient-to-r from-rose-950/75 via-slate-900/90 to-amber-950/60 shadow-lg shadow-rose-900/30'
                : 'border-amber-500/40 bg-gradient-to-r from-amber-950/50 via-slate-900/80 to-slate-900/80'
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl',
                    isCritical ? 'bg-rose-500/20 text-rose-400' : 'bg-amber-500/20 text-amber-300'
                  )}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={isCritical ? 'danger' : 'warning'}>
                      {isCritical ? 'ALERTA CRÍTICO ≤ 3 MIN' : 'NOTÍCIA IMINENTE ≤ 10 MIN'}
                    </Badge>
                    <Badge variant="cyan">{ev.country}</Badge>
                    {ev.currency_pair && <Badge variant="neutral">{ev.currency_pair}</Badge>}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-white">{ev.title}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <CountdownTimer targetDate={ev.event_date} className="text-sm" />
                <Button
                  size="sm"
                  onClick={() => handleAnalyze(ev)}
                  disabled={analyzingId === ev.id}
                >
                  {analyzingId === ev.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Analisar
                </Button>
                <button
                  type="button"
                  aria-label="Dispensar alerta"
                  onClick={() => setDismissedIds((prev) => [...prev, ev.id])}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {analysis && (
              <div className="mt-3 rounded-xl border border-slate-700/70 bg-slate-950/70 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      analysis.signal === 'CALL'
                        ? 'success'
                        : analysis.signal === 'PUT'
                        ? 'danger'
                        : 'neutral'
                    }
                  >
                    Sinal IA: {analysis.signal}
                  </Badge>
                  <span className="font-semibold text-cyan-300">
                    Confiança: {analysis.confidence}%
                  </span>
                </div>
                <p className="mt-1.5 text-slate-300">{analysis.rationale}</p>
              </div>
            )}

            {errorMsg && (
              <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {errorMsg}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
