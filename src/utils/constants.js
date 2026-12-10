export const STRATEGY_ASSETS = [
  { symbol: 'EURUSD', label: 'EUR/USD', tvSymbol: 'FX:EURUSD', basePrice: 1.085, decimals: 4, tickSize: 0.0001 },
  { symbol: 'GBPUSD', label: 'GBP/USD', tvSymbol: 'FX:GBPUSD', basePrice: 1.265, decimals: 4, tickSize: 0.0001 },
  { symbol: 'USDJPY', label: 'USD/JPY', tvSymbol: 'FX:USDJPY', basePrice: 149.5, decimals: 2, tickSize: 0.01 },
  { symbol: 'XAUUSD', label: 'XAU/USD', tvSymbol: 'OANDA:XAUUSD', basePrice: 2320.0, decimals: 2, tickSize: 0.01 },
  { symbol: 'AUDUSD', label: 'AUD/USD', tvSymbol: 'FX:AUDUSD', basePrice: 0.655, decimals: 4, tickSize: 0.0001 },
  { symbol: 'USDCHF', label: 'USD/CHF', tvSymbol: 'FX:USDCHF', basePrice: 0.895, decimals: 4, tickSize: 0.0001 },
  { symbol: 'USDBRL', label: 'USD/BRL', tvSymbol: 'FX_IDC:USDBRL', basePrice: 5.45, decimals: 4, tickSize: 0.0001 },
  { symbol: 'WIN', label: 'WIN (Mini Índice)', tvSymbol: 'BMFBOVESPA:WIN1!', basePrice: 128500, decimals: 0, tickSize: 5 },
  { symbol: 'WDO', label: 'WDO (Mini Dólar)', tvSymbol: 'BMFBOVESPA:WDO1!', basePrice: 5450, decimals: 2, tickSize: 0.5 },
  { symbol: 'PETR4', label: 'PETR4', tvSymbol: 'BMFBOVESPA:PETR4', basePrice: 38.5, decimals: 2, tickSize: 0.01 },
  { symbol: 'VALE3', label: 'VALE3', tvSymbol: 'BMFBOVESPA:VALE3', basePrice: 62.3, decimals: 2, tickSize: 0.01 },
];

export const STRATEGY_TIMEFRAMES = [
  { value: '1m', label: '1m', minutes: 1, tvInterval: '1' },
  { value: '5m', label: '5m', minutes: 5, tvInterval: '5' },
  { value: '15m', label: '15m', minutes: 15, tvInterval: '15' },
  { value: '30m', label: '30m', minutes: 30, tvInterval: '30' },
];

export const JOURNAL_SUGGESTED_ASSETS = [
  'EUR/USD',
  'GBP/USD',
  'USD/JPY',
  'XAU/USD',
  'AUD/USD',
  'USD/CHF',
  'USD/BRL',
  'EUR/BRL',
  'GBP/BRL',
  'WIN (Mini Índice)',
  'WDO (Mini Dólar)',
  'IBOV',
  'PETR4',
  'VALE3',
  'ITUB4',
  'BBDC4',
  'B3SA3',
  'MGLU3',
  'WEGE3',
  'ABEV3',
];

export const RISK_PAIR_TABLE = [
  { pair: 'EUR/USD', pipSize: 0.0001, pipValuePerLot: 10, currency: 'USD' },
  { pair: 'GBP/USD', pipSize: 0.0001, pipValuePerLot: 10, currency: 'USD' },
  { pair: 'AUD/USD', pipSize: 0.0001, pipValuePerLot: 10, currency: 'USD' },
  { pair: 'USD/CHF', pipSize: 0.0001, pipValuePerLot: 11.17, currency: 'USD' },
  { pair: 'USD/JPY', pipSize: 0.01, pipValuePerLot: 6.69, currency: 'USD' },
  { pair: 'XAU/USD', pipSize: 0.01, pipValuePerLot: 1, currency: 'USD' },
  { pair: 'USD/BRL', pipSize: 0.0001, pipValuePerLot: 1.83, currency: 'USD' },
  { pair: 'WIN (Mini Índice)', pipSize: 5, pipValuePerLot: 1, currency: 'BRL' },
  { pair: 'WDO (Mini Dólar)', pipSize: 0.5, pipValuePerLot: 5, currency: 'BRL' },
];

export const MARKET_OPENS = [
  { id: 'nikkei', name: 'Nikkei 225', region: 'Tóquio / Ásia', utcHour: 0, utcMinute: 0, symbol: 'N225 / USDJPY' },
  { id: 'dax', name: 'DAX 40', region: 'Frankfurt / Europa', utcHour: 8, utcMinute: 0, symbol: 'DAX / EURUSD' },
  { id: 'dow', name: 'Dow Jones', region: 'Nova York / EUA', utcHour: 13, utcMinute: 30, symbol: 'US30 / S&P500' },
];

export const NEWS_REGIONS = [
  { id: 'us', label: 'EUA / S&P500', queryHint: 'US stock market S&P500 Federal Reserve dollar today' },
  { id: 'eu', label: 'Europa / DAX', queryHint: 'Europe DAX ECB eurozone inflation market news today' },
  { id: 'jp', label: 'Japão / Nikkei', queryHint: 'Japan Nikkei 225 Bank of Japan yen news today' },
  { id: 'cn', label: 'China / CSI', queryHint: 'China CSI 300 PBOC economy market news today' },
  { id: 'br', label: 'Brasil / IBOV', queryHint: 'Brasil Ibovespa Copom Selic dólar B3 notícias hoje' },
  { id: 'fx', label: 'Forex / Macro', queryHint: 'Forex macro economy DXY EURUSD gold central banks today' },
];

export function formatAssetPrice(value, pair) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  const found = STRATEGY_ASSETS.find((a) => a.symbol === pair);
  const decimals = found ? found.decimals : value >= 100 ? 2 : 4;
  return value.toFixed(decimals);
}
