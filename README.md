# PerpScope — Solana Perps & Prediction Markets Terminal

Practice perpetuals before you risk real SOL. Paper-trade perps with live prices
and real liquidation math, track live prediction markets, and inspect Solana
on-chain — all risk-free.

Built for the **Solana Foundation Perps & Prediction Markets Hackathon**
(Dec 1–8, 2026). Main track, $50,000 prize pool.

## What it does

**1. Perps Paper Trader** — the core.
- Live prices for SOL, BTC, ETH, JUP, BONK, WIF (CoinGecko), with 24h charts.
- Virtual $10,000 paper account. Open leveraged long/short positions (1–20x).
- Real liquidation math (maintenance margin 0.5%): liquidation price is shown
  before you open, positions auto-liquidate when the mark crosses it, and the
  loss is exactly the margin — like the real thing, minus the pain.
- Live PnL ticking with the price feed, margin health, trade history.
- Risk check per market: 24h range → a rule-of-thumb max safe leverage.
- Live funding rates (reference venue) so traders see what longs/shorts pay.

**2. Prediction Markets** — live Polymarket questions by 24h volume.
- YES / NO prices, liquidity, volume, end dates.
- Paper bets with a separate $1,000 bankroll: buy YES/NO shares, watch their
  value move as market odds move.

**3. Solana On-Chain** — read-only wallet + inspector.
- Connect Phantom (read-only, nothing is ever signed) to see your real SOL
  balance and recent transactions from mainnet RPC.
- Paste any address to inspect it. Live slot counter.
- "Why perps belong on Solana": 400ms finality, sub-cent fees, self-custody.

## Why this is a real product

New perp traders get liquidated because they don't feel leverage until it
hurts. PerpScope is the flight simulator for perps: the same prices, the same
liquidation math, zero risk. The wedge is education + risk visibility — the
two things every perp venue's onboarding lacks.

## Data sources (all free, no keys)

- Prices & charts: CoinGecko public API
- Prediction markets: Polymarket Gamma API
- Funding rates: CoinGecko derivatives tickers (reference venue, labeled)
- Chain data: Solana mainnet public RPC

## Run it

```bash
npm install
npm run dev     # local dev server
npm run build   # production build into dist/
```

## Tech

Vite + TypeScript, no framework. Paper-trading engine in `src/paper.ts`
(unit-tested liquidation math), live data layer in `src/data.ts`, Solana
reads in `src/solana.ts` (@solana/web3.js).

## Notes

- Paper trading only. Not financial advice.
- Built entirely during the hackathon window (Dec 6–8, 2026).
