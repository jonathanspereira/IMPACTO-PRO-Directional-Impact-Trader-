import React, { useState } from 'react';
import { TrendingDown, TrendingUp, Minus, Target } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatSaoPaulo } from '@/utils/datePtBr';
import { cn } from '@/lib/utils';

export default function ImpactAnalysis({ event }) {
  const [bias, setBias] = useState(null); // 'buy' | 'sell' | null

  if (!event) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-violet-400" />
            <CardTitle>Viés Manual · Próximo Evento</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-400">
            Nenhum evento de alto impacto cadastrado. Adicione eventos no Calendário Econômico.
          </p>
        </CardContent>
      </Card>
    );
  }

  const hasActual = Boolean(event.actual);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-violet-400" />
          <CardTitle>Viés Manual · Próximo Evento</CardTitle>
        </div>
        <CardDescription>
          Registre o seu viés direcional manual após analisar o desvio Real × Previsão.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Info do evento */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">{event.country}</Badge>
            <Badge variant="danger">Alto Impacto</Badge>
            {event.currency_pair && <Badge variant="neutral">{event.currency_pair}</Badge>}
          </div>
          <p className="text-sm font-semibold text-slate-100">{event.title}</p>
          <p className="text-xs text-slate-400">
            {formatSaoPaulo(event.event_date, "dd/MM/yyyy 'às' HH:mm")} (BRT)
          </p>

          {/* Tabela anterior / previsão / real */}
          <div className="grid grid-cols-3 gap-2 mt-2 text-center">
            {[
              { label: 'Anterior', value: event.previous || '—', cls: 'text-slate-300' },
              { label: 'Previsão', value: event.forecast || '—', cls: 'text-cyan-300' },
              {
                label: 'Real',
                value: event.actual || 'Aguardando',
                cls: hasActual ? 'text-emerald-300' : 'text-slate-500',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-slate-800 bg-slate-900/60 p-2"
              >
                <span className="block text-[10px] text-slate-400">{item.label}</span>
                <span className={cn('text-sm font-bold', item.cls)}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Botões de viés */}
        <div>
          <p className="mb-2 text-xs font-medium text-slate-400">
            Defina seu viés direcional (Método de Impacto Direcional):
          </p>
          <div className="flex gap-2">
            <Button
              variant={bias === 'buy' ? 'success' : 'outline'}
              className={cn('flex-1', bias === 'buy' && 'border-emerald-500/50')}
              onClick={() => setBias((v) => (v === 'buy' ? null : 'buy'))}
            >
              <TrendingUp className="h-4 w-4" />
              COMPRA (Bullish)
            </Button>
            <Button
              variant="outline"
              className="border-slate-700 px-3"
              onClick={() => setBias(null)}
              title="Neutro"
            >
              <Minus className="h-4 w-4 text-slate-400" />
            </Button>
            <Button
              variant={bias === 'sell' ? 'destructive' : 'outline'}
              className={cn('flex-1', bias === 'sell' && 'border-rose-500/50')}
              onClick={() => setBias((v) => (v === 'sell' ? null : 'sell'))}
            >
              <TrendingDown className="h-4 w-4" />
              VENDA (Bearish)
            </Button>
          </div>
        </div>

        {bias && (
          <div
            className={cn(
              'rounded-xl border p-3 text-sm font-semibold flex items-center gap-2',
              bias === 'buy'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
            )}
          >
            {bias === 'buy' ? (
              <TrendingUp className="h-4 w-4 shrink-0" />
            ) : (
              <TrendingDown className="h-4 w-4 shrink-0" />
            )}
            Viés manual definido:{' '}
            <strong>{bias === 'buy' ? 'COMPRA' : 'VENDA'}</strong> para {event.currency_pair || event.country}.
            Aguarde o setup BB + MA14 para confirmar a entrada.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
