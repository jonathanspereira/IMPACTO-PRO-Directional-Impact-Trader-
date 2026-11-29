import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getRelativeDayLabel, getSaoPauloDayKey } from '@/utils/datePtBr';
import CalendarFilters from './CalendarFilters';
import EventCard from './EventCard';
import EventFormModal from './EventFormModal';
import EventAlertModal from './EventAlertModal';

const FAVORITES_KEY = 'impacto_pro_calendar_favorites';
const ALERTS_KEY = 'impacto_pro_calendar_alerts';

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function EconomicCalendar({
  events = [],
  onCreateEvent,
  onDeleteEvent,
  onSelectEvent,
  isCreating = false,
}) {
  const [impactFilter, setImpactFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [alertTarget, setAlertTarget] = useState(null);

  const [favorites, setFavorites] = useState(() => readJsonStorage(FAVORITES_KEY, []));
  const [alerts, setAlerts] = useState(() => readJsonStorage(ALERTS_KEY, {}));

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts));
    } catch {
      // Ignore
    }
  }, [alerts]);

  // Verifica alertas locais a cada 30s para disparo de Notification no dispositivo
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      events.forEach((ev) => {
        const cfg = alerts[ev.id];
        if (!cfg || cfg.fired) return;
        const evTime = new Date(ev.event_date).getTime();
        const triggerTime = evTime - cfg.minutesBefore * 60 * 1000;
        if (now >= triggerTime && now <= evTime) {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification(`Impacto Pro · ${ev.country}`, {
              body: `${ev.title} acontece em até ${cfg.minutesBefore} minutos.`,
            });
          }
          setAlerts((prev) => ({
            ...prev,
            [ev.id]: { ...cfg, fired: true },
          }));
        }
      });
    }, 30000);
    return () => clearInterval(timer);
  }, [events, alerts]);

  const countries = useMemo(() => {
    const set = new Set(events.map((e) => e.country).filter(Boolean));
    return Array.from(set).sort();
  }, [events]);

  const groupedEvents = useMemo(() => {
    const now = Date.now();
    const filtered = events
      .filter((e) => {
        const t = new Date(e.event_date).getTime();
        if (!Number.isNaN(t) && t < now) return false; // esconde eventos passados
        if (impactFilter !== 'all' && e.impact !== impactFilter) return false;
        if (countryFilter !== 'all' && e.country !== countryFilter) return false;
        if (onlyFavorites && !favorites.includes(e.id)) return false;
        return true;
      })
      .sort((a, b) => new Date(a.event_date) - new Date(b.event_date));

    const groups = [];
    const byDay = new Map();
    filtered.forEach((ev) => {
      const key = getSaoPauloDayKey(ev.event_date);
      if (!byDay.has(key)) {
        const group = { key, label: getRelativeDayLabel(ev.event_date), items: [] };
        byDay.set(key, group);
        groups.push(group);
      }
      byDay.get(key).items.push(ev);
    });
    return groups;
  }, [events, impactFilter, countryFilter, onlyFavorites, favorites]);

  const toggleFavorite = (id) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-violet-400" />
              <CardTitle>Calendário Econômico</CardTitle>
            </div>
            <CardDescription>
              Eventos futuros em ordem cronológica (fuso America/Sao_Paulo). Eventos passados são ocultados.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" />
            Adicionar Evento
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <CalendarFilters
            impactFilter={impactFilter}
            onImpactChange={setImpactFilter}
            countryFilter={countryFilter}
            onCountryChange={setCountryFilter}
            onlyFavorites={onlyFavorites}
            onToggleFavorites={() => setOnlyFavorites((v) => !v)}
            countries={countries}
          />

          {groupedEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
              Nenhum evento futuro encontrado com os filtros atuais.
            </div>
          ) : (
            <div className="space-y-5">
              {groupedEvents.map((group) => (
                <div key={group.key} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      {group.label}
                    </h4>
                  </div>
                  <div className="space-y-2">
                    {group.items.map((ev) => (
                      <EventCard
                        key={ev.id}
                        event={ev}
                        isFavorite={favorites.includes(ev.id)}
                        hasAlert={Boolean(alerts[ev.id])}
                        onToggleFavorite={toggleFavorite}
                        onOpenAlert={setAlertTarget}
                        onSelectEvent={onSelectEvent}
                        onDeleteEvent={onDeleteEvent}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <EventFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={onCreateEvent}
        isSubmitting={isCreating}
      />

      <EventAlertModal
        open={Boolean(alertTarget)}
        event={alertTarget}
        existingAlert={alertTarget ? alerts[alertTarget.id] : null}
        onClose={() => setAlertTarget(null)}
        onSaveAlert={(id, minutesBefore) =>
          setAlerts((prev) => ({ ...prev, [id]: { minutesBefore, fired: false } }))
        }
        onRemoveAlert={(id) =>
          setAlerts((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
          })
        }
      />
    </>
  );
}
