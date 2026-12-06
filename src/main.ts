import {
  ASSETS,
  fetchPrices,
  fetchChart,
  fetchFundingRates,
  fetchPolyMarkets,
  fmtUsd,
  fmtCompact,
  fmtPct,
  type PolyMarket,
  type PriceQuote,
} from './data';
import {
  loadState,
  saveState,
  resetState,
  liqPrice,
  unrealizedPnl,
  openPosition,
  closePosition,
  checkLiquidations,
  equity,
  loadBets,
  saveBets,
  placeBet,
  type PaperState,
  type Position,
  type Side,
  type BetState,
} from './paper';
import {
  getSlot,
  getBalanceSol,
  getRecentTxs,
  getPhantom,
  shortAddr,
} from './solana';

// ---------- helpers ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// ---------- state ----------
let paper: PaperState = loadState();
let bets: BetState = loadBets();
let prices: Record<string, PriceQuote> = {};
let selected = 'SOL';
let side: Side = 'long';
let chartData: [number, number][] = [];
let polyMarkets: PolyMarket[] = [];
let connectedAddr: string | null = null;

// ---------- tabs ----------
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tabpane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(btn.getAttribute('data-tab') === 'trade' ? 'tab-trade' : btn.getAttribute('data-tab') === 'predict' ? 'tab-predict' : 'tab-chain').classList.add('active');
    if (btn.getAttribute('data-tab') === 'predict' && polyMarkets.length === 0) loadPoly();
    if (btn.getAttribute('data-tab') === 'chain') refreshSlot();
  });
});

// ---------- market list ----------
function renderMarketList() {
  const list = $('market-list');
  list.innerHTML = '';
  for (const a of ASSETS) {
    const q = prices[a.symbol];
    const row = el('div', 'market-row' + (a.symbol === selected ? ' selected' : ''));
    row.addEventListener('click', () => {
      selected = a.symbol;
      renderMarketList();
      updateChartPanel();
      loadChart();
      updateTicket();
    });
    const left = el('div');
    left.appendChild(el('div', 'sym', a.symbol));
    left.appendChild(el('div', 'nm', a.name));
    row.appendChild(left);
    const mid = el('div');
    row.appendChild(mid);
    const right = el('div');
    if (q) {
      right.appendChild(el('div', 'px', fmtUsd(q.price, a.decimals)));
      const chg = el('div', 'chg ' + (q.change24h >= 0 ? 'up' : 'down'), fmtPct(q.change24h));
      right.appendChild(chg);
    } else {
      right.appendChild(el('div', 'px', '—'));
    }
    row.appendChild(right);
    list.appendChild(row);
  }
}

function drawChart() {
  const canvas = $('chart') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (chartData.length < 2) {
    ctx.fillStyle = '#8b98a9';
    ctx.font = '14px sans-serif';
    ctx.fillText('Loading chart…', 16, H / 2);
    return;
  }
  const vals = chartData.map((p) => p[1]);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => (i / (chartData.length - 1)) * (W - 16) + 8;
  const y = (v: number) => H - 24 - ((v - min) / span) * (H - 48);
  const up = vals[vals.length - 1] >= vals[0];
  const color = up ? '#22c55e' : '#ef4444';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  chartData.forEach((p, i) => (i === 0 ? ctx.moveTo(x(i), y(p[1])) : ctx.lineTo(x(i), y(p[1]))));
  ctx.stroke();
  // fill
  ctx.lineTo(x(chartData.length - 1), H - 16);
  ctx.lineTo(x(0), H - 16);
  ctx.closePath();
  ctx.fillStyle = up ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)';
  ctx.fill();
  // last dot
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x(chartData.length - 1), y(vals[vals.length - 1]), 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b98a9';
  ctx.font = '11px sans-serif';
  ctx.fillText(`High ${fmtUsd(max, 2)}`, 8, 14);
  ctx.fillText(`Low ${fmtUsd(min, 2)}`, 8, H - 4);
}

async function loadChart() {
  const asset = ASSETS.find((a) => a.symbol === selected)!;
  try {
    chartData = await fetchChart(asset.id);
  } catch {
    chartData = [];
  }
  drawChart();
}

function updateChartPanel() {
  const asset = ASSETS.find((a) => a.symbol === selected)!;
  const q = prices[selected];
  $('chart-title').textContent = `${selected}-PERP`;
  $('chart-price').textContent = q ? fmtUsd(q.price, asset.decimals) : '—';
  const chg = $('chart-chg');
  if (q) {
    chg.textContent = fmtPct(q.change24h);
    chg.className = q.change24h >= 0 ? 'up' : 'down';
  }
  $('risk-symbol').textContent = selected;
  if (chartData.length > 1) {
    const vals = chartData.map((p) => p[1]);
    const hi = Math.max(...vals);
    const lo = Math.min(...vals);
    const range = ((hi - lo) / lo) * 100;
    $('risk-range').textContent = `${fmtPct(range)} (${fmtUsd(lo, asset.decimals)} – ${fmtUsd(hi, asset.decimals)})`;
    $('risk-move').textContent = q ? fmtPct(q.change24h) : '—';
    const safeLev = Math.max(1, Math.floor(100 / Math.max(range, 1)));
    $('risk-lev').textContent = `~${safeLev}x`;
  }
}

// ---------- funding ----------
async function loadFunding() {
  try {
    const rates = await fetchFundingRates();
    const box = $('funding-list');
    box.innerHTML = '';
    if (rates.length === 0) {
      box.appendChild(el('span', 'muted', 'Funding data unavailable right now.'));
      return;
    }
    for (const r of rates) {
      const row = el('div', 'funding-row');
      row.appendChild(el('span', '', r.symbol));
      const v = el('span', r.rate >= 0 ? 'up' : 'down', `${(r.rate * 100).toFixed(4)}% / 8h`);
      row.appendChild(v);
      box.appendChild(row);
    }
    const note = el('div', 'muted', `Source: ${rates[0].venue} via CoinGecko`);
    note.style.fontSize = '11px';
    box.appendChild(note);
  } catch {
    $('funding-list').innerHTML = '<span class="muted">Funding data unavailable right now.</span>';
  }
}

// ---------- trade ticket ----------
function ticketCalc() {
  const margin = parseFloat(($('margin-input') as HTMLInputElement).value) || 0;
  const lev = parseInt(($('lev-input') as HTMLInputElement).value, 10) || 1;
  const asset = ASSETS.find((a) => a.symbol === selected)!;
  const q = prices[selected];
  $('lev-label').textContent = `${lev}x`;
  $('ticket-size').textContent = fmtUsd(margin * lev);
  $('ticket-entry').textContent = q ? fmtUsd(q.price, asset.decimals) : '—';
  if (q && margin > 0) {
    const fake: Position = {
      id: '',
      symbol: selected,
      side,
      entryPrice: q.price,
      notional: margin * lev,
      margin,
      leverage: lev,
      openedAt: 0,
    };
    $('ticket-liq').textContent = fmtUsd(liqPrice(fake), asset.decimals);
  } else {
    $('ticket-liq').textContent = '—';
  }
  const btn = $('open-btn');
  btn.textContent = `Open ${side.toUpperCase()}`;
  btn.className = `cta ${side}`;
}

function updateTicket() {
  ticketCalc();
  $('paper-cash').textContent = fmtUsd(paper.cash);
}

$('side-long').addEventListener('click', () => {
  side = 'long';
  $('side-long').classList.add('active');
  $('side-short').classList.remove('active');
  ticketCalc();
});
$('side-short').addEventListener('click', () => {
  side = 'short';
  $('side-short').classList.add('active');
  $('side-long').classList.remove('active');
  ticketCalc();
});
$('margin-input').addEventListener('input', ticketCalc);
$('lev-input').addEventListener('input', ticketCalc);

$('open-btn').addEventListener('click', () => {
  const msg = $('ticket-msg');
  const q = prices[selected];
  if (!q) {
    msg.textContent = 'Prices still loading — try again in a few seconds.';
    msg.className = 'msg err';
    return;
  }
  const margin = parseFloat(($('margin-input') as HTMLInputElement).value) || 0;
  const lev = parseInt(($('lev-input') as HTMLInputElement).value, 10) || 1;
  const res = openPosition(paper, selected, side, q.price, margin, lev);
  if (!res.ok) {
    msg.textContent = res.error;
    msg.className = 'msg err';
    return;
  }
  msg.textContent = `Opened ${side.toUpperCase()} ${selected} ${lev}x — size ${fmtUsd(margin * lev)} at ${fmtUsd(q.price)}.`;
  msg.className = 'msg ok';
  renderPositions();
  updateTicket();
  renderTop();
});

$('reset-btn').addEventListener('click', () => {
  paper = resetState();
  $('ticket-msg').textContent = 'Paper account reset to $10,000.';
  $('ticket-msg').className = 'msg ok';
  renderPositions();
  renderHistory();
  updateTicket();
  renderTop();
});

// ---------- positions ----------
function renderPositions() {
  const body = $('positions-body');
  body.innerHTML = '';
  $('pos-count').textContent = paper.positions.length ? `(${paper.positions.length})` : '';
  if (paper.positions.length === 0) {
    const tr = el('tr');
    const td = el('td', 'muted', 'No open positions — open your first paper trade above.') as HTMLTableCellElement;
    td.colSpan = 9;
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  for (const p of paper.positions) {
    const q = prices[p.symbol];
    const asset = ASSETS.find((a) => a.symbol === p.symbol)!;
    const mark = q ? q.price : p.entryPrice;
    const pnl = unrealizedPnl(p, mark);
    const tr = el('tr');
    tr.appendChild(el('td', '', `${p.symbol}-PERP`));
    const sideTd = el('td');
    sideTd.appendChild(el('span', `badge ${p.side}`, p.side.toUpperCase()));
    tr.appendChild(sideTd);
    tr.appendChild(el('td', '', fmtUsd(p.entryPrice, asset.decimals)));
    tr.appendChild(el('td', '', fmtUsd(mark, asset.decimals)));
    const liq = liqPrice(p);
    const liqTd = el('td', '', fmtUsd(liq, asset.decimals));
    const dist = Math.abs(mark - liq) / mark;
    if (dist < 0.05) liqTd.className = 'warn';
    tr.appendChild(liqTd);
    tr.appendChild(el('td', '', fmtUsd(p.margin)));
    tr.appendChild(el('td', '', `${p.leverage}x`));
    const pnlTd = el('td', pnl >= 0 ? 'up' : 'down', `${pnl >= 0 ? '+' : ''}${fmtUsd(pnl)}`);
    tr.appendChild(pnlTd);
    const actTd = el('td');
    const btn = el('button', 'close-btn', 'Close');
    btn.addEventListener('click', () => {
      const price = prices[p.symbol]?.price;
      if (!price) return;
      closePosition(paper, p.id, price, 'closed');
      renderPositions();
      renderHistory();
      updateTicket();
      renderTop();
    });
    actTd.appendChild(btn);
    tr.appendChild(actTd);
    body.appendChild(tr);
  }
}

function renderHistory() {
  const body = $('history-body');
  body.innerHTML = '';
  if (paper.history.length === 0) {
    const tr = el('tr');
    const td = el('td', 'muted', 'No closed trades yet.') as HTMLTableCellElement;
    td.colSpan = 7;
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  for (const t of paper.history) {
    const asset = ASSETS.find((a) => a.symbol === t.symbol)!;
    const tr = el('tr');
    tr.appendChild(el('td', '', `${t.symbol}-PERP`));
    const sideTd = el('td');
    sideTd.appendChild(el('span', `badge ${t.side}`, t.side.toUpperCase()));
    tr.appendChild(sideTd);
    tr.appendChild(el('td', '', `${fmtUsd(t.entryPrice, asset.decimals)} → ${fmtUsd(t.exitPrice, asset.decimals)}`));
    tr.appendChild(el('td', '', `${t.leverage}x`));
    tr.appendChild(el('td', t.pnl >= 0 ? 'up' : 'down', `${t.pnl >= 0 ? '+' : ''}${fmtUsd(t.pnl)}`));
    const resTd = el('td');
    if (t.reason === 'liquidated') resTd.appendChild(el('span', 'badge liq', 'LIQUIDATED'));
    else resTd.appendChild(el('span', 'badge long', 'CLOSED'));
    tr.appendChild(resTd);
    tr.appendChild(el('td', 'muted', new Date(t.closedAt).toLocaleTimeString()));
    body.appendChild(tr);
  }
}

// ---------- top bar ----------
function renderTop() {
  const sol = prices['SOL'];
  $('top-sol').textContent = sol ? fmtUsd(sol.price) : '—';
  const priceMap: Record<string, number> = {};
  for (const [sym, q] of Object.entries(prices)) priceMap[sym] = q.price;
  $('top-equity').textContent = fmtUsd(equity(paper, priceMap));
}

// ---------- price refresh ----------
async function refreshPrices() {
  try {
    prices = await fetchPrices();
    renderMarketList();
    updateChartPanel();
    renderTop();
    const priceMap: Record<string, number> = {};
    for (const [sym, q] of Object.entries(prices)) priceMap[sym] = q.price;
    const liq = checkLiquidations(paper, priceMap);
    if (liq.length > 0) {
      const alert = $('liquidation-alert');
      alert.innerHTML = '';
      const box = el('div', 'alert');
      box.textContent = `Liquidated: ${liq
        .map((t) => `${t.symbol} ${t.side.toUpperCase()} ${t.leverage}x (${fmtUsd(t.pnl)})`)
        .join(', ')} — leverage cuts both ways.`;
      alert.appendChild(box);
      renderPositions();
      renderHistory();
      updateTicket();
      renderTop();
    } else {
      renderPositions();
    }
  } catch {
    /* keep last prices; retry next tick */
  }
}

// ---------- prediction markets ----------
async function loadPoly() {
  try {
    polyMarkets = await fetchPolyMarkets(12);
    renderPoly();
  } catch {
    $('poly-list').innerHTML = '<span class="muted">Could not load markets — check your connection and refresh.</span>';
  }
}

function renderPoly() {
  const grid = $('poly-list');
  grid.innerHTML = '';
  for (const m of polyMarkets) {
    const card = el('div', 'poly-card');
    card.appendChild(el('h3', '', m.question));
    const meta = el('div', 'poly-meta');
    meta.appendChild(el('span', '', `24h vol ${fmtCompact(m.volume24h)}`));
    meta.appendChild(el('span', '', `Liquidity ${fmtCompact(m.liquidity)}`));
    if (m.endDate) meta.appendChild(el('span', '', `Ends ${new Date(m.endDate).toLocaleDateString()}`));
    card.appendChild(meta);
    const odds = el('div', 'odds');
    const yesBtn = el('button', 'yes');
    yesBtn.innerHTML = `YES <span class="p">${m.yesPrice.toFixed(2)}</span>`;
    const noBtn = el('button', 'no');
    noBtn.innerHTML = `NO <span class="p">${m.noPrice.toFixed(2)}</span>`;
    odds.appendChild(yesBtn);
    odds.appendChild(noBtn);
    card.appendChild(odds);
    const betRow = el('div', 'bet-row');
    const stake = document.createElement('input');
    stake.type = 'number';
    stake.min = '1';
    stake.step = '1';
    stake.value = '10';
    stake.placeholder = 'Stake $';
    betRow.appendChild(stake);
    const buyYes = el('button', 'cta', 'Buy YES');
    buyYes.style.width = 'auto';
    buyYes.style.padding = '8px 14px';
    buyYes.addEventListener('click', () => doBet(m, 'YES', parseFloat(stake.value) || 0, card));
    betRow.appendChild(buyYes);
    const buyNo = el('button', 'cta', 'Buy NO');
    buyNo.style.width = 'auto';
    buyNo.style.padding = '8px 14px';
    buyNo.style.background = '#334155';
    buyNo.addEventListener('click', () => doBet(m, 'NO', parseFloat(stake.value) || 0, card));
    betRow.appendChild(buyNo);
    card.appendChild(betRow);
    const msg = el('div', 'msg');
    card.appendChild(msg);
    grid.appendChild(card);
  }
  renderBets();
}

function doBet(m: PolyMarket, outcome: 'YES' | 'NO', stake: number, card: HTMLElement) {
  const msg = card.querySelector('.msg') as HTMLElement;
  const price = outcome === 'YES' ? m.yesPrice : m.noPrice;
  const res = placeBet(bets, m, outcome, price, stake);
  if (!res.ok) {
    msg.textContent = res.error;
    msg.className = 'msg err';
    return;
  }
  msg.textContent = `Bought ${outcome} @ $${price.toFixed(2)} — ${fmtUsd(stake)} staked.`;
  msg.className = 'msg ok';
  $('bet-cash').textContent = fmtUsd(bets.cash);
  renderBets();
}

function renderBets() {
  $('bet-cash').textContent = fmtUsd(bets.cash);
  const body = $('bets-body');
  body.innerHTML = '';
  if (bets.bets.length === 0) {
    const tr = el('tr');
    const td = el('td', 'muted', 'No bets yet.') as HTMLTableCellElement;
    td.colSpan = 6;
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  for (const b of bets.bets) {
    const m = polyMarkets.find((x) => x.id === b.marketId);
    const cur = m ? (b.outcome === 'YES' ? m.yesPrice : m.noPrice) : b.buyPrice;
    const value = b.shares * cur;
    const tr = el('tr');
    tr.appendChild(el('td', '', b.question));
    tr.appendChild(el('td', '', b.outcome));
    tr.appendChild(el('td', '', `$${b.buyPrice.toFixed(2)}`));
    tr.appendChild(el('td', '', fmtUsd(b.stake)));
    tr.appendChild(el('td', '', b.shares.toFixed(1)));
    tr.appendChild(el('td', value >= b.stake ? 'up' : 'down', fmtUsd(value)));
    body.appendChild(tr);
  }
}

// ---------- solana tab ----------
async function refreshSlot() {
  try {
    const slot = await getSlot();
    $('top-slot').textContent = slot.toLocaleString();
    $('net-slot').textContent = slot.toLocaleString();
  } catch {
    /* ignore */
  }
}

$('connect-btn').addEventListener('click', async () => {
  const msg = $('wallet-msg');
  const phantom = getPhantom();
  if (!phantom) {
    msg.textContent = 'Phantom wallet not detected in this browser. Install Phantom to connect, or use “Inspect any address” below.';
    msg.className = 'msg err';
    return;
  }
  try {
    const { publicKey } = await phantom.connect();
    connectedAddr = publicKey.toString();
    msg.textContent = `Connected ${shortAddr(connectedAddr)} (read-only — nothing will ever be signed).`;
    msg.className = 'msg ok';
    await showWalletInfo(connectedAddr);
  } catch {
    msg.textContent = 'Connection rejected or failed.';
    msg.className = 'msg err';
  }
});

async function showWalletInfo(addr: string) {
  const box = $('wallet-info');
  box.innerHTML = '<span class="muted">Loading on-chain data…</span>';
  try {
    const [bal, txs] = await Promise.all([getBalanceSol(addr), getRecentTxs(addr, 5)]);
    box.innerHTML = '';
    const rows: [string, string][] = [
      ['Address', shortAddr(addr)],
      ['SOL balance', `${bal.toFixed(4)} SOL`],
      ['Recent transactions', txs.length ? `${txs.length} found` : 'none'],
    ];
    for (const [k, v] of rows) {
      const r = el('div', 'row');
      r.appendChild(el('span', 'muted', k));
      r.appendChild(el('span', '', v));
      box.appendChild(r);
    }
    for (const t of txs) {
      const r = el('div', 'row');
      r.appendChild(el('span', 'muted', `tx ${t.signature.slice(0, 8)}…`));
      r.appendChild(el('span', '', t.err ? 'failed' : `slot ${t.slot.toLocaleString()}`));
      box.appendChild(r);
    }
  } catch {
    box.innerHTML = '<span class="muted">Could not load on-chain data — RPC may be busy. Try again.</span>';
  }
}

$('inspect-btn').addEventListener('click', async () => {
  const addr = ($('inspect-input') as HTMLInputElement).value.trim();
  const box = $('inspect-result');
  if (!addr) return;
  box.innerHTML = '<span class="muted">Loading…</span>';
  try {
    const [bal, txs] = await Promise.all([getBalanceSol(addr), getRecentTxs(addr, 5)]);
    box.innerHTML = '';
    const rows: [string, string][] = [
      ['Address', shortAddr(addr)],
      ['SOL balance', `${bal.toFixed(4)} SOL`],
      ['Recent transactions', txs.length ? `${txs.length} found` : 'none'],
    ];
    for (const [k, v] of rows) {
      const r = el('div', 'row');
      r.appendChild(el('span', 'muted', k));
      r.appendChild(el('span', '', v));
      box.appendChild(r);
    }
    for (const t of txs) {
      const r = el('div', 'row');
      r.appendChild(el('span', 'muted', `tx ${t.signature.slice(0, 8)}…`));
      r.appendChild(el('span', '', t.err ? 'failed' : `slot ${t.slot.toLocaleString()}`));
      box.appendChild(r);
    }
  } catch {
    box.innerHTML = '<span class="muted">Invalid address or RPC error.</span>';
  }
});

// ---------- boot ----------
renderMarketList();
renderPositions();
renderHistory();
renderBets();
updateTicket();
refreshPrices();
loadChart();
loadFunding();
refreshSlot();
setInterval(refreshPrices, 10000);
setInterval(refreshSlot, 15000);
setInterval(() => {
  if (document.getElementById('tab-predict')?.classList.contains('active')) loadPoly();
}, 60000);
