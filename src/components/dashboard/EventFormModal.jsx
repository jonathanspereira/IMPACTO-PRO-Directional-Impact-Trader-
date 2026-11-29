import React, { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';

function toLocalDatetimeInputValue(date = new Date(Date.now() + 30 * 60 * 1000)) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function EventFormModal({ open, onClose, onSubmit, isSubmitting }) {
  const [form, setForm] = useState({
    title: '',
    country: 'USD',
    impact: 'high',
    event_date: toLocalDatetimeInputValue(),
    previous: '',
    forecast: '',
    actual: '',
    currency_pair: 'EUR/USD',
    notes: '',
  });
  const [error, setError] = useState('');

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.country.trim() || !form.event_date) {
      setError('Preencha título, país/moeda e data/hora do evento.');
      return;
    }
    setError('');
    await onSubmit({
      ...form,
      title: form.title.trim(),
      country: form.country.trim().toUpperCase(),
      event_date: new Date(form.event_date).toISOString(),
    });
    setForm((prev) => ({
      ...prev,
      title: '',
      previous: '',
      forecast: '',
      actual: '',
      notes: '',
      event_date: toLocalDatetimeInputValue(),
    }));
    onClose?.();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cadastrar Evento Econômico"
      description="Adicione eventos relevantes ao calendário para análise de desvio (Real x Previsão)."
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Título do evento *
          </label>
          <Input
            placeholder="Ex.: Non-Farm Payroll (NFP)"
            value={form.title}
            onChange={(e) => handleChange('title', e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              País / Moeda *
            </label>
            <Input
              placeholder="USD, EUR, BRL"
              value={form.country}
              onChange={(e) => handleChange('country', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Impacto
            </label>
            <Select
              value={form.impact}
              onChange={(e) => handleChange('impact', e.target.value)}
            >
              <option value="high">Alto (high)</option>
              <option value="medium">Médio (medium)</option>
              <option value="low">Baixo (low)</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Data e hora *
            </label>
            <Input
              type="datetime-local"
              value={form.event_date}
              onChange={(e) => handleChange('event_date', e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Par afetado
            </label>
            <Input
              placeholder="Ex.: EUR/USD, USD/BRL"
              value={form.currency_pair}
              onChange={(e) => handleChange('currency_pair', e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Anterior
            </label>
            <Input
              placeholder="185K"
              value={form.previous}
              onChange={(e) => handleChange('previous', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Previsão
            </label>
            <Input
              placeholder="195K"
              value={form.forecast}
              onChange={(e) => handleChange('forecast', e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Real
            </label>
            <Input
              placeholder="Opcional"
              value={form.actual}
              onChange={(e) => handleChange('actual', e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Notas</label>
          <Textarea
            placeholder="Anotações sobre expectativa e pares sensíveis..."
            value={form.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
          />
        </div>

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando...' : 'Salvar Evento'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
