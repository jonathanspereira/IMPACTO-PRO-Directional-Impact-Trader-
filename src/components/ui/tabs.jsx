import React from 'react';
import { cn } from '@/lib/utils';

export function Tabs({ tabs, activeTab, onChange, className }) {
  return (
    <div
      className={cn(
        'flex flex-wrap gap-1.5 rounded-xl border border-slate-800/80 bg-slate-950/60 p-1',
        className
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
              active
                ? 'bg-gradient-to-r from-violet-600/90 to-cyan-600/90 text-white shadow'
                : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
