import React, { useState } from 'react';
import { Bot, Loader2, Sparkles } from 'lucide-react';
import { base44, formatAIErrorMessage } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatSaoPaulo } from '@/utils/datePtBr';
import { cn } from '@/lib/utils';

export default function AIAnalysis({ event, trades = [] }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAnalyze = async () => {
    if (!event) return;
    setLoading(true);
    setErrorMsg('');
    setResult(null);

    const recentTrades = trades.slice(0, 10).map(
      (t) =>
        `${t.currency_pair} ${t.direction} → ${t.result || 'pending'} (P&L: ${t.pnl ?? 'N/A'})`
    );

    try {
      const r = await base44.integrations.Core.InvokeLLM({
        model: 'gemini_3_8_flash',
        add_context_from_internet: false,
        prompt: `Você é um analista de trading especialista no Método de Impacto Direcional.
Evento: "${event.title}" (${event.country}), par ${event.currency_pair || 'N/A'}, anterior="${event.previous || 'N/A'}", previsão="${event.forecast || 'N/A'}", real="${event.actual || 'ainda não divulgado'}".
Últimas operações do trader: ${recentTrades.join('; ') || 'Nenhuma'}.
Faça uma análise apenas com os dados do evento e operações fornecidas; NÃO afirme que consultou notícias ou dados em tempo real. Se faltarem informações, declare a limitação. Forneça em português: viés (compra/venda/neutro), confiança %, stop loss em pips, take profit em pips, justificativa detalhada, níveis-chave e aviso de risco.`,
        response_json_schema: {
          type: 'object',
          properties: {
            bias: { type: 'string', enum: ['compra', 'venda', 'neutro'] },
            confidence: { type: 'number' },
            stop_loss_pips: { type: 'number' },
            take_profit_pips: { type: 'number' },
            rationale: { type: 'string' },
            key_levels: { type: 'string' },
            risk_warning: { type: 'string' },
          },
          required: ['bias', 'confidence', 'stop_loss_pips', 'take_profit_pips', 'rationale', 'risk_warning'],
        },
      });
      setResult(r);
    } catch (err) {
      setErrorMsg(formatAIErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-cyan-400" />
            <CardTitle>Análise Completa por IA</CardTitle>
            <Badge variant="neutral">1 crédito/análise</Badge>
          </div>
          <CardDescription>
            Cruza o evento selecionado + últimas 10 operações do diário. Não consulta notícias em tempo real.
          </CardDescription>
        </div>
        <Button onClick={handleAnalyze} disabled={loading || !event}>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Analisar com IA
        </Button>
      </CardHeader>

      <CardContent>
        {!event && (
          <p className="text-sm text-slate-400">Nenhum evento selecionado. Clique em um evento no Calendário.</p>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3 items-center">
              <Badge
                variant={
                  result.bias === 'compra' ? 'success' : result.bias === 'venda' ? 'danger' : 'neutral'
                }
                className="text-sm px-3 py-1"
              >
                {result.bias?.toUpperCase()}
              </Badge>
              <span className="text-cyan-300 font-semibold">Confiança: {result.confidence}%</span>
              <span className="text-emerald-300 text-sm">TP: +{result.take_profit_pips} pips</span>
              <span className="text-rose-300 text-sm">SL: -{result.stop_loss_pips} pips</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2 text-xs">
              <p className="text-slate-200 leading-relaxed">{result.rationale}</p>
              {result.key_levels && (
                <p className="text-cyan-300"><strong>Níveis-chave:</strong> {result.key_levels}</p>
              )}
              <div className={cn(
                'rounded-lg border p-2 mt-2',
                'border-amber-500/30 bg-amber-500/10 text-amber-200'
              )}>
                ⚠️ {result.risk_warning}
              </div>
            </div>
          </div>
        )}

        {!result && !errorMsg && !loading && event && (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center">
            <p className="text-sm text-slate-400">
              Clique em <strong className="text-violet-300">Analisar com IA</strong> para cruzar o evento{' '}
              <strong className="text-cyan-300">{event.title}</strong> com o histórico de operações.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
