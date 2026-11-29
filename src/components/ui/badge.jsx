import React from 'react';
import { cn } from '@/lib/utils';

const VARIANTS = {
  default: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  danger: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  warning: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  neutral: 'bg-slate-800/80 text-slate-300 border-slate-700/80',
};

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        VARIANTS[variant] || VARIANTS.default,
        className
      )}
      {...props}
    />
  );
}
