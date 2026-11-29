import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const TIMEZONE = 'America/Sao_Paulo';

export function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Converte uma data para partes equivalentes no fuso America/Sao_Paulo usando Intl.
 */
export function formatSaoPaulo(value, pattern = 'dd/MM/yyyy HH:mm') {
  const d = toDate(value);
  if (!d) return '—';
  // Get São Paulo local parts via Intl so it always renders in America/Sao_Paulo regardless of browser TZ
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .formatToParts(d)
    .reduce((acc, p) => {
      if (p.type !== 'literal') acc[p.type] = p.value;
      return acc;
    }, {});

  const hour = parts.hour === '24' ? '00' : parts.hour;
  const spDate = new Date(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(hour),
    Number(parts.minute),
    Number(parts.second)
  );
  return format(spDate, pattern, { locale: ptBR });
}

export function getSaoPauloDayKey(value) {
  const d = toDate(value);
  if (!d) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function getRelativeDayLabel(value) {
  const key = getSaoPauloDayKey(value);
  if (!key) return 'Data indefinida';
  const now = new Date();
  const todayKey = getSaoPauloDayKey(now);
  const tomorrowKey = getSaoPauloDayKey(new Date(now.getTime() + 24 * 3600 * 1000));
  if (key === todayKey) return 'Hoje';
  if (key === tomorrowKey) return 'Amanhã';
  return formatSaoPaulo(value, "EEEE, dd 'de' MMM");
}

export function formatCountdownMs(ms) {
  if (ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${pad(minutes)}m ${pad(seconds)}s`;
}
