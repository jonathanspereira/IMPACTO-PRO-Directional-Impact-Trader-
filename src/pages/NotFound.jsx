import React from 'react';
import { Link } from 'react-router-dom';
import { Home, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/30 to-cyan-500/30 border border-violet-500/30">
        <Zap className="h-10 w-10 text-violet-400" />
      </div>
      <div>
        <p className="text-7xl font-black text-transparent bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text">
          404
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-100">Página não encontrada</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          A rota solicitada não existe no Impacto Pro.
        </p>
      </div>
      <Button asChild>
        <Link to="/">
          <Home className="h-4 w-4" />
          Voltar ao Dashboard
        </Link>
      </Button>
    </div>
  );
}
