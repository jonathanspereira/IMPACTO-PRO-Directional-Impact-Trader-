import { STRATEGY_ASSETS, STRATEGY_TIMEFRAMES } from './constants.js';

export const BB_PERIOD = 20;
export const BB_STD_DEV = 2.0;
export const MA_PERIOD = 14;
export const WARMUP_INDEX = 21; // 22ª vela (índice 21 em base 0)
export const MIN_CANDLES = 25;
export const SQUEEZE_LOOKBACK = 5;
export const POST_SQUEEZE_WINDOW = 10;
export const EXPANSION_MIN_RATIO = 1.003; // > 0,3%
export const TP_TICKS = 15;
export const SL_TICKS = 10;
export const SIGNAL_DISPLAY_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 horas

/**
 * Verifica se um timestamp está na janela de notícias bloqueada: 12h–18h UTC (09h–15h BRT).
 */
export function isNewsFilterBlocked(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return false;
  const utcHour = d.getUTCHours();
  return utcHour >= 12 && utcHour < 18;
}

/**
 * PRNG determinístico (Mulberry32) a partir de uma string semente.
 */
function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gera 80 velas OHLC simuladas determinísticas (mesma semente por ativo + timeframe),
 * com zona de compressão forçada e rompimento de 3 velas próximo ao final.
 */
export function generateSimulatedCandles(pair = 'EURUSD', timeframe = '5m', endTime = new Date()) {
  const asset = STRATEGY_ASSETS.find((a) => a.symbol === pair) || STRATEGY_ASSETS[0];
  const tf = STRATEGY_TIMEFRAMES.find((t) => t.value === timeframe) || STRATEGY_TIMEFRAMES[1];
  const basePrice = asset.basePrice;
  const tfMs = tf.minutes * 60 * 1000;
  const count = 80;

  // Arredonda o horário final para o múltiplo do timeframe
  const endMs = Math.floor(new Date(endTime).getTime() / tfMs) * tfMs;
  const rng = createSeededRng(`${pair}_${timeframe}`);
  const bullishBreakout = rng() >= 0.45;
  const decimals = asset.decimals;
  const round = (v) => Number(v.toFixed(Math.max(decimals, 4)));

  // Escala relativa ao ativo para gerar ondas visíveis e compressão clara
  const normalAmp = Math.max(basePrice * 0.0022, 0.0022);
  const squeezeAmp = Math.max(basePrice * 0.00012, 0.00012);
  const breakoutStep = Math.max(basePrice * 0.0028, 0.0026);

  const candles = [];
  let price = basePrice;

  // Fase 1 (0..55): movimento oscilatório com amplitude normal para estabelecer largura de banda ampla
  for (let i = 0; i <= 55; i += 1) {
    const wave = Math.sin(i * 0.45) * normalAmp * 0.9 + (rng() - 0.5) * normalAmp * 0.8;
    const open = price;
    const close = Math.max(basePrice * 0.5, open + wave * 0.55);
    const wickUp = rng() * normalAmp * 0.4;
    const wickDown = rng() * normalAmp * 0.4;
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;
    candles.push({
      time: new Date(endMs - (count - 1 - i) * tfMs).toISOString(),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
    });
    price = close;
  }

  // Fase 2 (56..70): zona de compressão forçada (15 velas muito estreitas para comprimir BB20 e achatar MA14)
  const anchor = price;
  for (let i = 56; i <= 70; i += 1) {
    const drift = ((i % 2 === 0 ? 1 : -1) * squeezeAmp * 0.6) + (rng() - 0.5) * squeezeAmp * 0.4;
    const open = price;
    const close = anchor + drift;
    const high = Math.max(open, close) + squeezeAmp * 0.35;
    const low = Math.min(open, close) - squeezeAmp * 0.35;
    candles.push({
      time: new Date(endMs - (count - 1 - i) * tfMs).toISOString(),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
    });
    price = close;
  }

  // Fase 3 (71): vela preparatória sutil na direção do rompimento para iniciar inclinação da MA14
  {
    const dir = bullishBreakout ? 1 : -1;
    const open = price;
    const close = open + dir * breakoutStep * 0.18;
    const high = Math.max(open, close) + squeezeAmp * 0.3;
    const low = Math.min(open, close) - squeezeAmp * 0.3;
    candles.push({
      time: new Date(endMs - (count - 1 - 71) * tfMs).toISOString(),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
    });
    price = close;
  }

  // Fase 4 (72..74): padrão de 3 velas consecutivas com rompimento forte da Banda de Bollinger e MA14 na mesma direção
  const dir = bullishBreakout ? 1 : -1;
  const stepFactors = [0.45, 0.72, 1.15];
  for (let idx = 0; idx < 3; idx += 1) {
    const i = 72 + idx;
    const open = price;
    const body = dir * breakoutStep * stepFactors[idx];
    const close = open + body;
    const high = Math.max(open, close) + breakoutStep * 0.12;
    const low = Math.min(open, close) - breakoutStep * 0.08;
    candles.push({
      time: new Date(endMs - (count - 1 - i) * tfMs).toISOString(),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
    });
    price = close;
  }

  // Fase 5 (75..79): 5 velas pós-sinal para permitir backtest automático (WIN/LOSS/PENDING)
  for (let i = 75; i < count; i += 1) {
    const followBias = (rng() - 0.38) * dir * breakoutStep * 0.45;
    const open = price;
    const close = open + followBias;
    const high = Math.max(open, close) + breakoutStep * 0.25;
    const low = Math.min(open, close) - breakoutStep * 0.25;
    candles.push({
      time: new Date(endMs - (count - 1 - i) * tfMs).toISOString(),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(close),
    });
    price = close;
  }

  return candles;
}

/** Valida OHLC, timestamps e ordenação antes de calcular indicadores/sinais. */
export function validateCandles(candles) {
  if (!Array.isArray(candles)) return { ok: false, error: 'A fonte não retornou uma lista de velas.' };
  if (candles.length < MIN_CANDLES) return { ok: false, error: `Dados insuficientes: mínimo de ${MIN_CANDLES} velas.` };
  let previousTime = -Infinity;
  for (let i = 0; i < candles.length; i += 1) {
    const candle = candles[i];
    if (!candle || !['open', 'high', 'low', 'close'].every((key) => Number.isFinite(Number(candle[key])))) {
      return { ok: false, error: `OHLC inválido na vela ${i + 1}.` };
    }
    const open = Number(candle.open), high = Number(candle.high), low = Number(candle.low), close = Number(candle.close);
    if (low <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || high < low) {
      return { ok: false, error: `Relação OHLC inconsistente na vela ${i + 1}.` };
    }
    const timestamp = Date.parse(candle.time);
    if (!Number.isFinite(timestamp)) return { ok: false, error: `Timestamp ausente ou inválido na vela ${i + 1}.` };
    if (timestamp <= previousTime) return { ok: false, error: 'Velas fora de ordem ou com timestamps duplicados.' };
    previousTime = timestamp;
  }
  return { ok: true, error: null };
}

/**
 * Calcula Bandas de Bollinger (20, 2.0) e MA14 sobre uma série de velas OHLC.
 */
export function calculateIndicators(candles) {
  const n = candles.length;
  const middle = new Array(n).fill(null);
  const upper = new Array(n).fill(null);
  const lower = new Array(n).fill(null);
  const bandwidth = new Array(n).fill(null);
  const ma14 = new Array(n).fill(null);

  for (let i = 0; i < n; i += 1) {
    if (i >= MA_PERIOD - 1) {
      let sum14 = 0;
      for (let j = i - MA_PERIOD + 1; j <= i; j += 1) {
        sum14 += candles[j].close;
      }
      ma14[i] = sum14 / MA_PERIOD;
    }

    if (i >= BB_PERIOD - 1) {
      let sum20 = 0;
      for (let j = i - BB_PERIOD + 1; j <= i; j += 1) {
        sum20 += candles[j].close;
      }
      const mean = sum20 / BB_PERIOD;
      let sqSum = 0;
      for (let j = i - BB_PERIOD + 1; j <= i; j += 1) {
        const diff = candles[j].close - mean;
        sqSum += diff * diff;
      }
      const stdDev = Math.sqrt(sqSum / BB_PERIOD);
      const u = mean + BB_STD_DEV * stdDev;
      const l = mean - BB_STD_DEV * stdDev;
      middle[i] = mean;
      upper[i] = u;
      lower[i] = l;
      bandwidth[i] = mean !== 0 ? (u - l) / Math.abs(mean) : 0;
    }
  }

  return { middle, upper, lower, bandwidth, ma14 };
}

/**
 * Condição 1: largura da banda no índice k é menor ou igual à largura das 5 velas anteriores.
 */
export function isSqueezeAt(bandwidth, k) {
  if (k < BB_PERIOD) return false;
  const current = bandwidth[k];
  if (current === null || current === undefined) return false;

  const start = Math.max(BB_PERIOD - 1, k - SQUEEZE_LOOKBACK);
  if (k - start < 1) return false;

  for (let j = start; j < k; j += 1) {
    if (bandwidth[j] === null || current > bandwidth[j]) {
      return false;
    }
  }
  return true;
}

/** Backtest conservador em ticks do instrumento; não assume que todo ativo usa pip forex. */
export function evaluateSignalBacktest(candles, signalIndex, direction, entryPrice, tickSize) {
  if (!Number.isFinite(tickSize) || tickSize <= 0) return 'not_configured';
  const tpDist = TP_TICKS * tickSize;
  const slDist = SL_TICKS * tickSize;
  const maxIdx = Math.min(candles.length - 1, signalIndex + 5);

  for (let j = signalIndex + 1; j <= maxIdx; j += 1) {
    const c = candles[j];
    if (direction === 'buy') {
      const hitSL = c.low <= entryPrice - slDist;
      const hitTP = c.high >= entryPrice + tpDist;
      if (hitSL && hitTP) return 'loss'; // critério conservador
      if (hitSL) return 'loss';
      if (hitTP) return 'win';
    } else {
      const hitSL = c.high >= entryPrice + slDist;
      const hitTP = c.low <= entryPrice - tpDist;
      if (hitSL && hitTP) return 'loss';
      if (hitSL) return 'loss';
      if (hitTP) return 'win';
    }
  }
  return 'pending';
}

/**
 * Motor completo de sinais BB (20, 2.0) + MA14.
 */
export function analyzeBollingerStrategy(candles, options = {}) {
  const {
    pair = 'EURUSD',
    timeframe = '5m',
    ignoreNewsFilter = false,
    referenceNow = null,
    filterLast3Hours = true,
  } = options;

  const tf = STRATEGY_TIMEFRAMES.find((item) => item.value === timeframe);
  const timeframeMs = (tf?.minutes || 5) * 60 * 1000;
  const nowMs = referenceNow ? new Date(referenceNow).getTime() : Date.now();
  // Candles are timestamped at their opening time: discard the still-forming candle to avoid repainting.
  const completedCandles = Array.isArray(candles)
    ? candles.filter((candle) => Number.isFinite(Date.parse(candle?.time)) && Date.parse(candle.time) + timeframeMs <= nowMs)
    : candles;
  let validation = validateCandles(completedCandles);
  if (validation.ok && Number.isFinite(nowMs) && completedCandles.length) {
    const lastClosedAt = Date.parse(completedCandles[completedCandles.length - 1].time) + timeframeMs;
    if (nowMs - lastClosedAt > timeframeMs * 3) validation = { ok: false, error: 'Dados desatualizados: a última vela fechada excede 3 períodos.' };
  }
  const safeCandles = validation.ok ? completedCandles : [];
  const indicators = calculateIndicators(safeCandles);
  const { upper, lower, middle, bandwidth, ma14 } = indicators;
  const asset = STRATEGY_ASSETS.find((item) => item.symbol === pair);
  const tickSize = asset?.tickSize;
  candles = safeCandles;

  if (!validation.ok || !candles || candles.length < MIN_CANDLES) {
    return {
      candles: candles || [],
      indicators,
      signals: [],
      allSignals: [],
      latestSignal: null,
      stats: { total: 0, wins: 0, losses: 0, pending: 0, winRate: 0 },
      checklist: {
        hasMinCandles: false,
        dataValid: validation.ok,
        dataError: validation.error || null,
        hasSqueezeRecent: false,
        isExpanding: false,
        hasThreeCandles: false,
        hasBreakout: false,
        maConfirming: false,
        newsAllowed: !isNewsFilterBlocked(referenceNow || new Date()),
      },
    };
  }

  const allSignals = [];

  for (let i = WARMUP_INDEX; i < candles.length; i += 1) {
    const c = candles[i];
    const c1 = candles[i - 1];
    const c2 = candles[i - 2];

    if (
      bandwidth[i] === null ||
      bandwidth[i - 1] === null ||
      ma14[i] === null ||
      ma14[i - 1] === null ||
      ma14[i - 2] === null ||
      upper[i] === null ||
      lower[i] === null
    ) {
      continue;
    }

    // 5) Filtro de notícia (12h-18h UTC ignorado)
    if (!ignoreNewsFilter && c.time && isNewsFilterBlocked(c.time)) {
      continue;
    }

    // 2) Pós-compressão: houve compressão em alguma das últimas 10 velas
    let hadSqueezeInLast10 = false;
    const squeezeStart = Math.max(BB_PERIOD, i - POST_SQUEEZE_WINDOW);
    for (let k = squeezeStart; k <= i; k += 1) {
      if (isSqueezeAt(bandwidth, k)) {
        hadSqueezeInLast10 = true;
        break;
      }
    }
    if (!hadSqueezeInLast10) continue;

    // 3) Expansão: largura atual supera a anterior em mais de 0,3%
    const isExpanding = bandwidth[i] > bandwidth[i - 1] * EXPANSION_MIN_RATIO;
    if (!isExpanding) continue;

    // 4) Padrão de 3 velas + rompimento + MA14 na mesma direção
    const threeBull = c.close > c.open && c1.close > c1.open && c2.close > c2.open;
    const threeBear = c.close < c.open && c1.close < c1.open && c2.close < c2.open;
    const maRising = ma14[i] > ma14[i - 1] && ma14[i - 1] > ma14[i - 2];
    const maFalling = ma14[i] < ma14[i - 1] && ma14[i - 1] < ma14[i - 2];

    let direction = null;
    if (threeBull && c.close > upper[i] && maRising) {
      direction = 'buy';
    } else if (threeBear && c.close < lower[i] && maFalling) {
      direction = 'sell';
    }

    if (!direction) continue;

    const result = evaluateSignalBacktest(candles, i, direction, c.close, tickSize);
    allSignals.push({
      id: `${pair}_${timeframe}_${i}_${c.time || i}`,
      pair,
      timeframe,
      index: i,
      direction,
      entryPrice: c.close,
      upperBand: upper[i],
      lowerBand: lower[i],
      middleBand: middle[i],
      ma14: ma14[i],
      bandwidth: bandwidth[i],
      time: c.time || new Date().toISOString(),
      tickSize: tickSize ?? null,
      takeProfitPrice: Number.isFinite(tickSize) ? c.close + (direction === 'buy' ? 1 : -1) * TP_TICKS * tickSize : null,
      stopLossPrice: Number.isFinite(tickSize) ? c.close - (direction === 'buy' ? 1 : -1) * SL_TICKS * tickSize : null,
      result,
    });
  }

  // Janela exibida: sinais das últimas 3 horas
  const refMs = referenceNow
    ? new Date(referenceNow).getTime()
    : candles[candles.length - 1]?.time
    ? new Date(candles[candles.length - 1].time).getTime()
    : Date.now();

  const signals = filterLast3Hours
    ? allSignals.filter((s) => {
        const t = new Date(s.time).getTime();
        return Number.isNaN(t) ? true : refMs - t <= SIGNAL_DISPLAY_WINDOW_MS && t <= refMs + 60000;
      })
    : allSignals;

  const wins = signals.filter((s) => s.result === 'win').length;
  const losses = signals.filter((s) => s.result === 'loss').length;
  const pending = signals.filter((s) => s.result === 'pending').length;
  const decided = wins + losses;
  const winRate = decided > 0 ? Math.round((wins / decided) * 100) : 0;

  const latestSignal = signals.length > 0 ? signals[signals.length - 1] : null;
  const lastIdx = candles.length - 1;
  let hasSqueezeRecent = false;
  for (let k = Math.max(BB_PERIOD, lastIdx - POST_SQUEEZE_WINDOW); k <= lastIdx; k += 1) {
    if (isSqueezeAt(bandwidth, k)) {
      hasSqueezeRecent = true;
      break;
    }
  }

  const lastC = candles[lastIdx];
  const lastC1 = candles[lastIdx - 1];
  const lastC2 = candles[lastIdx - 2];
  const hasThreeBull =
    lastC.close > lastC.open && lastC1.close > lastC1.open && lastC2.close > lastC2.open;
  const hasThreeBear =
    lastC.close < lastC.open && lastC1.close < lastC1.open && lastC2.close < lastC2.open;

  const checklist = latestSignal
    ? {
        hasMinCandles: true,
        dataValid: true,
        dataError: null,
        hasSqueezeRecent: true,
        isExpanding: true,
        hasThreeCandles: true,
        hasBreakout: true,
        maConfirming: true,
        newsAllowed: !isNewsFilterBlocked(referenceNow || new Date()),
      }
    : {
        hasMinCandles: candles.length >= MIN_CANDLES,
        dataValid: true,
        dataError: null,
        hasSqueezeRecent,
        isExpanding:
          bandwidth[lastIdx] !== null &&
          bandwidth[lastIdx - 1] !== null &&
          bandwidth[lastIdx] > bandwidth[lastIdx - 1] * EXPANSION_MIN_RATIO,
        hasThreeCandles: hasThreeBull || hasThreeBear,
        hasBreakout:
          (upper[lastIdx] !== null && lastC.close > upper[lastIdx]) ||
          (lower[lastIdx] !== null && lastC.close < lower[lastIdx]),
        maConfirming:
          ma14[lastIdx] !== null &&
          ma14[lastIdx - 1] !== null &&
          ma14[lastIdx - 2] !== null &&
          ((ma14[lastIdx] > ma14[lastIdx - 1] && ma14[lastIdx - 1] > ma14[lastIdx - 2]) ||
            (ma14[lastIdx] < ma14[lastIdx - 1] && ma14[lastIdx - 1] < ma14[lastIdx - 2])),
        newsAllowed: !isNewsFilterBlocked(referenceNow || new Date()),
      };

  return {
    candles,
    indicators,
    signals,
    allSignals,
    latestSignal,
    stats: {
      total: signals.length,
      wins,
      losses,
      pending,
      winRate,
    },
    checklist,
  };
}
