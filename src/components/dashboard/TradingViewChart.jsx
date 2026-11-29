import React, { useState } from 'react';
import { CandlestickChart, Maximize2, Minimize2 } from 'lucide-react';
import { STRATEGY_ASSETS, STRATEGY_TIMEFRAMES } from '@/utils/constants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function TradingViewChart({
  selectedPair = 'EURUSD',
  selectedTimeframe = '5m',
  onPairChange,
  onTimeframeChange,
}) {
  const [expanded, setExpanded] = useState(false);

  const asset = STRATEGY_ASSETS.find((a) => a.symbol === selectedPair) || STRATEGY_ASSETS[0];
  const tf =
    STRATEGY_TIMEFRAMES.find((t) => t.value === selectedTimeframe) || STRATEGY_TIMEFRAMES[1];

  const embedUrl = `https://s.tradingview.com/widgetembed/?frameElementId=tv_impacto_pro&symbol=${encodeURIComponent(
    asset.tvSymbol
  )}&interval=${encodeURIComponent(
    tf.tvInterval
  )}&hidesidetoolbar=0&symboledit=1&saveimage=0&toolbarbg=0f172a&studies=[]&theme=dark&style=1&timezone=America%2FSao_Paulo&withdateranges=1&locale=br`;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CandlestickChart className="h-4 w-4 text-cyan-400" />
            <CardTitle>Gráfico Principal · TradingView</CardTitle>
          </div>
          <CardDescription>
            Visualização em tempo real do ativo ({asset.label}) no fuso America/Sao_Paulo.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={asset.symbol}
            onChange={(e) => onPairChange?.(e.target.value)}
            className="h-8 w-40 text-xs"
            aria-label="Selecionar par do TradingView"
          >
            {STRATEGY_ASSETS.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.label}
              </option>
            ))}
          </Select>

          <Select
            value={tf.value}
            onChange={(e) => onTimeframeChange?.(e.target.value)}
            className="h-8 w-24 text-xs"
            aria-label="Selecionar timeframe do TradingView"
          >
            {STRATEGY_TIMEFRAMES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setExpanded((v) => !v)}
            className="h-8 text-xs"
          >
            {expanded ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                Reduzir
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                Expandir
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <div
          className={`overflow-hidden rounded-xl border border-slate-800 bg-slate-950 transition-all duration-200 ${
            expanded ? 'h-[620px]' : 'h-[390px]'
          }`}
        >
          <iframe
            title={`TradingView ${asset.symbol} ${tf.value}`}
            src={embedUrl}
            className="h-full w-full border-0"
            allowFullScreen
            loading="lazy"
          />
        </div>
      </CardContent>
    </Card>
  );
}
