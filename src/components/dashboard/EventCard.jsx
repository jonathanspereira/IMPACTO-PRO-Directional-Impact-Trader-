import React from 'react';
import { Bell, BellRing, Star, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatSaoPaulo } from '@/utils/datePtBr';
import CountdownTimer from './CountdownTimer';
import { cn } from '@/lib/utils';

const IMPACT_META = {
  high: { label: 'Alto (3★)', variant: 'danger' },
  medium: { label: 'Médio (2★)', variant: 'warning' },
  low: { label: 'Baixo (1★)', variant: 'neutral' },
};

export default function EventCard({
  event,
  isFavorite,
  hasAlert,
  onToggleFavorite,
  onOpenAlert,
  onSelectEvent,
  onDeleteEvent,
}) {
  const impact = IMPACT_META[event.impact] || IMPACT_META.high;

  return (
    <div
      className={cn(
        'group rounded-xl border border-slate-800/90 bg-slate-950/60 p-3.5 transition hover:border-violet-500/40 hover:bg-slate-900/70'
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectEvent?.(event)}
          className="text-left focus:outline-none"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan">{event.country}</Badge>
            <Badge variant={impact.variant}>{impact.label}</Badge>
            {event.currency_pair && (
              <Badge variant="neutral">{event.currency_pair}</Badge>
            )}
          </div>
          <h4 className="mt-1.5 text-sm font-semibold text-slate-100 group-hover:text-violet-300">
            {event.title}
          </h4>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleFavorite?.(event.id)}
            title={isFavorite ? 'Remover dos favoritos' : 'Favoritar evento'}
            className={cn(
              'rounded-lg p-1.5 transition',
              isFavorite
                ? 'bg-amber-500/15 text-amber-400'
                : 'text-slate-500 hover:bg-slate-800 hover:text-slate-200'
            )}
          >
            <Star className={cn('h-4 w-4', isFavorite && 'fill-current')} />
          </button>

          <button
            type="button"
            onClick={() => onOpenAlert?.(event)}
            title="Configurar alerta de navegador"
            className={cn(
              'rounded-lg p-1.5 transition',
              hasAlert
                ? 'bg-cyan-500/15 text-cyan-300'
                : 'text-slate-500 hover:bg-slate-800 hover:text-slate-200'
            )}
          >
            {hasAlert ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          </button>

          {onDeleteEvent && (
            <button
              type="button"
              onClick={() => onDeleteEvent(event.id)}
              title="Excluir evento"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span>Horário (BRT): {formatSaoPaulo(event.event_date, 'HH:mm')}</span>
          <span>
            Anterior: <strong className="text-slate-200">{event.previous || '—'}</strong>
          </span>
          <span>
            Previsão: <strong className="text-cyan-300">{event.forecast || '—'}</strong>
          </span>
          <span>
            Real:{' '}
            <strong className={event.actual ? 'text-emerald-300' : 'text-slate-500'}>
              {event.actual || 'Aguardando'}
            </strong>
          </span>
        </div>
        <CountdownTimer targetDate={event.event_date} />
      </div>
    </div>
  );
}
