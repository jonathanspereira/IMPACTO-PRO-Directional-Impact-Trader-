// GLOBAL MARKET INTELLIGENCE AI — painel (dados reais do backend; nada inventado).
import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Bell, Database, Globe2, Landmark, LineChart, Newspaper, Radio, RefreshCw, Settings, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const _API_RAW = String(import.meta.env.VITE_ECONOMIC_INTELLIGENCE_URL ?? '').trim();
// same-origin (modelo Docker all-in-one): '/', '.', 'same-origin' → usa domínio próprio (/api,/events)
const SAME_ORIGIN = _API_RAW === '/' || _API_RAW === '.' || _API_RAW.toLowerCase() === 'same-origin';
const API = SAME_ORIGIN ? '' : _API_RAW.replace(/\/+$/, '');
const CONFIGURED = SAME_ORIGIN || Boolean(API);

const AREAS = [
  { id: 'global', label: 'Painel Global', icon: Globe2 },
  { id: 'news', label: 'Notícias em Tempo Real', icon: Newspaper },
  { id: 'central', label: 'Bancos Centrais', icon: Landmark },
  { id: 'indicators', label: 'Indicadores Econômicos', icon: Activity },
  { id: 'stocks', label: 'Monitoramento das Bolsas', icon: LineChart },
  { id: 'forex', label: 'Monitoramento Forex', icon: TrendingUp },
  { id: 'rates', label: 'Juros e Títulos', icon: Landmark },
  { id: 'commodities', label: 'Commodities', icon: TrendingUp },
  { id: 'alerts', label: 'Alertas Inteligentes', icon: Bell },
  { id: 'impact', label: 'Análise de Impacto pela IA', icon: Activity },
  { id: 'history', label: 'Histórico Econômico', icon: Database },
  { id: 'sources', label: 'Gerenciamento das Fontes e APIs', icon: Settings },
];

const STATUS_LABEL = { connected: 'CONECTADO', needs_credentials: 'PRECISA CREDENCIAL', unlicensed: 'LICENCIADO', unavailable: 'INDISPONÍVEL', error: 'ERRO', untested: 'NÃO TESTADO', not_configured: 'NÃO CONFIGURADO' };
const IMPACT_COLOR = { IMPACTO_MUITO_ALTO: 'rose', IMPACTO_ALTO: 'amber', IMPACTO_MODERADO: 'cyan', IMPACTO_BAIXO: 'neutral' };

async function api(path, opts) {
  if (!CONFIGURED) throw new Error('VITE_ECONOMIC_INTELLIGENCE_URL não configurada');
  const res = await fetch(`${API}${path}`, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export default function GlobalMarketIntelligence() {
  const [area, setArea] = useState('global');
  const [diag, setDiag] = useState(null);
  const [news, setNews] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [decisions, setDecisions] = useState([]);
  const [instruments, setInstruments] = useState(null);
  const [marketQuotes, setMarketQuotes] = useState([]);
  const [indicatorRows, setIndicatorRows] = useState([]);
  const [economicEvents, setEconomicEvents] = useState([]);
  const [sources, setSources] = useState([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!CONFIGURED) { setErr('VITE_ECONOMIC_INTELLIGENCE_URL não configurada — backend Global Market Intelligence AI não conectado. (Use URL externa OU "/" para same-origin all-in-one.)'); return; }
    setLoading(true); setErr('');
    try {
      const [d, n, a, an, cb, ins, s, mq, ir, ev] = await Promise.allSettled([
        api('/api/diagnostics'), api('/api/news?limit=100'), api('/api/alerts?limit=50'),
        api('/api/analyses?limit=50'), api('/api/central-bank?limit=50'), api('/api/markets/instruments'), api('/api/sources'),
        api('/api/markets?limit=100'), api('/api/indicators?limit=100'), api('/api/events-economic?limit=100'),
      ]);
      if (d.status === 'fulfilled') { setDiag(d.value); setSources(d.value.sources || []); }
      if (n.status === 'fulfilled') setNews(n.value.news || []);
      if (a.status === 'fulfilled') setAlerts(a.value.alerts || []);
      if (an.status === 'fulfilled') setAnalyses(an.value.analyses || []);
      if (cb.status === 'fulfilled') setDecisions(cb.value.decisions || []);
      if (ins.status === 'fulfilled') setInstruments(ins.value);
      if (s.status === 'fulfilled' && sources.length === 0) setSources(s.value.sources || []);
      if (mq.status === 'fulfilled') setMarketQuotes(mq.value.quotes || []);
      if (ir.status === 'fulfilled') setIndicatorRows(ir.value.indicators || []);
      if (ev.status === 'fulfilled') setEconomicEvents(ev.value.events || []);
    } catch (e) { setErr(e.message); } finally { setLoading(false); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // SSE atualização contínua
  useEffect(() => {
    if (!CONFIGURED) return;
    let es;
    try { es = new EventSource(`${API}/events`); es.addEventListener('alert', () => load()); } catch { /* ignore */ }
    return () => es && es.close();
  }, []);

  return (
    <div className="space-y-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Globe2 className="h-6 w-6 text-cyan-400" /> GLOBAL MARKET INTELLIGENCE AI
          </h1>
          <p className="text-xs text-slate-400">Central global de inteligência econômica · dados reais · sem invenção · fontes com licença.</p>
        </div>
        <Button variant="secondary" onClick={load} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Atualizar</Button>
      </div>

      {err && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300"><AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{err}</div>}

      {/* nav áreas */}
      <div className="flex flex-wrap gap-1.5">
        {AREAS.map((a) => { const I = a.icon; return (
          <button key={a.id} onClick={() => setArea(a.id)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${area === a.id ? 'bg-violet-500/20 text-violet-200' : 'text-slate-400 hover:bg-slate-800/60'}`}>
            <I className="h-3.5 w-3.5" />{a.label}
          </button>); })}
      </div>

      {/* Painel Global + diagnóstico */}
      {(area === 'global' || area === 'sources') && (
        <Card><CardHeader><CardTitle>Diagnóstico das integrações</CardTitle>
          <CardDescription>`connected` só após <b>testIntegration</b> confirmar dados reais. Sem chave → <i>precisa credencial</i>; licenciado sem feed → <i>licenciado</i>.</CardDescription></CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              <Badge variant="cyan">fontes {diag?.counts?.sources ?? sources.length}</Badge>
              <Badge variant="success">conectadas {diag?.counts?.connected ?? sources.filter(s=>s.status==='connected').length}</Badge>
              <Badge variant="neutral">credencial {diag?.counts?.needs_credentials ?? '—'}</Badge>
              <Badge variant="neutral">licenciado {diag?.counts?.unlicensed ?? '—'}</Badge>
              <Badge variant="neutral">notícias {diag?.counts?.news ?? 0}</Badge>
              <Badge variant="neutral">alertas {diag?.counts?.alerts ?? 0}</Badge>
              <Badge variant={diag?.llm_ready ? 'success' : 'neutral'}>LLM {diag?.llm_provider || '—'} {diag?.llm_ready ? 'on' : 'off'}</Badge>
            </div>
            {!CONFIGURED && <p className="text-amber-300">Backend não conectado: defina <code>VITE_ECONOMIC_INTELLIGENCE_URL</code> ou <code>/</code> (same-origin).</p>}
          </CardContent></Card>)}

      {/* CENTRAL GLOBAL DE NOTÍCIAS */}
      {area === 'news' && (
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><Newspaper className="h-4 w-4" /> CENTRAL GLOBAL DE NOTÍCIAS</CardTitle>
          <CardDescription>Notícias traduzidas para português do Brasil · mais recentes primeiro · sem duplicadas · horário de publicação e coleta · fonte, link e impacto.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {news.length === 0 ? <p className="text-xs text-slate-400">Nenhuma notícia coletada (sem fonte conectada ou sem credencial).</p> :
              news.map((n) => (
                <div key={n.id} className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-500">{n.published_at ? new Date(n.published_at).toLocaleString('pt-BR') : 's/d'} · {n.country || ''}</span>
                    <span className="text-slate-500">coleta {n.fetched_at ? new Date(n.fetched_at).toLocaleString('pt-BR') : ''}</span>
                  </div>
                  <div className="font-medium text-slate-100">{n.title_pt_br || n.title}</div>
                  <div className="text-slate-400">{n.source_name}{n.institution ? ` · ${n.institution}` : ''}</div>
                  {n.summary && <div className="mt-1 text-slate-300">{n.summary_pt_br || n.summary}</div>}
                  {n.link && <a href={n.link} target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">Ver notícia original</a>}
                </div>))}
          </CardContent></Card>)}

      {area === 'central' && <ListCard title="Bancos Centrais" items={decisions} render={(d) => `${d.bank}: ${d.decision}`} empty="Nenhuma decisão coletada." />}
      {area === 'indicators' && <ListCard title="Indicadores Econômicos (dados coletados)" items={indicatorRows} render={(i) => `${i.indicator || 'Indicador'} · ${i.country || '—'} · atual: ${i.actual ?? '—'} · anterior: ${i.previous ?? '—'} · período: ${i.reference_period || '—'} · fonte: ${i.source_name || i.source || '—'}`} empty="Nenhum indicador coletado. Configure uma fonte compatível; o painel não preenche valores fictícios." />}
      {area === 'indicators' && <ListCard title="Calendário Econômico Coletado" items={economicEvents} render={(e) => `${e.title} · ${e.country || '—'} · ${e.event_time || 'horário não informado'} · anterior ${e.previous ?? '—'} · previsão ${e.forecast ?? '—'} · divulgado ${e.actual ?? '—'}`} empty="Nenhum evento econômico coletado." />}
      {(area === 'stocks' || area === 'forex' || area === 'rates' || area === 'commodities') && (
        <Card><CardHeader><CardTitle>Monitoramento</CardTitle><CardDescription>Instrumentos monitorados; preços reais só com provedor conectado (sem cotações inventadas).</CardDescription></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {marketQuotes.length === 0 ? <p className="text-slate-400">Nenhuma cotação real coletada. Os instrumentos abaixo são apenas a lista de monitoramento, não preços atuais.</p> : marketQuotes.map((q) => <div key={q.id} className="flex flex-wrap justify-between gap-2 rounded border border-slate-800/70 px-2 py-2"><span className="font-semibold text-slate-100">{q.symbol}</span><span className="text-cyan-300">{q.price}</span><span className="text-slate-500">{q.source} · {q.as_of ? new Date(q.as_of).toLocaleString('pt-BR') : 'horário do provedor não informado'} · {q.as_of && Date.now() - Date.parse(q.as_of) > 900000 ? 'DESATUALIZADA (>15 min)' : q.as_of ? 'timestamp do provedor' : 'sem timestamp'} · {q.validation_status}</span></div>)}
            <details><summary className="cursor-pointer text-slate-400">Instrumentos monitorados (sem cotação)</summary><pre className="max-h-80 overflow-auto">{JSON.stringify(instruments?.instruments || instruments || {}, null, 1)}</pre></details>
          </CardContent></Card>)}
      {area === 'alerts' && <ListCard title="Alertas Inteligentes" items={alerts} render={(a) => `[${a.severity || ''}] ${a.title}`} empty="Sem alertas." />}
      {area === 'impact' && <ListCard title="Análise de Impacto pela IA" items={analyses} render={(a) => `${a.impact || ''} ${a.summary || ''}`} empty="Sem análises (LLM/notícias)." />}
      {area === 'history' && <ListCard title="Histórico Econômico" items={news} render={(n) => n.title} empty="Sem histórico." />}

      {/* fontes */}
      {(area === 'sources') && (
        <Card><CardHeader><CardTitle>Fontes e APIs</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {sources.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800/70 px-2 py-1.5">
                <span><b>{s.name}</b> <span className="text-slate-500">{s.kind}</span>{s.auth_required ? <span className="text-amber-300"> · requer chave</span> : ''}</span>
                <span className="flex items-center gap-2">
                  {s.missing_env?.length > 0 && <span className="text-slate-500">falta: {s.missing_env.join(', ')}</span>}
                  <Badge variant={s.status === 'connected' ? 'success' : 'neutral'}>{STATUS_LABEL[s.status] || s.status}</Badge>
                </span>
              </div>))}
          </CardContent></Card>)}

      <p className="text-[11px] text-slate-500"><Radio className="mr-1 inline h-3 w-3" /> IA separa <b>fatos confirmados</b>, <b>expectativas</b> e <b>hipóteses</b>; não dá compra/venda só pela notícia; sem probabilidade sem histórico validado; fontes licenciadas exigem credencial oficial; sem scraping.</p>
    </div>
  );
}

function ListCard({ title, items, render, empty }) {
  return (<Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader>
    <CardContent className="space-y-1.5 text-xs">
      {items.length === 0 ? <p className="text-slate-400">{empty}</p> : items.map((it, i) => <div key={i} className="rounded border border-slate-800/70 px-2 py-1.5 text-slate-300">{render(it)}</div>)}
    </CardContent></Card>);
}
