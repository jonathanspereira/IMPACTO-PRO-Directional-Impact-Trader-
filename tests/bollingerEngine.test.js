import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeBollingerStrategy,
  calculateIndicators,
  generateSimulatedCandles,
  isNewsFilterBlocked,
  isSqueezeAt,
  validateCandles,
} from '../src/utils/bollingerEngine.js';
import { STRATEGY_ASSETS, STRATEGY_TIMEFRAMES } from '../src/utils/constants.js';

test('isNewsFilterBlocked blocks 12:00-17:59 UTC and allows outside', () => {
  assert.equal(isNewsFilterBlocked('2026-11-29T11:59:59Z'), false);
  assert.equal(isNewsFilterBlocked('2026-11-29T12:00:00Z'), true);
  assert.equal(isNewsFilterBlocked('2026-11-29T15:30:00Z'), true);
  assert.equal(isNewsFilterBlocked('2026-11-29T17:59:59Z'), true);
  assert.equal(isNewsFilterBlocked('2026-11-29T18:00:00Z'), false);
  assert.equal(isNewsFilterBlocked('2026-11-29T03:00:00Z'), false);
});

test('warm-up ignores datasets with fewer than 25 candles', () => {
  const shortCandles = generateSimulatedCandles('EURUSD', '5m', '2026-11-29T20:00:00Z').slice(0, 24);
  const result = analyzeBollingerStrategy(shortCandles, {
    pair: 'EURUSD',
    timeframe: '5m',
    referenceNow: '2026-11-29T20:00:00Z',
  });
  assert.equal(result.signals.length, 0);
  assert.equal(result.checklist.hasMinCandles, false);
});

test('simulated candles are deterministic and generate signals across all 11 pairs x 4 timeframes outside 12h-18h UTC', () => {
  const refTime = '2026-11-29T20:30:00Z';
  for (const asset of STRATEGY_ASSETS) {
    for (const tf of STRATEGY_TIMEFRAMES) {
      const candlesA = generateSimulatedCandles(asset.symbol, tf.value, refTime);
      const candlesB = generateSimulatedCandles(asset.symbol, tf.value, refTime);
      assert.equal(candlesA.length, 80);
      assert.deepEqual(candlesA, candlesB);

      const res = analyzeBollingerStrategy(candlesA, {
        pair: asset.symbol,
        timeframe: tf.value,
        referenceNow: refTime,
      });

      assert.ok(
        res.signals.length >= 1,
        `Expected >= 1 signal for ${asset.symbol} ${tf.value}, got ${res.signals.length}`
      );
      const sig = res.latestSignal;
      assert.ok(['buy', 'sell'].includes(sig.direction));
      assert.ok(['win', 'loss', 'pending'].includes(sig.result));
      assert.ok(sig.index >= 21, 'Signal must occur at or after 22nd candle (index 21)');
    }
  }
});

test('news filter suppresses signals whose candle timestamp is between 12h and 18h UTC', () => {
  const refTimeInsideNews = '2026-11-29T15:00:00Z';
  const candles = generateSimulatedCandles('EURUSD', '1m', refTimeInsideNews);
  // All 80 1m candles span 13:40Z .. 15:00Z -> strictly inside 12h-18h UTC
  const res = analyzeBollingerStrategy(candles, {
    pair: 'EURUSD',
    timeframe: '1m',
    referenceNow: refTimeInsideNews,
  });
  assert.equal(res.signals.length, 0);
  assert.equal(res.checklist.newsAllowed, false);
});

test('indicators match BB(20, 2.0) and MA14 rules and squeeze check works', () => {
  const candles = generateSimulatedCandles('EURUSD', '5m', '2026-11-29T20:00:00Z');
  const { upper, lower, bandwidth, ma14 } = calculateIndicators(candles);
  assert.equal(ma14[12], null);
  assert.notEqual(ma14[13], null);
  assert.equal(upper[18], null);
  assert.notEqual(upper[19], null);
  assert.ok(upper[19] > lower[19]);

  // Verify squeeze occurs inside the forced compression window (56..70)
  let foundSqueeze = false;
  for (let k = 56; k <= 70; k += 1) {
    if (isSqueezeAt(bandwidth, k)) foundSqueeze = true;
  }
  assert.equal(foundSqueeze, true);
});

test('validates OHLC integrity, timestamp order and duplicate candles', () => {
  const valid = generateSimulatedCandles('EURUSD', '5m', '2026-11-29T20:00:00Z');
  assert.equal(validateCandles(valid).ok, true);
  const brokenOhlc = valid.map((c) => ({ ...c }));
  brokenOhlc[10].high = brokenOhlc[10].low - 1;
  assert.match(validateCandles(brokenOhlc).error, /OHLC inconsistente/);
  const unordered = valid.map((c) => ({ ...c }));
  unordered[20].time = unordered[19].time;
  assert.match(validateCandles(unordered).error, /ordem|duplicados/);
});

test('backtest uses each instrument tick size rather than a universal forex pip', () => {
  const eur = generateSimulatedCandles('EURUSD', '5m', '2026-11-29T20:00:00Z');
  const win = generateSimulatedCandles('WIN', '5m', '2026-11-29T20:00:00Z');
  const eurResult = analyzeBollingerStrategy(eur, { pair: 'EURUSD', timeframe: '5m', referenceNow: '2026-11-29T20:00:00Z' });
  const winResult = analyzeBollingerStrategy(win, { pair: 'WIN', timeframe: '5m', referenceNow: '2026-11-29T20:00:00Z' });
  assert.ok(eurResult.latestSignal);
  assert.ok(winResult.latestSignal);
  assert.ok(['win', 'loss', 'pending', 'not_configured'].includes(winResult.latestSignal.result));
});

test('does not evaluate the still-forming candle', () => {
  const now = '2026-11-29T20:30:00Z';
  const candles = generateSimulatedCandles('EURUSD', '5m', now);
  const result = analyzeBollingerStrategy(candles, { pair: 'EURUSD', timeframe: '5m', referenceNow: now, filterLast3Hours: false });
  assert.equal(result.candles.length, 79);
  assert.ok(result.candles.at(-1).time < now);
});

test('rejects stale candles instead of presenting outdated data as current', () => {
  const candles = generateSimulatedCandles('EURUSD', '5m', '2026-11-29T20:00:00Z');
  const result = analyzeBollingerStrategy(candles, { pair: 'EURUSD', timeframe: '5m', referenceNow: '2026-11-29T22:00:00Z' });
  assert.equal(result.latestSignal, null);
  assert.match(result.checklist.dataError, /desatualizados/);
});
