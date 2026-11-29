import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatCountdownMs } from '@/utils/datePtBr';
import { cn } from '@/lib/utils';

export default function CountdownTimer({ targetDate, className, showIcon = true }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const targetMs = new Date(targetDate).getTime();
  const diff = targetMs - nowMs;

  if (Number.isNaN(targetMs)) {
    return <span className={cn('text-xs text-slate-400', className)}>—</span>;
  }

  if (diff <= 0) {
    return (
      <span className={cn('inline-flex items-center gap-1 text-xs font-semibold text-emerald-400', className)}>
        {showIcon && <Clock className="h-3.5 w-3.5" />}
        Em andamento / Divulgado
      </span>
    );
  }

  const isImminent = diff <= 3 * 60 * 1000;
  const isAttention = diff <= 10 * 60 * 1000;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-xs font-semibold',
        isImminent
          ? 'animate-pulse text-rose-400'
          : isAttention
          ? 'text-amber-300'
          : 'text-cyan-300',
        className
      )}
    >
      {showIcon && <Clock className="h-3.5 w-3.5" />}
      {formatCountdownMs(diff)}
    </span>
  );
}
