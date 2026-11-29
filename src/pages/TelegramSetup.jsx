import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Send, XCircle } from 'lucide-react';
import { base44, formatAIErrorMessage } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatSaoPaulo } from '@/utils/datePtBr';

const STEPS = [
  {
    num: 1,
    title: 'Criar o bot no @BotFather',
    description: (
      <>
        No Telegram, inicie uma conversa com{' '}
        <strong className="text-cyan-300">@BotFather</strong> e envie o comando{' '}
        <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-violet-300">/newbot</code>.
        Siga as instruções para definir nome e username. No final você receberá um{' '}
        <strong className="text-amber-300">token de API</strong>.
      </>
    ),
  },
  {
    num: 2,
    title: 'Configurar o agente signal_bot',
    description: (
      <>
        No painel Base44, acesse o agente{' '}
        <strong className="text-cyan-300">signal_bot</strong> → aba{' '}
        <strong>Telegram</strong> → cole o token obtido no passo anterior.
      </>
    ),
  },
  {
    num: 3,
    title: 'Conectar o Telegram',
    description: (
      <>
        Clique em <strong className="text-violet-300">Conectar Telegram</strong> e inicie uma
        conversa com o seu bot. O bot enviará uma mensagem de boas-vindas e estará pronto para
        receber sinais automáticos do motor BB + MA14.
      </>
    ),
  },
];

export default function TelegramSetup() {
  const [testStatus, setTestStatus] = useState(null); // 'loading' | 'ok' | 'error'
  const [testMsg, setTestMsg] = useState('');

  const { data: signals = [], isLoading } = useQuery({
    queryKey: ['SignalAlert'],
    queryFn: () => base44.entities.SignalAlert.list('-signal_time', 20),
  });

  const handleSendTest = async () => {
    setTestStatus('loading');
    setTestMsg('');
    try {
      const conversations = await base44.agents.listConversations({ agent_name: 'signal_bot' });
      if (!conversations || conversations.length === 0) {
        setTestStatus('error');
        setTestMsg('Nenhuma conversa ativa do bot encontrada. Certifique-se de ter completado os 3 passos acima e iniciado uma conversa com o bot no Telegram.');
        return;
      }
      await Promise.all(
        conversations.map((conv) =>
          base44.agents.addMessage(conv, {
            role: 'user',
            content:
              '🧪 SINAL DE TESTE — Impacto Pro\n📊 Ativo: EURUSD\n🎯 Direção: COMPRA 🟢\n💰 Entrada: 1.0850\n⏱️ Timeframe: 5m\n⚡ Confiança: 85%\n✅ Teste de conectividade bem-sucedido!',
          })
        )
      );
      setTestStatus('ok');
      setTestMsg(`Sinal de teste enviado para ${conversations.length} conversa(s) com sucesso!`);
    } catch (err) {
      setTestStatus('error');
      setTestMsg(formatAIErrorMessage(err));
    }
  };

  const DIR_LABEL = { buy: 'COMPRA 🟢', sell: 'VENDA 🔴' };
  const RESULT_BADGE = {
    win: { label: 'WIN', variant: 'success' },
    loss: { label: 'LOSS', variant: 'danger' },
    pending: { label: 'Pendente', variant: 'neutral' },
  };

  return (
    <div className="space-y-5 py-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-cyan-400" />
            <CardTitle>Telegram · Sinais</CardTitle>
          </div>
          <CardDescription>
            Configure o bot do Telegram em 3 passos para receber sinais automáticos do motor BB + MA14.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* 3 passos */}
          <div className="space-y-3">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="flex gap-4 rounded-xl border border-slate-800/80 bg-slate-950/60 p-4"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/80 to-cyan-600/80 text-sm font-bold text-white shadow">
                  {step.num}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{step.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Botão de teste */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-500/30 bg-violet-500/10 p-4">
            <div className="flex-1">
              <p className="text-sm font-medium text-slate-100">Testar Conexão</p>
              <p className="text-xs text-slate-400">
                Envia uma mensagem de teste para todas as conversas ativas do bot.
              </p>
            </div>
            <Button
              onClick={handleSendTest}
              disabled={testStatus === 'loading'}
            >
              {testStatus === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Enviar Sinal de Teste
            </Button>
          </div>

          {testStatus === 'ok' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {testMsg}
            </div>
          )}
          {testStatus === 'error' && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {testMsg}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Histórico de sinais */}
      <Card>
        <CardHeader>
          <CardTitle>Últimos 20 Sinais Detectados</CardTitle>
          <CardDescription>
            Sinais gerados pelo motor BB (20, 2.0) + MA14, ordenados do mais recente.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <p className="text-sm text-slate-400">Carregando sinais...</p>
          ) : signals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
              Nenhum sinal gravado. Os sinais aparecem automaticamente quando o motor BB + MA14 detecta uma entrada válida.
            </div>
          ) : (
            <div className="space-y-2">
              {signals.map((s) => {
                const rb = RESULT_BADGE[s.result] || RESULT_BADGE.pending;
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="cyan">{s.pair}</Badge>
                      <span className={s.direction === 'buy' ? 'text-emerald-400' : 'text-rose-400'}>
                        {DIR_LABEL[s.direction] || s.direction}
                      </span>
                      {s.entry_price != null && (
                        <span className="text-slate-300">
                          Entrada: <strong>{s.entry_price}</strong>
                        </span>
                      )}
                      <Badge variant="neutral">{s.timeframe || '5m'}</Badge>
                      <Badge variant={rb.variant}>{rb.label}</Badge>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {formatSaoPaulo(s.signal_time || s.created_date, 'dd/MM HH:mm')} BRT
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
