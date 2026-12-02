// Monitoramento dos mercados — lista de instrumentos (SEM cotações inventadas).
// Preços reais exigem provedor (Twelve Data/Alpha Vantage/Finnhub/…) com chave
// OU feed oficial da bolsa. Sem fonte conectada, não há quotes; nada simulado.

export const MARKET_INSTRUMENTS = {
  ASIA: [
    { symbol: 'N225', name: 'Nikkei 225', region: 'ASIA', country: 'JP', provider_symbol: 'Nikkei225' },
    { symbol: 'CN50', name: 'China A50', region: 'ASIA', country: 'CN', provider_symbol: 'XIN9' },
    { symbol: 'HSI', name: 'Hang Seng', region: 'ASIA', country: 'HK', provider_symbol: 'HSI' },
  ],
  EUROPA: [
    { symbol: 'GDAXI', name: 'DAX 40', region: 'EUROPA', country: 'DE', provider_symbol: 'DAX' },
    { symbol: 'FCHI', name: 'CAC 40', region: 'EUROPA', country: 'FR', provider_symbol: 'CAC' },
    { symbol: 'FTSE', name: 'FTSE 100', region: 'EUROPA', country: 'GB', provider_symbol: 'FTSE' },
  ],
  US: [
    { symbol: 'NDX', name: 'Nasdaq 100', region: 'US', country: 'US', provider_symbol: 'NASDAQ:NDX' },
    { symbol: 'DJI', name: 'Dow Jones', region: 'US', country: 'US', provider_symbol: 'DJI' },
    { symbol: 'SPX', name: 'S&P 500', region: 'US', country: 'US', provider_symbol: 'SPX' },
  ],
  MOEDAS: [
    { symbol: 'DXY', name: 'DXY (Dollar Index)', region: 'MOEDAS', currency_pair: 'USD', provider_symbol: 'DXY' },
    { symbol: 'EURUSD', name: 'EUR/USD', region: 'MOEDAS', currency_pair: 'EURUSD' },
    { symbol: 'USDJPY', name: 'USD/JPY', region: 'MOEDAS', currency_pair: 'USDJPY' },
    { symbol: 'GBPUSD', name: 'GBP/USD', region: 'MOEDAS', currency_pair: 'GBPUSD' },
    { symbol: 'USDCAD', name: 'USD/CAD', region: 'MOEDAS', currency_pair: 'USDCAD' },
    { symbol: 'AUDUSD', name: 'AUD/USD', region: 'MOEDAS', currency_pair: 'AUDUSD' },
    { symbol: 'USDCHF', name: 'USD/CHF', region: 'MOEDAS', currency_pair: 'USDCHF' },
  ],
  JUROS: [
    { symbol: 'US10Y', name: 'US 10Y Treasury', region: 'JUROS', country: 'US', provider_symbol: 'US10Y' },
    { symbol: 'US02Y', name: 'US 2Y Treasury', region: 'JUROS', country: 'US', provider_symbol: 'US02Y' },
  ],
  COMMODITIES: [
    { symbol: 'XAUUSD', name: 'Ouro', region: 'COMMODITIES', provider_symbol: 'XAU/USD' },
    { symbol: 'XAGUSD', name: 'Prata', region: 'COMMODITIES', provider_symbol: 'XAG/USD' },
    { symbol: 'WTI', name: 'Petróleo WTI', region: 'COMMODITIES', provider_symbol: 'WTI' },
    { symbol: 'BRENT', name: 'Petróleo Brent', region: 'COMMODITIES', provider_symbol: 'BRENT' },
    { symbol: 'NATGAS', name: 'Gás natural', region: 'COMMODITIES', provider_symbol: 'NATGAS' },
  ],
  VOLATILIDADE: [
    { symbol: 'VIX', name: 'VIX', region: 'VOLATILIDADE', country: 'US', provider_symbol: 'VIX' },
  ],
};

export const ALL_INSTRUMENTS = Object.values(MARKET_INSTRUMENTS).flat();
