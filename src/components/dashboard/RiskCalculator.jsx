import React, { useState } from 'react';
import { DollarSign } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { RISK_PAIR_TABLE } from '@/utils/constants';

function calcLot(balance, riskPct, stopPips, pairRow) {
  if (!balance || !riskPct || !stopPips || !pairRow) return null;
  const riskAmount = (balance * riskPct) / 100;
  const pipValue = pairRow.pipValuePerLot;
  const lotSize = riskAmount / (stopPips * pipValue);
  return { riskAmount, lotSize };
}

export default function RiskCalculator() {
  const [balance, setBalance] = useState('10000');
  const [riskPct, setRiskPct] = useState('1');
  const [stopPips, setStopPips] = useState('10');
  const [pair, setPair] = useState(RISK_PAIR_TABLE[0].pair);

  const pairRow = RISK_PAIR_TABLE.find((p) => p.pair === pair) || RISK_PAIR_TABLE[0];
  const result = calcLot(Number(balance), Number(riskPct), Number(stopPips), pairRow);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-emerald-400" />
          <CardTitle>Calculadora de Risco</CardTitle>
        </div>
        <CardDescription>
          Calcule o tamanho ideal de lote e o valor em risco por operação (SL/TP padrão: 10/15 pips).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Saldo (R$/USD)</label>
            <Input
              type="number"
              min="0"
              step="100"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="10000"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Risco (%)</label>
            <Input
              type="number"
              min="0.1"
              max="100"
              step="0.1"
              value={riskPct}
              onChange={(e) => setRiskPct(e.target.value)}
              placeholder="1.0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Stop (pips)</label>
            <Input
              type="number"
              min="1"
              step="1"
              value={stopPips}
              onChange={(e) => setStopPips(e.target.value)}
              placeholder="10"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Par</label>
            <Select value={pair} onChange={(e) => setPair(e.target.value)}>
              {RISK_PAIR_TABLE.map((p) => (
                <option key={p.pair} value={p.pair}>{p.pair}</option>
              ))}
            </Select>
          </div>
        </div>

        {result && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
              <span className="block text-xs text-slate-400">Valor em Risco</span>
              <span className="mt-1 block text-2xl font-bold text-emerald-300">
                {pairRow.currency}{' '}
                {result.riskAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-center">
              <span className="block text-xs text-slate-400">Lote Sugerido</span>
              <span className="mt-1 block text-2xl font-bold text-cyan-300">
                {result.lotSize.toFixed(2)}
              </span>
            </div>
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 text-center">
              <span className="block text-xs text-slate-400">Pip Value (1 lote)</span>
              <span className="mt-1 block text-2xl font-bold text-violet-300">
                {pairRow.currency} {pairRow.pipValuePerLot.toFixed(2)}
              </span>
            </div>
          </div>
        )}

        {/* Tabela de pips */}
        <div className="rounded-xl border border-slate-800 overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-900/80">
              <tr>
                <th className="px-3 py-2 text-left text-slate-400">Par</th>
                <th className="px-3 py-2 text-center text-slate-400">Pip Size</th>
                <th className="px-3 py-2 text-center text-slate-400">Pip Value / Lote</th>
                <th className="px-3 py-2 text-center text-slate-400">Moeda</th>
              </tr>
            </thead>
            <tbody>
              {RISK_PAIR_TABLE.map((row, idx) => (
                <tr
                  key={row.pair}
                  className={idx % 2 === 0 ? 'bg-slate-950/40' : 'bg-slate-900/30'}
                >
                  <td className="px-3 py-1.5 text-slate-200 font-medium">{row.pair}</td>
                  <td className="px-3 py-1.5 text-center text-slate-400">{row.pipSize}</td>
                  <td className="px-3 py-1.5 text-center text-cyan-300">{row.pipValuePerLot}</td>
                  <td className="px-3 py-1.5 text-center text-slate-400">{row.currency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
