import React, { useState } from 'react';
import { BellRing } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { formatSaoPaulo } from '@/utils/datePtBr';

export default function EventAlertModal({
  open,
  event,
  existingAlert,
  onClose,
  onSaveAlert,
  onRemoveAlert,
}) {
  const [minutesBefore, setMinutesBefore] = useState(existingAlert?.minutesBefore || 10);
  const [statusMsg, setStatusMsg] = useState('');

  if (!event) return null;

  const handleSave = async () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Continue with local device alert even if browser permission dialog fails
      }
    }
    onSaveAlert?.(event.id, Number(minutesBefore));
    setStatusMsg('Alerta salvo neste dispositivo (localStorage).');
    setTimeout(() => {
      setStatusMsg('');
      onClose?.();
    }, 600);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Alerta de Navegador"
      description="As notificações de calendário ficam salvas localmente neste dispositivo."
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-2 text-cyan-300">
            <BellRing className="h-4 w-4" />
            <span className="text-sm font-semibold">{event.title}</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {event.country} · Horário (BRT): {formatSaoPaulo(event.event_date, 'dd/MM HH:mm')}
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">
            Avisar com antecedência de:
          </label>
          <Select
            value={minutesBefore}
            onChange={(e) => setMinutesBefore(Number(e.target.value))}
          >
            <option value={3}>3 minutos antes</option>
            <option value={5}>5 minutos antes</option>
            <option value={10}>10 minutos antes</option>
            <option value={15}>15 minutos antes</option>
            <option value={30}>30 minutos antes</option>
          </Select>
        </div>

        {statusMsg && <p className="text-xs text-emerald-400">{statusMsg}</p>}

        <div className="flex flex-wrap justify-between gap-2 pt-2">
          {existingAlert ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                onRemoveAlert?.(event.id);
                onClose?.();
              }}
            >
              Remover Alerta
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Fechar
            </Button>
            <Button type="button" onClick={handleSave}>
              Ativar Alerta
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
