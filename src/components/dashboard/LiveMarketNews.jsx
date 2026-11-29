import React, { useState } from 'react';
import { Globe2, Loader2, RefreshCw } from 'lucide-react';
import { base44, formatAIErrorMessage } from '@/api/base44Client';
import { NEWS_REGIONS } from '@/utils/constants';
import { formatSaoPaulo } from '@/utils/datePtBr';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs } from '@/components/ui/tabs';

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

const SENTIMENT_BADGE = {
  alta: { label: 'Alta', variant: 'success' },
  baixa: { label: 'Baixa', variant: 'danger' },
  neutro: { label: 'Neutro', variant: 'neutral' },
};

export default function LiveMarketNews() {
  const [activeRegion, setActiveRegion] = useState(NEWS_REGIONS[0].id);
  const [cacheByRegion, setCacheByRegion] = useState({});
  const [loadingRegion, setLoadingRegion] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const regionObj = NEWS_REGIONS.find((r) => r.id === activeRegion) || NEWS_REGIONS[0];
  const cached = cacheByRegion[activeRegion];
  const isCacheFresh = cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS;

  const fetchRegionNews = async (force = false) => {
    if (!force && isCacheFresh) return;
    setLoadingRegion(activeRegion);
    setErrorMsg('');
    try {
      const response = await base44.integrations.Core.InvokeLLM({
        model: 'gemini_3_8_flash',
        add_context_from_internet: true,
        prompt: `Busque as 5 manchetes econômicas e de mercado financeiro mais recentes para a região "${regionObj.label}" (${regionObj.queryHint}). Traduza/escreva em português do Brasil, classifique o sentimento de cada manchete como "alta", "baixa" ou "neutro", e forneça um resumo geral do sentimento.`,
        response_json_schema: {
          type: 'object',
          properties: {
            overall_sentiment: { type: 'string', enum: ['alta', 'baixa', 'neutro'] },
            summary: { type: 'string' },
            headlines: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  source: { type: 'string' },
                  sentiment: { type: 'string', enum: ['alta', 'baixa', 'neutro'] },
                },
                required: ['title', 'sentiment'],
              },
            },
          },
          required: ['overall_sentiment', 'summary', 'headlines'],
        },
      });

      setCacheByRegion((prev) => ({
        ...prev,
        [activeRegion]: {
          ...response,
          headlines: Array.isArray(response?.headlines) ? response.headlines.slice(0, 5) : [],
          fetchedAtMs: Date.now(),
        },
      }));
    } catch (err) {
      setErrorMsg(formatAIErrorMessage(err));
    } finally {
      setLoadingRegion(null);
    }
  };

  const overallMeta = SENTIMENT_BADGE[cached?.overall_sentiment] || SENTIMENT_BADGE.neutro;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-cyan-400" />
            <CardTitle>Notícias ao Vivo</CardTitle>
            <Badge variant="neutral">Cache 5 min · Sob demanda</Badge>
          </div>
          <CardDescription>
            Manchetes regionais com leitura de sentimento (atualização manual para preservar créditos).
          </CardDescription>
        </div>

        <Button
          size="sm"
          onClick={() => fetchRegionNews(true)}
          disabled={loadingRegion === activeRegion}
        >
          {loadingRegion === activeRegion ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Atualizar Notícias
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        <Tabs
          tabs={NEWS_REGIONS.map((r) => ({ id: r.id, label: r.label }))}
          activeTab={activeRegion}
          onChange={(id) => {
            setActiveRegion(id);
            setErrorMsg('');
          }}
        />

        {errorMsg && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        {cached ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-400">Sentimento Geral:</span>
                <Badge variant={overallMeta.variant}>{overallMeta.label}</Badge>
              </div>
              <span className="text-[11px] text-slate-400">
                Coletado em {formatSaoPaulo(cached.fetchedAtMs, 'dd/MM HH:mm')} (BRT)
                {isCacheFresh ? ' · Cache ativo' : ' · Cache expirado'}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">{cached.summary}</p>

            <ul className="space-y-2">
              {cached.headlines.map((item, idx) => {
                const s = SENTIMENT_BADGE[item.sentiment] || SENTIMENT_BADGE.neutro;
                return (
                  <li
                    key={`${activeRegion}_${idx}`}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-100">{item.title}</p>
                      {item.source && (
                        <p className="mt-0.5 text-[11px] text-slate-400">Fonte: {item.source}</p>
                      )}
                    </div>
                    <Badge variant={s.variant} className="self-start sm:self-center">
                      {s.label}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center">
            <p className="text-sm text-slate-300">
              Nenhuma coleta carregada para <strong className="text-cyan-300">{regionObj.label}</strong>.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Clique em &quot;Atualizar Notícias&quot; para buscar 5 manchetes com sentimento por IA.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
