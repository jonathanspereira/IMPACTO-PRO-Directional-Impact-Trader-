import React from 'react';
import { cn } from '@/lib/utils';

const VARIANTS = {
  default:
    'bg-gradient-to-r from-violet-600 to-cyan-600 text-white hover:from-violet-500 hover:to-cyan-500 shadow-lg shadow-violet-900/30',
  secondary:
    'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 border border-slate-700/70',
  outline:
    'border border-slate-700 bg-slate-900/50 text-slate-200 hover:bg-slate-800/70 hover:text-white',
  ghost: 'text-slate-300 hover:bg-slate-800/60 hover:text-white',
  destructive:
    'bg-rose-600/90 text-white hover:bg-rose-500 border border-rose-500/40',
  success:
    'bg-emerald-600/90 text-white hover:bg-emerald-500 border border-emerald-500/40',
};

const SIZES = {
  default: 'h-9 px-4 py-2 text-sm',
  sm: 'h-8 px-3 text-xs',
  lg: 'h-10 px-5 text-sm',
  icon: 'h-9 w-9 p-0',
};

export const Button = React.forwardRef(function Button(
  { className, variant = 'default', size = 'default', type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant] || VARIANTS.default,
        SIZES[size] || SIZES.default,
        className
      )}
      {...props}
    />
  );
});
