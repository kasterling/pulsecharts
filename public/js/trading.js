/**
 * PulseCharts Paper Trading Engine
 * Supports Market, Limit, and Stop orders (Long & Short), optional SL/TP auto-execution,
 * live unrealized P&L, equity tracking, and works in both Live and Bar Replay modes.
 */

export const STARTING_BALANCE = 100000;

export function defaultPaperState() {
  return {
    startingBalance: STARTING_BALANCE,
    cash: STARTING_BALANCE,
    positions: [],
    orders: [],
    history: [],
  };
}

export function calcPositionPnl(pos, markPrice) {
  const mark = Number(markPrice);
  if (!Number.isFinite(mark)) return { pnl: 0, pnlPct: 0 };
  const diff = pos.side === 'short' ? pos.entryPrice - mark : mark - pos.entryPrice;
  const pnl = diff * pos.qty;
  const basis = pos.entryPrice * pos.qty;
  const pnlPct = basis > 0 ? (pnl / basis) * 100 : 0;
  return { pnl, pnlPct };
}

export function calcPortfolioMetrics(paper, priceLookup) {
  let unrealized = 0;
  let usedMargin = 0;

  for (const pos of paper.positions || []) {
    const mark = priceLookup(pos.symbol) ?? pos.entryPrice;
    const { pnl } = calcPositionPnl(pos, mark);
    unrealized += pnl;
    usedMargin += pos.entryPrice * pos.qty;
  }

  let realized = 0;
  let wins = 0;
  const hist = paper.history || [];
  for (const trade of hist) {
    realized += Number(trade.pnl) || 0;
    if ((Number(trade.pnl) || 0) > 0) wins++;
  }

  const equity = (Number(paper.cash) || 0) + usedMargin + unrealized;
  const totalReturn = equity - (paper.startingBalance || STARTING_BALANCE);
  const totalReturnPct = paper.startingBalance ? (totalReturn / paper.startingBalance) * 100 : 0;
  const winRate = hist.length ? (wins / hist.length) * 100 : null;

  return {
    cash: Number(paper.cash) || 0,
    usedMargin,
    unrealized,
    realized,
    equity,
    totalReturn,
    totalReturnPct,
    winRate,
    tradeCount: hist.length,
  };
}

export function placePaperOrder(paper, { symbol, side, type, qty, marketPrice, triggerPrice, sl, tp, mode = 'live' }) {
  const sym = String(symbol || '').trim().toUpperCase();
  const q = Number(qty);
  const mp = Number(marketPrice);
  if (!sym) throw new Error('Select a symbol first.');
  if (!Number.isFinite(q) || q <= 0) throw new Error('Enter a valid quantity.');
  if (!Number.isFinite(mp) || mp <= 0) throw new Error('Current market price unavailable.');

  const cleanSl = sl != null && sl !== '' && Number.isFinite(Number(sl)) && Number(sl) > 0 ? Number(sl) : null;
  const cleanTp = tp != null && tp !== '' && Number.isFinite(Number(tp)) && Number(tp) > 0 ? Number(tp) : null;

  const next = structuredClone(paper);

  if (type === 'market') {
    const cost = q * mp;
    if (cost > next.cash + 0.01) {
      throw new Error(`Insufficient cash ($${next.cash.toFixed(2)} available, need $${cost.toFixed(2)}).`);
    }
    next.cash = Math.max(0, next.cash - cost);
    const position = {
      id: `pos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      symbol: sym,
      side: side === 'short' ? 'short' : 'long',
      qty: q,
      entryPrice: mp,
      sl: cleanSl,
      tp: cleanTp,
      mode,
      openedAt: Date.now(),
    };
    next.positions.unshift(position);
    return { paper: next, filled: position, order: null };
  }

  // Pending Limit or Stop order
  const trig = Number(triggerPrice);
  if (!Number.isFinite(trig) || trig <= 0) {
    throw new Error(`Enter a valid ${type} trigger price.`);
  }
  const estCost = q * trig;
  if (estCost > next.cash + 0.01) {
    throw new Error(`Order notional ($${estCost.toFixed(2)}) exceeds available cash ($${next.cash.toFixed(2)}).`);
  }

  const order = {
    id: `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    symbol: sym,
    side: side === 'short' ? 'short' : 'long',
    type: type === 'stop' ? 'stop' : 'limit',
    qty: q,
    triggerPrice: trig,
    sl: cleanSl,
    tp: cleanTp,
    mode,
    createdAt: Date.now(),
  };
  next.orders.unshift(order);
  return { paper: next, filled: null, order };
}

export function closePaperPosition(paper, positionId, exitPrice, reason = 'Manual') {
  const idx = (paper.positions || []).findIndex((p) => p.id === positionId);
  if (idx === -1) return null;

  const next = structuredClone(paper);
  const [pos] = next.positions.splice(idx, 1);
  const px = Number(exitPrice);
  const { pnl, pnlPct } = calcPositionPnl(pos, px);

  // Return reserved notional + realized P&L to cash
  next.cash = Math.max(0, next.cash + pos.entryPrice * pos.qty + pnl);

  const trade = {
    id: `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    symbol: pos.symbol,
    side: pos.side,
    qty: pos.qty,
    entryPrice: pos.entryPrice,
    exitPrice: px,
    pnl,
    pnlPct,
    reason,
    openedAt: pos.openedAt,
    closedAt: Date.now(),
  };
  next.history.unshift(trade);
  next.history = next.history.slice(0, 150);
  return { paper: next, trade };
}

export function cancelPaperOrder(paper, orderId) {
  const exists = (paper.orders || []).some((o) => o.id === orderId);
  if (!exists) return null;
  const next = structuredClone(paper);
  next.orders = next.orders.filter((o) => o.id !== orderId);
  return next;
}

/**
 * Evaluates pending orders and active position SL/TP against an incoming bar or tick.
 * `bar` can be { high, low, close } (from candle/replay) or { close } (from quote poll).
 */
export function evaluatePaperBar(paper, symbol, bar) {
  const sym = String(symbol || '').toUpperCase();
  const close = Number(bar?.close);
  const high = Number.isFinite(Number(bar?.high)) ? Number(bar.high) : close;
  const low = Number.isFinite(Number(bar?.low)) ? Number(bar.low) : close;
  if (!sym || !Number.isFinite(close)) return null;

  let next = paper;
  let changed = false;
  const events = [];

  // 1. Check pending Limit & Stop orders
  const remainingOrders = [];
  for (const ord of next.orders || []) {
    if (ord.symbol.toUpperCase() !== sym) {
      remainingOrders.push(ord);
      continue;
    }

    let filled = false;
    if (ord.type === 'limit') {
      filled = ord.side === 'long' ? low <= ord.triggerPrice : high >= ord.triggerPrice;
    } else if (ord.type === 'stop') {
      filled = ord.side === 'long' ? high >= ord.triggerPrice : low <= ord.triggerPrice;
    }

    if (filled) {
      const fillPrice = ord.triggerPrice;
      const cost = ord.qty * fillPrice;
      if (!changed) next = structuredClone(next);
      if (cost <= next.cash + 0.01) {
        next.cash = Math.max(0, next.cash - cost);
        const pos = {
          id: `pos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          symbol: sym,
          side: ord.side,
          qty: ord.qty,
          entryPrice: fillPrice,
          sl: ord.sl,
          tp: ord.tp,
          mode: ord.mode,
          openedAt: Date.now(),
        };
        next.positions.unshift(pos);
        changed = true;
        events.push({
          kind: 'order-filled',
          symbol: sym,
          message: `${ord.type.toUpperCase()} ${ord.side.toUpperCase()} ${sym} filled @ ${fillPrice}`,
        });
      } else {
        // Cancel unfilled order if cash no longer covers it
        changed = true;
        events.push({
          kind: 'order-rejected',
          symbol: sym,
          message: `${ord.type.toUpperCase()} ${sym} skipped (insufficient cash)`,
        });
      }
    } else {
      remainingOrders.push(ord);
    }
  }
  if (changed) next.orders = remainingOrders;

  // 2. Check open positions SL & TP
  const positionsSnapshot = (next.positions || []).slice();
  for (const pos of positionsSnapshot) {
    if (pos.symbol.toUpperCase() !== sym) continue;

    let hitReason = null;
    let exitPx = null;

    if (pos.side === 'long') {
      if (pos.sl != null && low <= pos.sl) {
        hitReason = 'SL Hit';
        exitPx = pos.sl;
      } else if (pos.tp != null && high >= pos.tp) {
        hitReason = 'TP Hit';
        exitPx = pos.tp;
      }
    } else {
      if (pos.sl != null && high >= pos.sl) {
        hitReason = 'SL Hit';
        exitPx = pos.sl;
      } else if (pos.tp != null && low <= pos.tp) {
        hitReason = 'TP Hit';
        exitPx = pos.tp;
      }
    }

    if (hitReason) {
      const closed = closePaperPosition(next, pos.id, exitPx, hitReason);
      if (closed) {
        next = closed.paper;
        changed = true;
        const sign = closed.trade.pnl >= 0 ? '+' : '';
        events.push({
          kind: 'position-closed',
          symbol: sym,
          message: `${sym} ${hitReason} @ ${exitPx} (${sign}$${closed.trade.pnl.toFixed(2)})`,
        });
      }
    }
  }

  return changed ? { paper: next, events } : null;
}

export function formatUsd(val, { signed = false } = {}) {
  const n = Number(val) || 0;
  const sign = signed ? (n >= 0 ? '+' : '-') : n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
