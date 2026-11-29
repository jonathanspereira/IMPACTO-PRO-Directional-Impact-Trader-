import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import StatsBar from '@/components/dashboard/StatsBar';
import NewsSignalBar from '@/components/dashboard/NewsSignalBar';
import LiveMarketNews from '@/components/dashboard/LiveMarketNews';
import EconomicCalendar from '@/components/dashboard/EconomicCalendar';
import TradingViewChart from '@/components/dashboard/TradingViewChart';
import MarketOpenRadar from '@/components/dashboard/MarketOpenRadar';
import EventImpactRadar from '@/components/dashboard/EventImpactRadar';
import ImpactAnalysis from '@/components/dashboard/ImpactAnalysis';
import AIAnalysis from '@/components/dashboard/AIAnalysis';
import BollingerStrategy from '@/components/dashboard/BollingerStrategy';
import RiskCalculator from '@/components/dashboard/RiskCalculator';

export default function Dashboard() {
  const qc = useQueryClient();
  const [tvPair, setTvPair] = useState('EURUSD');
  const [tvTimeframe, setTvTimeframe] = useState('5m');

  const { data: trades = [] } = useQuery({
    queryKey: ['TradeSetup'],
    queryFn: () => base44.entities.TradeSetup.list('-created_date', 500),
  });

  const { data: events = [] } = useQuery({
    queryKey: ['EconomicEvent'],
    queryFn: () => base44.entities.EconomicEvent.list('event_date', 200),
  });

  const createEventMut = useMutation({
    mutationFn: (data) => base44.entities.EconomicEvent.create(data),
    onSuccess: () => qc.invalidateQueries(['EconomicEvent']),
  });

  const deleteEventMut = useMutation({
    mutationFn: (id) => base44.entities.EconomicEvent.delete(id),
    onSuccess: () => qc.invalidateQueries(['EconomicEvent']),
  });

  const [selectedEvent, setSelectedEvent] = useState(null);

  const nextEvent =
    events
      .filter((e) => e.impact === 'high' && new Date(e.event_date) > new Date())
      .sort((a, b) => new Date(a.event_date) - new Date(b.event_date))[0] || null;

  return (
    <div className="space-y-5 py-4">
      {/* Stats */}
      <StatsBar trades={trades} />

      {/* Alertas de notícias iminentes */}
      <NewsSignalBar events={events} />

      {/* Motor BB+MA14 — painel principal de sinais */}
      <BollingerStrategy />

      {/* Radar de abertura de mercados */}
      <MarketOpenRadar />

      {/* Radar de impacto de eventos */}
      <EventImpactRadar events={events} />

      {/* Análise de viés manual */}
      <ImpactAnalysis event={selectedEvent || nextEvent} />

      {/* Análise completa por IA */}
      <AIAnalysis event={selectedEvent || nextEvent} trades={trades} />

      {/* Calendário econômico */}
      <EconomicCalendar
        events={events}
        onCreateEvent={createEventMut.mutateAsync}
        onDeleteEvent={deleteEventMut.mutate}
        onSelectEvent={setSelectedEvent}
        isCreating={createEventMut.isPending}
      />

      {/* Notícias ao vivo por região */}
      <LiveMarketNews />

      {/* Gráfico TradingView */}
      <TradingViewChart
        selectedPair={tvPair}
        selectedTimeframe={tvTimeframe}
        onPairChange={setTvPair}
        onTimeframeChange={setTvTimeframe}
      />

      {/* Calculadora de risco */}
      <RiskCalculator />
    </div>
  );
}
