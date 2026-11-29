import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { JOURNAL_SUGGESTED_ASSETS } from '@/utils/constants';
import { formatSaoPaulo } from '@/utils/datePtBr';
import StatsBar from '@/components/dashboard/StatsBar';

const RESULT_BADGE = {
  win: { label: 'WIN ✓', variant: 'success' },
  loss: { label: 'LOSS ✗', variant: 'danger' },
  breakeven: { label: 'Breakeven', variant: 'warning' },
  pending: { label: 'Pendente', variant: 'neutral' },
};

const DIR_BADGE = {
  buy: { label: 'COMPRA ▲', variant: 'success' },
  sell: { label: 'VENDA ▼', variant: 'danger' },
};

const EMPTY_FORM = {
  currency_pair: 'EUR/USD',
  direction: 'buy',
  entry_price: '',
  stop_loss: '',
  take_profit: '',
  lot_size: '',
  account_balance: '',
  risk_percent: '1',
  risk_amount: '',
  related_event: '',
  result: 'pending',
  pnl: '',
  notes: '',
};

export default function TradeJournal() {
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const { data: trades = [], isLoading } = useQuery({
    queryKey: ['TradeSetup'],
    queryFn: () => base44.entities.TradeSetup.list('-created_date', 500),
  });

  const createMut = useMutation({
    mutationFn: (data) => base44.entities.TradeSetup.create(data),
    onSuccess: () => {
      qc.invalidateQueries(['TradeSetup']);
      setFormOpen(false);
      setForm(EMPTY_FORM);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id) => base44.entities.TradeSetup.delete(id),
    onSuccess: () => qc.invalidateQueries(['TradeSetup']),
  });

  const handleField = (field, value) => setForm((p) => ({ ...p, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.currency_pair || !form.direction) {
      setFormError('Preencha pelo menos o par e a direção.');
      return;
    }
    setFormError('');
    const payload = {
      ...form,
      entry_price: form.entry_price ? Number(form.entry_price) : undefined,
      stop_loss: form.stop_loss ? Number(form.stop_loss) : undefined,
      take_profit: form.take_profit ? Number(form.take_profit) : undefined,
      lot_size: form.lot_size ? Number(form.lot_size) : undefined,
      account_balance: form.account_balance ? Number(form.account_balance) : undefined,
      risk_percent: form.risk_percent ? Number(form.risk_percent) : undefined,
      risk_amount: form.risk_amount ? Number(form.risk_amount) : undefined,
      pnl: form.pnl ? Number(form.pnl) : undefined,
    };
    await createMut.mutateAsync(payload);
  };

  return (
    <div className="space-y-5 py-4">
      {/* Stats totalizadores */}
      <StatsBar trades={trades} />

      {/* Lista de operações */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-violet-400" />
              <CardTitle>Diário de Trades</CardTitle>
            </div>
            <CardDescription>
              Registre operações, resultado e acompanhe P&amp;L e taxa de acerto em tempo real.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" />
            Nova Operação
          </Button>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <p className="text-sm text-slate-400">Carregando operações...</p>
          ) : trades.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center">
              <p className="text-sm text-slate-400">Nenhuma operação registrada ainda.</p>
              <p className="mt-1 text-xs text-slate-500">
                Clique em &quot;Nova Operação&quot; para começar.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {trades.map((t) => {
                const rb = RESULT_BADGE[t.result] || RESULT_BADGE.pending;
                const db = DIR_BADGE[t.direction] || DIR_BADGE.buy;
                return (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5 hover:border-violet-500/30"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="cyan">{t.currency_pair}</Badge>
                        <Badge variant={db.variant}>{db.label}</Badge>
                        <Badge variant={rb.variant}>{rb.label}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs text-slate-400">
                        {t.entry_price != null && (
                          <span>Entrada: <strong className="text-slate-200">{t.entry_price}</strong></span>
                        )}
                        {t.stop_loss != null && (
                          <span>SL: <strong className="text-rose-300">{t.stop_loss}</strong></span>
                        )}
                        {t.take_profit != null && (
                          <span>TP: <strong className="text-emerald-300">{t.take_profit}</strong></span>
                        )}
                        {t.pnl != null && (
                          <span>
                            P&amp;L:{' '}
                            <strong className={t.pnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {t.pnl >= 0 ? '+' : ''}{t.pnl}
                            </strong>
                          </span>
                        )}
                        {t.risk_percent != null && (
                          <span>Risco: <strong className="text-amber-300">{t.risk_percent}%</strong></span>
                        )}
                      </div>
                      {t.related_event && (
                        <p className="text-xs text-violet-300">📌 {t.related_event}</p>
                      )}
                      {t.notes && (
                        <p className="text-xs text-slate-400 italic">{t.notes}</p>
                      )}
                      <p className="text-[11px] text-slate-500">
                        {formatSaoPaulo(t.created_date, 'dd/MM/yyyy HH:mm')} (BRT)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMut.mutate(t.id)}
                      title="Excluir operação"
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de nova operação */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Registrar Operação"
        description="Preencha os dados da operação para o diário."
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Par / Ativo *</label>
              <Select value={form.currency_pair} onChange={(e) => handleField('currency_pair', e.target.value)}>
                {JOURNAL_SUGGESTED_ASSETS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Direção *</label>
              <Select value={form.direction} onChange={(e) => handleField('direction', e.target.value)}>
                <option value="buy">COMPRA (Buy)</option>
                <option value="sell">VENDA (Sell)</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Entrada</label>
              <Input type="number" step="any" placeholder="1.0850" value={form.entry_price} onChange={(e) => handleField('entry_price', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Stop Loss</label>
              <Input type="number" step="any" placeholder="1.0840" value={form.stop_loss} onChange={(e) => handleField('stop_loss', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Take Profit</label>
              <Input type="number" step="any" placeholder="1.0865" value={form.take_profit} onChange={(e) => handleField('take_profit', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Lote</label>
              <Input type="number" step="any" placeholder="0.10" value={form.lot_size} onChange={(e) => handleField('lot_size', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Saldo (R$/USD)</label>
              <Input type="number" step="any" placeholder="10000" value={form.account_balance} onChange={(e) => handleField('account_balance', e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Risco (%)</label>
              <Input type="number" step="0.1" min="0.1" max="100" placeholder="1.0" value={form.risk_percent} onChange={(e) => handleField('risk_percent', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Resultado</label>
              <Select value={form.result} onChange={(e) => handleField('result', e.target.value)}>
                <option value="pending">Pendente</option>
                <option value="win">WIN</option>
                <option value="loss">LOSS</option>
                <option value="breakeven">Breakeven</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">P&amp;L</label>
              <Input type="number" step="any" placeholder="0.00" value={form.pnl} onChange={(e) => handleField('pnl', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Evento relacionado</label>
            <Input placeholder="Ex.: NFP · 185K vs 195K previsto" value={form.related_event} onChange={(e) => handleField('related_event', e.target.value)} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Notas</label>
            <Textarea placeholder="Observações sobre a operação..." value={form.notes} onChange={(e) => handleField('notes', e.target.value)} />
          </div>

          {formError && <p className="text-xs text-rose-400">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? 'Salvando...' : 'Registrar Operação'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
