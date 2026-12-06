// Paper-trading engine for perpetuals.
// Virtual $10,000. Real live prices, real liquidation math — no real money.
// Liquidation price uses maintenance margin 0.5%:
//   long:  liq = entry * (1 - 1/leverage + 0.005)
//   short: liq = entry * (1 + 1/leverage - 0.005)

export type Side = 'long' | 'short';

export interface Position {
  id: string;
  symbol: string;
  side: Side;
  entryPrice: number;
  notional: number; // position size in USD
  margin: number; // collateral locked
  leverage: number;
  openedAt: number;
}

export interface ClosedTrade {
  id: string;
  symbol: string;
  side: Side;
  entryPrice: number;
  exitPrice: number;
  notional: number;
  margin: number;
  leverage: number;
  pnl: number;
  reason: 'closed' | 'liquidated';
  openedAt: number;
  closedAt: number;
}

export interface PaperState {
  cash: number;
  positions: Position[];
  history: ClosedTrade[];
}

const KEY = 'perpscope-paper-v1';
const START_CASH = 10000;
const MAINTENANCE_MARGIN = 0.005;

export function loadState(): PaperState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as PaperState;
      if (typeof s.cash === 'number' && Array.isArray(s.positions)) return s;
    }
  } catch {
    /* fall through */
  }
  return { cash: START_CASH, positions: [], history: [] };
}

export function saveState(s: PaperState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable — session only */
  }
}

export function resetState(): PaperState {
  const s: PaperState = { cash: START_CASH, positions: [], history: [] };
  saveState(s);
  return s;
}

export function liqPrice(p: Position): number {
  if (p.side === 'long') return p.entryPrice * (1 - 1 / p.leverage + MAINTENANCE_MARGIN);
  return p.entryPrice * (1 + 1 / p.leverage - MAINTENANCE_MARGIN);
}

export function unrealizedPnl(p: Position, currentPrice: number): number {
  const move = (currentPrice - p.entryPrice) / p.entryPrice;
  return move * (p.side === 'long' ? 1 : -1) * p.notional;
}

export function openPosition(
  s: PaperState,
  symbol: string,
  side: Side,
  price: number,
  margin: number,
  leverage: number,
): { ok: true; position: Position } | { ok: false; error: string } {
  if (!(margin > 0)) return { ok: false, error: 'Margin must be greater than 0.' };
  if (margin > s.cash) return { ok: false, error: 'Not enough paper cash.' };
  if (leverage < 1 || leverage > 20) return { ok: false, error: 'Leverage must be 1–20x.' };
  const position: Position = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    symbol,
    side,
    entryPrice: price,
    notional: margin * leverage,
    margin,
    leverage,
    openedAt: Date.now(),
  };
  s.cash -= margin;
  s.positions.push(position);
  saveState(s);
  return { ok: true, position };
}

export function closePosition(
  s: PaperState,
  id: string,
  currentPrice: number,
  reason: 'closed' | 'liquidated' = 'closed',
): ClosedTrade | null {
  const idx = s.positions.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  const p = s.positions[idx];
  const pnl = unrealizedPnl(p, currentPrice);
  const trade: ClosedTrade = {
    id: p.id,
    symbol: p.symbol,
    side: p.side,
    entryPrice: p.entryPrice,
    exitPrice: currentPrice,
    notional: p.notional,
    margin: p.margin,
    leverage: p.leverage,
    pnl,
    reason,
    openedAt: p.openedAt,
    closedAt: Date.now(),
  };
  s.positions.splice(idx, 1);
  s.cash += p.margin + pnl;
  s.history.unshift(trade);
  s.history = s.history.slice(0, 50);
  saveState(s);
  return trade;
}

/** Check all open positions against live prices; liquidate any that crossed. */
export function checkLiquidations(
  s: PaperState,
  prices: Record<string, number>,
): ClosedTrade[] {
  const liquidated: ClosedTrade[] = [];
  for (const p of [...s.positions]) {
    const price = prices[p.symbol];
    if (!price) continue;
    const liq = liqPrice(p);
    if ((p.side === 'long' && price <= liq) || (p.side === 'short' && price >= liq)) {
      const t = closePosition(s, p.id, price, 'liquidated');
      if (t) liquidated.push(t);
    }
  }
  return liquidated;
}

export function equity(s: PaperState, prices: Record<string, number>): number {
  let e = s.cash;
  for (const p of s.positions) {
    const price = prices[p.symbol];
    if (price) e += p.margin + unrealizedPnl(p, price);
  }
  return e;
}

// ---- Prediction-market paper bets ----

export interface Bet {
  id: string;
  marketId: string;
  question: string;
  outcome: 'YES' | 'NO';
  buyPrice: number;
  stake: number;
  shares: number;
  placedAt: number;
}

export interface BetState {
  cash: number;
  bets: Bet[];
}

const BET_KEY = 'perpscope-bets-v1';

export function loadBets(): BetState {
  try {
    const raw = localStorage.getItem(BET_KEY);
    if (raw) {
      const s = JSON.parse(raw) as BetState;
      if (typeof s.cash === 'number' && Array.isArray(s.bets)) return s;
    }
  } catch {
    /* fall through */
  }
  return { cash: 1000, bets: [] };
}

export function saveBets(s: BetState): void {
  try {
    localStorage.setItem(BET_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function placeBet(
  s: BetState,
  market: { id: string; question: string },
  outcome: 'YES' | 'NO',
  price: number,
  stake: number,
): { ok: true } | { ok: false; error: string } {
  if (!(stake > 0)) return { ok: false, error: 'Stake must be greater than 0.' };
  if (stake > s.cash) return { ok: false, error: 'Not enough paper cash.' };
  if (price <= 0.01 || price >= 0.99) return { ok: false, error: 'Price too close to 0 or 1.' };
  s.cash -= stake;
  s.bets.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    marketId: market.id,
    question: market.question,
    outcome,
    buyPrice: price,
    stake,
    shares: stake / price,
    placedAt: Date.now(),
  });
  saveBets(s);
  return { ok: true };
}
