import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RefreshCw,
  Send,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { base44, formatAIErrorMessage } from '@/api/base44Client';
import {
  analyzeBollingerStrategy,
  generateSimulatedCandles,
  isNewsFilterBlocked,
} from '@/utils/bollingerEngine';
import { STRATEGY_ASSETS, STRATEGY_TIMEFRAMES } from '@/utils/constants';
import { playSignalSound } from '@/utils/soundAlert';
import { dispatchSignalNotification } from '@/utils/telegramNotifier';
import { formatSaoPaulo } from '@/utils/datePtBr';
import { formatAssetPrice } from '@/utils/constants';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';

// ── Mini Candlestick Chart (SVG) ───────────────────────────────────────────────
function MiniCandleChart({ candles, indicators, signals }) {
  const { upper, lower, middle, ma14 } = indicators;
  const W = 540;
  const H = 180;
  const PAD = { t: 10, r: 10, b: 20, l: 48 };
  const cw = (W - PAD.l - PAD.r) / candles.length;

  const prices = candles.flatMap((c) => [c.high, c.low]);
  const bbPrices = upper.filter(Boolean).concat(lower.filter(Boolean));
  const allPrices = prices.concat(bbPrices);
  const minP = Math.min(...allPrices);
  const maxP = Math.max(...allPrices);
  const range = maxP - minP || 1;

  const toY = (p) => PAD.t + ((maxP - p) / range) * (H - PAD.t - PAD.b);
  const toX = (i) => PAD.l + i * cw + cw / 2;

  const linePath = (arr) => {
    const pts = arr.map((v, i) => (v !== null ? `${toX(i)},${toY(v)}` : null)).filter(Boolean);
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p}`).join(' ');
  };

  const signalSet = new Set((signals || []).map((s) => s.index));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full overflow-visible"
      style={{ minHeight: 100 }}
    >
      {/* Banda de Bollinger (preenchimento) */}
      {upper.some(Boolean) && (
        <path
          d={`${linePath(upper)} L${toX(lower.length - 1)},${toY(lower[lower.length - 1])} ${linePath([...lower].reverse())
            .replace('M', 'L')
            .replace(/L(\d)/g, 'L$1')} Z`}
          fill="rgba(139,92,246,0.07)"
        />
      )}
      <path d={linePath(upper)} fill="none" stroke="rgba(139,92,246,0.5)" strokeWidth="1" />
      <path d={linePath(middle)} fill="none" stroke="rgba(139,92,246,0.3)" strokeWidth="0.8" strokeDasharray="4,4" />
      <path d={linePath(lower)} fill="none" stroke="rgba(139,92,246,0.5)" strokeWidth="1" />

      {/* MA14 */}
      <path d={linePath(ma14)} fill="none" stroke="rgba(34,211,238,0.75)" strokeWidth="1.5" />

      {/* Velas */}
      {candles.map((c, i) => {
        const isBull = c.close >= c.open;
        const color = isBull ? '#10b981' : '#f43f5e';
        const bodyTop = toY(Math.max(c.open, c.close));
        const bodyBot = toY(Math.min(c.open, c.close));
        const bodyH = Math.max(bodyBot - bodyTop, 1);
        const x = toX(i);
        const isSignal = signalSet.has(i);
        return (
          <g key={i}>
            <line x1={x} y1={toY(c.high)} x2={x} y2={toY(c.low)} stroke={color} strokeWidth="0.8" opacity="0.7" />
            <rect
              x={x - cw * 0.3}
              y={bodyTop}
              width={cw * 0.6}
              height={bodyH}
              fill={color}
              opacity={isSignal ? 1 : 0.75}
              rx="0.5"
            />
            {isSignal && (
              <circle
                cx={x}
                cy={toY(c.close) - 7}
                r="3.5"
                fill={isBull ? '#10b981' : '#f43f5e'}
                stroke="#0f172a"
                strokeWidth="1"
              />
            )}
          </g>
        );
      })}

      {/* Eixo Y labels */}
      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
        const price = maxP - frac * range;
        const y = PAD.t + frac * (H - PAD.t - PAD.b);
        return (
          <g key={frac}>
            <line x1={PAD.l - 4} y1={y} x2={W - PAD.r} y2={y} stroke="rgba(100,116,139,0.15)" />
            <text x={PAD.l - 6} y={y + 3} textAnchor="end" fontSize="8" fill="#64748b">
              {price.toFixed(4)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Checklist Row ────────────────────────────────────────────────────────────
function CheckRow({ ok, label }) {
  return (
    <div className={cn('flex items-center gap-2 text-xs', ok ? 'text-emerald-300' : 'text-slate-500')}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
      {label}
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────
export default function BollingerStrategy() {
  const [pair, setPair] = useState('EURUSD');
  const [timeframe, setTimeframe] = useState('5m');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [showRules, setShowRules] = useState(false);
  const prevSignalId = useRef(null);

  const isNewsBlocked = isNewsFilterBlocked(new Date());

  const runAnalysis = useCallback(
    (candles, isLive = false) => {
      const res = analyzeBollingerStrategy(candles, {
        pair,
        timeframe,
        ignoreNewsFilter: false,
        referenceNow: null,
        filterLast3Hours: true,
      });
      setAnalysis({ ...res, isLive });
      return res;
    },
    [pair, timeframe]
  );

  // Carrega simulação inicial ou ao trocar par/timeframe
  useEffect(() => {
    const candles = generateSimulatedCandles(pair, timeframe, new Date());
    const res = runAnalysis(candles, false);

    // Dispara sinal novo se diferente do último
    if (res.latestSignal && res.latestSignal.id !== prevSignalId.current) {
      prevSignalId.current = res.latestSignal.id;
      if (soundEnabled) playSignalSound(res.latestSignal.direction);
      dispatchSignalNotification(res.latestSignal, { persist: true }).catch(() => {});
    }
  }, [pair, timeframe, runAnalysis, soundEnabled]);

  const handleRefreshLive = async () => {
    setLoading(true);
    setLiveError('');
    try {
      const asset = STRATEGY_ASSETS.find((a) => a.symbol === pair);
      const tf = STRATEGY_TIMEFRAMES.find((t) => t.value === timeframe);
      const prompt = `Busque 80 velas OHLC reais e atuais do ativo ${asset?.tvSymbol || pair} no timeframe ${tf?.label || timeframe}. Responda com JSON válido: array de 80 objetos {time, open, high, low, close} ordenado do mais antigo ao mais recente. time em ISO 8601. Valores numéricos sem aspas.`;
      const response = await base44.integrations.Core.InvokeLLM({
        model: 'gemini_3_8_flash',
        add_context_from_internet: true,
        prompt,
        response_json_schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              time: { type: 'string' },
              open: { type: 'number' },
              high: { type: 'number' },
              low: { type: 'number' },
              close: { type: 'number' },
            },
            required: ['time', 'open', 'high', 'low', 'close'],
          },
        },
      });
      const candles = Array.isArray(response) ? response : [];
      if (candles.length < 25) {
        throw new Error('Dados insuficientes recebidos da IA (mín. 25 velas). Tente novamente.');
      }
      const res = runAnalysis(candles, true);
      if (res.latestSignal && res.latestSignal.id !== prevSignalId.current) {
        prevSignalId.current = res.latestSignal.id;
        if (soundEnabled) playSignalSound(res.latestSignal.direction);
        dispatchSignalNotification(res.latestSignal, { persist: true }).catch(() => {});
      }
    } catch (err) {
      setLiveError(formatAIErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const { latestSignal, signals = [], stats, checklist, candles = [], indicators = {}, isLive } = analysis || {};
  const asset = STRATEGY_ASSETS.find((a) => a.symbol === pair) || STRATEGY_ASSETS[0];
  const isBuy = latestSignal?.direction === 'buy';

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-violet-500 shadow shadow-violet-500/60" />
            <CardTitle>BB + MA14 · Tempo Real</CardTitle>
            {isLive && <Badge variant="success">Dados ao vivo</Badge>}
            {!isLive && <Badge variant="neutral">Simulação</Badge>}
            {isNewsBlocked && (
              <Badge variant="warning" className="animate-pulse">
                ⚠️ Janela de notícias — Sinais pausados
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-300">
              {stats?.winRate ?? 0}% · {stats?.wins ?? 0}W/{stats?.losses ?? 0}L
            </span>
            <button
              type="button"
              title={soundEnabled ? 'Silenciar alertas sonoros' : 'Ativar alertas sonoros'}
              onClick={() => setSoundEnabled((v) => !v)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            >
              {soundEnabled ? <Bell className="h-4 w-4 text-cyan-400" /> : <BellOff className="h-4 w-4" />}
            </button>
            <Button size="icon" variant="ghost" asChild>
              <Link to="/TelegramSetup" title="Configurar Telegram">
                <Send className="h-4 w-4 text-violet-400" />
              </Link>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleRefreshLive}
              disabled={loading}
              title="Buscar 80 velas reais via IA (consome 1 crédito)"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Atualizar
            </Button>
          </div>
        </div>

        {/* Seletores */}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={pair} onChange={(e) => setPair(e.target.value)} className="h-8 w-44 text-xs">
            {STRATEGY_ASSETS.map((a) => (
              <option key={a.symbol} value={a.symbol}>{a.label}</option>
            ))}
          </Select>
          <Select value={timeframe} onChange={(e) => setTimeframe(e.target.value)} className="h-8 w-24 text-xs">
            {STRATEGY_TIMEFRAMES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </Select>
        </div>

        {isNewsBlocked && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            ⚠️ Janela de alta volatilidade ativa (12h–18h UTC / 09h–15h BRT) · Estratégia pausada · Aguarde o término da janela.
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {liveError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {liveError}
          </div>
        )}

        {/* Cartão do sinal atual */}
        {latestSignal ? (
          <div
            className={cn(
              'rounded-2xl border p-4',
              isBuy
                ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-950/60 to-slate-900/80'
                : 'border-rose-500/50 bg-gradient-to-br from-rose-950/60 to-slate-900/80'
            )}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-xl',
                    isBuy ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                  )}
                >
                  {isBuy ? <TrendingUp className="h-6 w-6" /> : <TrendingDown className="h-6 w-6" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className={cn('text-lg font-black', isBuy ? 'text-emerald-300' : 'text-rose-300')}>
                      {isBuy ? 'COMPRA 🟢' : 'VENDA 🔴'}
                    </span>
                    <Badge variant={isBuy ? 'success' : 'danger'}>{latestSignal.confidence}%</Badge>
                    <Badge
                      variant={
                        latestSignal.result === 'win'
                          ? 'success'
                          : latestSignal.result === 'loss'
                          ? 'danger'
                          : 'neutral'
                      }
                    >
                      {latestSignal.result?.toUpperCase()}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {formatSaoPaulo(latestSignal.time, 'dd/MM HH:mm')} BRT · {asset.label} · {timeframe}
                  </p>
                </div>
              </div>
              <div className="text-right space-y-0.5">
                <p className="text-xs text-slate-400">Entrada</p>
                <p className="text-xl font-bold text-white">
                  {formatAssetPrice(latestSignal.entryPrice, pair)}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
              {[
                { label: 'BB Upper', value: formatAssetPrice(latestSignal.upperBand, pair), cls: 'text-violet-300' },
                { label: 'BB Lower', value: formatAssetPrice(latestSignal.lowerBand, pair), cls: 'text-violet-300' },
                { label: 'MA14', value: formatAssetPrice(latestSignal.ma14, pair), cls: 'text-cyan-300' },
                { label: 'TP / SL', value: '15 / 10 pips', cls: 'text-amber-300' },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-slate-800 bg-slate-950/50 p-2 text-center">
                  <span className="block text-[10px] text-slate-400">{item.label}</span>
                  <span className={cn('font-semibold', item.cls)}>{item.value}</span>
                </div>
              ))}
            </div>

            {/* Checklist */}
            <div className="mt-3 grid grid-cols-2 gap-1 sm:grid-cols-3">
              <CheckRow ok={checklist?.hasMinCandles} label="≥ 25 velas disponíveis" />
              <CheckRow ok={checklist?.hasSqueezeRecent} label="Compressão detectada" />
              <CheckRow ok={checklist?.isExpanding} label="Expansão das bandas" />
              <CheckRow ok={checklist?.hasThreeCandles} label="3 velas consecutivas" />
              <CheckRow ok={checklist?.hasBreakout} label="Rompimento da banda" />
              <CheckRow ok={checklist?.maConfirming} label="MA14 confirmando" />
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center">
            <p className="text-sm text-slate-400">
              {isNewsBlocked
                ? 'Estratégia pausada · Janela de notícias ativa.'
                : 'Nenhum sinal detectado nas últimas 3 horas. Aguardando compressão → expansão → 3 velas.'}
            </p>
          </div>
        )}

        {/* Mini chart SVG */}
        {candles.length >= 25 && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2">
            <MiniCandleChart candles={candles} indicators={indicators} signals={signals} />
          </div>
        )}

        {/* Resultados recentes */}
        {signals.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-400">Resultados recentes (janela 3h):</p>
            <div className="flex flex-wrap gap-1.5">
              {signals.map((s) => (
                <Badge
                  key={s.id}
                  variant={s.result === 'win' ? 'success' : s.result === 'loss' ? 'danger' : 'neutral'}
                >
                  {s.direction === 'buy' ? '▲' : '▼'} {s.result?.toUpperCase()}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Resumo das regras */}
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition"
        >
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showRules && 'rotate-180')} />
          {showRules ? 'Ocultar' : 'Ver'} resumo das regras da estratégia
        </button>

        {showRules && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300 space-y-1.5">
            <p>🔵 <strong>BB (20, 2.0) + MA14</strong> · Warmup na 22ª vela · Mín. 25 velas</p>
            <p>1️⃣ <strong>Compressão:</strong> largura atual ≤ largura das 5 velas anteriores</p>
            <p>2️⃣ <strong>Pós-compressão:</strong> squeeze em alguma das últimas 10 velas</p>
            <p>3️⃣ <strong>Expansão:</strong> largura atual supera anterior em &gt;0,3%</p>
            <p>4️⃣ <strong>Padrão:</strong> 3 velas consecutivas + fechamento além da banda + MA14 na mesma direção (2 pontos)</p>
            <p>5️⃣ <strong>Filtro:</strong> sem sinais das 12h às 18h UTC (janela de notícias)</p>
            <p>📊 <strong>Backtest:</strong> TP 15 pips · SL 10 pips · até 5 velas seguintes</p>
            <p>🔊 Som: 880 Hz (compra) · 440 Hz (venda) · 2 bipes</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
