import React from 'react';
import { BarChart3, CheckCircle2, DollarSign, Percent } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export default function StatsBar({ trades = [] }) {
  const total = trades.length;
  const wins = trades.filter((t) => t.result === 'win').length;
  const losses = trades.filter((t) => t.result === 'loss').length;
  const decided = wins + losses;
  const winRate = decided > 0 ? Math.round((wins / decided) * 100) : 0;
  const netPnl = trades.reduce((acc, t) => acc + (Number(t.pnl) || 0), 0);

  const items = [
    {
      label: 'Total de Operações',
      value: String(total),
      sub: `${trades.filter((t) => t.result === 'pending').length} pendentes`,
      icon: BarChart3,
      accent: 'text-violet-400',
      bg: 'from-violet-500/15 to-transparent border-violet-500/20',
    },
    {
      label: 'Taxa de Acerto',
      value: `${winRate}%`,
      sub: `${decided} finalizadas`,
      icon: Percent,
      accent: 'text-cyan-400',
      bg: 'from-cyan-500/15 to-transparent border-cyan-500/20',
    },
    {
      label: 'Total de Wins',
      value: String(wins),
      sub: `${losses} losses`,
      icon: CheckCircle2,
      accent: 'text-emerald-400',
      bg: 'from-emerald-500/15 to-transparent border-emerald-500/20',
    },
    {
      label: 'P&L Líquido',
      value: `${netPnl >= 0 ? '+' : ''}${netPnl.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      sub: netPnl >= 0 ? 'Saldo positivo' : 'Saldo negativo',
      icon: DollarSign,
      accent: netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400',
      bg:
        netPnl >= 0
          ? 'from-emerald-500/15 to-transparent border-emerald-500/20'
          : 'from-rose-500/15 to-transparent border-rose-500/20',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Card
            key={item.label}
            className={cn(
              'bg-gradient-to-br p-4 transition hover:border-slate-700',
              item.bg
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{item.label}</span>
              <Icon className={cn('h-4 w-4', item.accent)} />
            </div>
            <div className={cn('mt-2 text-2xl font-bold tracking-tight', item.accent)}>
              {item.value}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">{item.sub}</p>
          </Card>
        );
      })}
    </div>
  );
}
