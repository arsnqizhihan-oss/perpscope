// Live data sources — all verified reachable, all free, no API keys.
// Prices + charts: CoinGecko public API. Prediction markets: Polymarket Gamma API.
// Funding rates: CoinGecko derivatives tickers (reference venues, clearly labeled).

export interface AssetInfo {
  id: string; // coingecko id
  symbol: string;
  name: string;
  decimals: number;
}

export const ASSETS: AssetInfo[] = [
  { id: 'solana', symbol: 'SOL', name: 'Solana', decimals: 2 },
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', decimals: 0 },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', decimals: 2 },
  { id: 'jupiter', symbol: 'JUP', name: 'Jupiter', decimals: 3 },
  { id: 'bonk', symbol: 'BONK', name: 'Bonk', decimals: 6 },
  { id: 'dogwifhat', symbol: 'WIF', name: 'dogwifhat', decimals: 3 },
];

export interface PriceQuote {
  price: number;
  change24h: number;
}

export async function fetchPrices(): Promise<Record<string, PriceQuote>> {
  const ids = ASSETS.map((a) => a.id).join(',');
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
  const json = await res.json();
  const out: Record<string, PriceQuote> = {};
  for (const a of ASSETS) {
    const q = json[a.id];
    if (q) out[a.symbol] = { price: q.usd, change24h: q.usd_24h_change ?? 0 };
  }
  return out;
}

/** 24h hourly closes for sparkline / chart. Returns [timestamp, price][] */
export async function fetchChart(id: string): Promise<[number, number][]> {
  const url = `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko chart ${res.status}`);
  const json = await res.json();
  return (json.prices as [number, number][]).filter((p) => typeof p[1] === 'number');
}

export interface FundingRate {
  symbol: string;
  rate: number; // per 8h, as a fraction e.g. 0.0001 = 0.01%
  venue: string;
}

/** Reference funding rates from a large perp venue (CoinGecko derivatives tickers). */
export async function fetchFundingRates(): Promise<FundingRate[]> {
  const url =
    'https://api.coingecko.com/api/v3/derivatives/exchanges/binance_futures?include_tickers=all';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko derivatives ${res.status}`);
  const json = await res.json();
  const tickers: any[] = json.tickers ?? [];
  const wanted = ['SOLUSDT', 'BTCUSDT', 'ETHUSDT'];
  const out: FundingRate[] = [];
  for (const t of tickers) {
    const sym = String(t.base ?? '') + String(t.target ?? '');
    if (!wanted.includes(sym)) continue;
    if (typeof t.funding_rate !== 'number') continue;
    out.push({ symbol: sym.replace('USDT', '-PERP'), rate: t.funding_rate, venue: 'Binance Futures' });
  }
  return out;
}

export interface PolyMarket {
  id: string;
  question: string;
  yesPrice: number;
  noPrice: number;
  volume24h: number;
  liquidity: number;
  endDate: string;
  image: string;
  slug: string;
}

export async function fetchPolyMarkets(limit = 12): Promise<PolyMarket[]> {
  const url = `https://gamma-api.polymarket.com/markets?limit=${limit}&active=true&closed=false&order=volume24hr&ascending=false`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Polymarket ${res.status}`);
  const json = await res.json();
  const out: PolyMarket[] = [];
  for (const m of json) {
    let prices: number[] = [0.5, 0.5];
    try {
      prices = JSON.parse(m.outcomePrices).map((x: string) => parseFloat(x));
    } catch {
      /* keep default */
    }
    out.push({
      id: String(m.id),
      question: m.question ?? '',
      yesPrice: prices[0] ?? 0.5,
      noPrice: prices[1] ?? 0.5,
      volume24h: parseFloat(m.volume24hr ?? '0') || 0,
      liquidity: parseFloat(m.liquidity ?? '0') || 0,
      endDate: m.endDate ?? '',
      image: m.image ?? '',
      slug: m.slug ?? '',
    });
  }
  return out;
}

export function fmtUsd(n: number, digits = 2): string {
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtCompact(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return fmtUsd(n);
}

export function fmtPct(n: number): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}
