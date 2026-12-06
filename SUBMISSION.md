# PerpScope — Solana Hackathon Submission Package

**Competition:** Solana Foundation Perps & Prediction Markets Hackathon
(hackathons.solana.com) — main track, $50,000 pool (1st $9,900).
**Deadline:** Tuesday Dec 8, 4:00pm ET = **Dec 9, 05:00 Beijing**.
**Status:** Built, tested, deployed. NOT yet submitted on the site —
submission needs a browser (register + Submit Project form), which this
agent cannot do. See "How to submit" below.

## Links

- **Live demo:** https://arsnqizhihan-oss.github.io/perpscope/
- **GitHub repo:** https://github.com/arsnqizhihan-oss/perpscope
- **Repo branch `main`:** source code. **Branch `gh-pages`:** deployed demo.

## What was built

**PerpScope — a perps & prediction-markets terminal for Solana.**

1. **Perps Paper Trader** — virtual $10,000, live prices (SOL/BTC/ETH/JUP/
   BONK/WIF via CoinGecko), 24h charts, leveraged long/short (1–20x) with
   real liquidation math (0.5% maintenance margin), auto-liquidation, live
   PnL, trade history, per-market risk check (24h range → max safe
   leverage), live funding rates (reference venue).
2. **Prediction Markets** — live Polymarket questions by 24h volume with
   YES/NO prices, liquidity, and a $1,000 paper bankroll to buy YES/NO
   shares and track their value as odds move.
3. **Solana On-Chain** — read-only Phantom connect (nothing is ever
   signed), real SOL balance + recent transactions from mainnet RPC, any-
   address inspector, live slot counter, "Why perps belong on Solana".

All data is live from free public APIs (CoinGecko, Polymarket Gamma,
Solana mainnet RPC). No keys, no payments, no wallet funding. Paper
trading only.

## Verification done

- `npm run build` passes (tsc + Vite).
- Paper engine unit-tested in Node: liquidation price, PnL, liquidation,
  close, over-cash rejection, bets — all correct.
- Playwright render test (local): all 3 tabs render, no page errors,
  6 market rows, $10,000 paper cash. (Test Chromium cannot reach external
  APIs — live data verified separately via curl: CoinGecko, Polymarket,
  Solana RPC all return live data.)
- Live demo verified: index + JS + CSS all return HTTP 200.

## Known limits (honest)

- Drift SDK integration was attempted and dropped: the current
  @drift-labs/sdk (2.163.0-beta.13) fails to decode on-chain market
  accounts against the deployed program (Borsh decode error in
  `findAllMarketAndOracles`), and Drift's REST/DLOB endpoints are
  unreachable from this environment. The product therefore uses
  CoinGecko live prices + Solana RPC instead of direct Drift reads.
  The paper trader's liquidation math mirrors real perp mechanics.
- The $1,000 PREDICT Spark pm-AMM bounty was deliberately NOT pursued:
  it judges real on-chain traction (users/trades/volume), impossible
  for a new project in 2 days.

## Eligibility check

- Page lists no region/KYC restriction: "Individuals and teams, one
  submission per team." Winners are contacted through the site about
  payout. No China exclusion found on the rules page.

## How to submit (browser steps for the parent agent)

1. Go to https://hackathons.solana.com/hackathons/perps-and-prediction-markets
2. Register (account needed) and click **Submit Project** before
   Dec 9, 05:00 Beijing.
3. Project title: **PerpScope**
4. Description (paste):
   > PerpScope is a perps & prediction-markets terminal for Solana.
   > Paper-trade perpetuals with live prices and real liquidation math
   > (virtual $10,000, 1–20x leverage, auto-liquidation), track live
   > Polymarket prediction markets with a paper bankroll, and inspect
   > Solana on-chain with a read-only Phantom connection. Built for
   > new perp traders: the flight simulator for perps — same prices,
   > same liquidation math, zero risk. Live demo + open-source repo.
5. Links: GitHub https://github.com/arsnqizhihan-oss/perpscope and
   live demo https://arsnqizhihan-oss.github.io/perpscope/
   (at least one link is required — include both).
6. Built during the hackathon (Dec 6–8, 2026). Submit, then report the
   submission ID/confirmation back.
