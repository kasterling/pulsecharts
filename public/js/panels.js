import { ALERT_CONDITIONS, ALERT_FREQUENCIES, conditionLabel } from './alerts.js';
import { formatPrice, inferPriceFormat } from './chartEngine.js';
import { calcPortfolioMetrics, calcPositionPnl, formatUsd } from './trading.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtShortTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ============================================================================
// Price Alerts Panel (Desktop Sidebar & Mobile Bottom Sheet)
// ============================================================================

export function renderAlertsPanel(container, ctx) {
  const {
    activeSymbol,
    activePrice,
    alerts,
    alertLog,
    prefillPrice,
    onCreateAlert,
    onToggleAlert,
    onDeleteAlert,
    onClearLog,
    onSelectSymbol,
  } = ctx;

  const prec = inferPriceFormat(activeSymbol, activePrice || 100).precision;
  const defaultPrice = prefillPrice ?? activePrice ?? '';
  const step = Math.pow(10, -prec);
  const canAskNotif = 'Notification' in window && Notification.permission === 'default';

  container.innerHTML = `
    <div class="panel-pad">
      <form class="form-card" id="alert-create-form">
        <div class="item-card-top">
          <span class="section-label" style="margin:0">New Alert · ${esc(activeSymbol)}</span>
          ${activePrice ? `<span class="mono" style="font-size:11px; color:var(--text-muted)">Now ${esc(formatPrice(activePrice, prec))}</span>` : ''}
        </div>

        <div class="form-row-2">
          <label class="field-label">
            <span>Condition</span>
            <select class="select-input" name="condition">
              ${ALERT_CONDITIONS.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}
            </select>
          </label>
          <label class="field-label">
            <span>Target Price</span>
            <input class="text-input compact mono" name="price" type="number" step="${step}" value="${defaultPrice ? Number(defaultPrice).toFixed(prec) : ''}" required />
          </label>
        </div>

        <div class="form-row-2">
          <label class="field-label">
            <span>Trigger</span>
            <select class="select-input" name="frequency">
              ${ALERT_FREQUENCIES.map((f) => `<option value="${f.id}">${esc(f.label)}</option>`).join('')}
            </select>
          </label>
          <label class="field-label">
            <span>Note (optional)</span>
            <input class="text-input compact" name="note" type="text" placeholder="Breakout level…" maxlength="80" />
          </label>
        </div>

        <button class="primary-btn full-width" type="submit">+ Create Alert</button>
      </form>

      ${
        canAskNotif
          ? `<button id="enable-notif-btn" class="secondary-btn full-width" type="button">Enable Browser Notifications</button>`
          : ''
      }

      <div>
        <p class="section-label">Alerts (${alerts.length})</p>
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${
            alerts.length
              ? alerts
                  .map((al) => {
                    const p = inferPriceFormat(al.symbol, al.price).precision;
                    return `
                  <div class="item-card ${al.active ? '' : 'paused'}">
                    <div class="item-card-top">
                      <button class="item-card-title" data-jump-sym="${esc(al.symbol)}" type="button">
                        <span class="side-pill alert">Alert</span>
                        <span>${esc(al.symbol)}</span>
                      </button>
                      <div style="display:flex; gap:4px;">
                        <button class="mini-pill-btn ${al.active ? 'active' : ''}" data-toggle-alert="${esc(al.id)}" type="button">${al.active ? 'Armed' : 'Paused'}</button>
                        <button class="mini-pill-btn danger" data-del-alert="${esc(al.id)}" type="button">✕</button>
                      </div>
                    </div>
                    <div class="item-card-meta mono">
                      <span>${esc(conditionLabel(al.condition))} ${esc(formatPrice(al.price, p))}</span>
                      <span>${al.frequency === 'every' ? 'Every time' : 'Once'}</span>
                    </div>
                    ${al.note ? `<div style="font-size:11.5px; color:var(--text-muted)">${esc(al.note)}</div>` : ''}
                  </div>
                `;
                  })
                  .join('')
              : '<p class="helper-text">No alerts yet. Create one above, or select any horizontal line drawing and tap <strong>Alert</strong>.</p>'
          }
        </div>
      </div>

      ${
        alertLog.length
          ? `
        <div>
          <div class="item-card-top" style="margin-bottom:6px">
            <p class="section-label" style="margin:0">Trigger Log (${alertLog.length})</p>
            <button id="clear-alert-log-btn" class="mini-pill-btn" type="button">Clear</button>
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${alertLog
              .slice(0, 15)
              .map(
                (entry) => `
              <div class="item-card">
                <div class="item-card-top">
                  <button class="item-card-title" data-jump-sym="${esc(entry.symbol)}" type="button">${esc(entry.symbol)}</button>
                  <span style="font-size:10.5px; color:var(--text-muted)">${esc(fmtShortTime(entry.triggeredAt))}</span>
                </div>
                <div class="item-card-meta mono"><span>${esc(entry.summary || `${entry.symbol} @ ${entry.triggeredPrice}`)}</span></div>
                ${entry.note ? `<div style="font-size:11px; color:var(--text-muted)">${esc(entry.note)}</div>` : ''}
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;

  container.querySelector('#alert-create-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const price = Number(fd.get('price'));
    if (!Number.isFinite(price) || price <= 0) return;
    onCreateAlert({
      symbol: activeSymbol,
      condition: fd.get('condition'),
      price,
      frequency: fd.get('frequency'),
      note: fd.get('note'),
    });
  });

  container.querySelector('#enable-notif-btn')?.addEventListener('click', async (e) => {
    try {
      await Notification.requestPermission();
      e.target.remove();
    } catch {
      // ignore
    }
  });

  container.querySelectorAll('[data-toggle-alert]').forEach((btn) => {
    btn.addEventListener('click', () => onToggleAlert(btn.dataset.toggleAlert));
  });

  container.querySelectorAll('[data-del-alert]').forEach((btn) => {
    btn.addEventListener('click', () => onDeleteAlert(btn.dataset.delAlert));
  });

  container.querySelector('#clear-alert-log-btn')?.addEventListener('click', onClearLog);

  container.querySelectorAll('[data-jump-sym]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectSymbol(btn.dataset.jumpSym));
  });
}

// ============================================================================
// Paper Trading Panel (Desktop Sidebar & Mobile Bottom Sheet)
// ============================================================================

const ticketDraft = {
  side: 'long',
  type: 'market',
  qty: '',
  triggerPrice: '',
  sl: '',
  tp: '',
  subTab: 'positions', // 'positions' | 'orders' | 'history'
  error: '',
};

export function renderTradePanel(container, ctx) {
  const {
    activeSymbol,
    activePrice,
    isReplay,
    paper,
    priceLookup,
    onPlaceOrder,
    onClosePosition,
    onCancelOrder,
    onResetAccount,
    onSelectSymbol,
    onRerender,
  } = ctx;

  const prec = inferPriceFormat(activeSymbol, activePrice || 100).precision;
  const step = Math.pow(10, -prec);
  const metrics = calcPortfolioMetrics(paper, priceLookup);

  // Suggest smart default quantity if empty
  const defaultQty =
    ticketDraft.qty ||
    (activePrice && activePrice > 0
      ? Number((5000 / activePrice).toFixed(activePrice >= 500 ? 4 : activePrice >= 5 ? 2 : 0))
      : 1);

  const qtyNum = Number(defaultQty) || 0;
  const refPrice = ticketDraft.type === 'market' ? activePrice || 0 : Number(ticketDraft.triggerPrice) || activePrice || 0;
  const estNotional = qtyNum * refPrice;

  const positions = paper.positions || [];
  const orders = paper.orders || [];
  const history = paper.history || [];

  const renderPositionsList = () => {
    if (!positions.length) {
      return '<p class="helper-text">No open positions. Place a Market, Limit, or Stop paper order above.</p>';
    }
    return positions
      .map((pos) => {
        const mark = priceLookup(pos.symbol) ?? pos.entryPrice;
        const p = inferPriceFormat(pos.symbol, pos.entryPrice).precision;
        const { pnl, pnlPct } = calcPositionPnl(pos, mark);
        const up = pnl >= 0;
        return `
          <div class="item-card">
            <div class="item-card-top">
              <button class="item-card-title" data-jump-sym="${esc(pos.symbol)}" type="button">
                <span class="side-pill ${pos.side}">${pos.side}</span>
                <span>${esc(pos.symbol)}</span>
                <span class="mono" style="font-size:11px; color:var(--text-muted)">×${pos.qty}</span>
              </button>
              <button class="mini-pill-btn danger" data-close-pos="${esc(pos.id)}" type="button">Close</button>
            </div>
            <div class="item-card-meta mono">
              <span>Entry ${esc(formatPrice(pos.entryPrice, p))} → ${esc(formatPrice(mark, p))}</span>
              <span class="${up ? 'market-pct up' : 'market-pct down'}">${esc(formatUsd(pnl, { signed: true }))} (${up ? '+' : ''}${pnlPct.toFixed(2)}%)</span>
            </div>
            ${
              pos.sl || pos.tp
                ? `<div class="item-card-meta mono" style="font-size:10.5px">
                     ${pos.sl ? `<span style="color:var(--down)">SL ${esc(formatPrice(pos.sl, p))}</span>` : '<span></span>'}
                     ${pos.tp ? `<span style="color:var(--up)">TP ${esc(formatPrice(pos.tp, p))}</span>` : ''}
                   </div>`
                : ''
            }
          </div>
        `;
      })
      .join('');
  };

  const renderOrdersList = () => {
    if (!orders.length) {
      return '<p class="helper-text">No pending Limit or Stop orders.</p>';
    }
    return orders
      .map((ord) => {
        const p = inferPriceFormat(ord.symbol, ord.triggerPrice).precision;
        return `
          <div class="item-card">
            <div class="item-card-top">
              <button class="item-card-title" data-jump-sym="${esc(ord.symbol)}" type="button">
                <span class="side-pill ${ord.side}">${ord.type} ${ord.side}</span>
                <span>${esc(ord.symbol)}</span>
              </button>
              <button class="mini-pill-btn danger" data-cancel-ord="${esc(ord.id)}" type="button">Cancel</button>
            </div>
            <div class="item-card-meta mono">
              <span>Qty ${ord.qty} @ ${esc(formatPrice(ord.triggerPrice, p))}</span>
              <span>${ord.sl ? `SL ${formatPrice(ord.sl, p)} ` : ''}${ord.tp ? `TP ${formatPrice(ord.tp, p)}` : ''}</span>
            </div>
          </div>
        `;
      })
      .join('');
  };

  const renderHistoryList = () => {
    const resetBtn = `<button id="reset-paper-btn" class="mini-pill-btn danger" type="button" style="align-self:flex-end">Reset Account ($100k)</button>`;
    if (!history.length) {
      return `<p class="helper-text">Closed trades will appear here.</p>${resetBtn}`;
    }
    return (
      resetBtn +
      history
        .slice(0, 30)
        .map((tr) => {
          const p = inferPriceFormat(tr.symbol, tr.entryPrice).precision;
          const up = tr.pnl >= 0;
          return `
          <div class="item-card">
            <div class="item-card-top">
              <span class="item-card-title">
                <span class="side-pill ${tr.side}">${tr.side}</span>
                <span>${esc(tr.symbol)}</span>
              </span>
              <span class="mono ${up ? 'market-pct up' : 'market-pct down'}">${esc(formatUsd(tr.pnl, { signed: true }))}</span>
            </div>
            <div class="item-card-meta mono">
              <span>${esc(formatPrice(tr.entryPrice, p))} → ${esc(formatPrice(tr.exitPrice, p))}</span>
              <span>${esc(tr.reason || 'Closed')} · ${esc(fmtShortTime(tr.closedAt))}</span>
            </div>
          </div>
        `;
        })
        .join('')
    );
  };

  container.innerHTML = `
    <div class="panel-pad">
      <!-- Account Equity Card -->
      <div class="equity-card mono">
        <div class="stat-cell">
          <span class="stat-label">Equity</span>
          <span class="stat-value">${esc(formatUsd(metrics.equity))}</span>
        </div>
        <div class="stat-cell">
          <span class="stat-label">Cash</span>
          <span class="stat-value">${esc(formatUsd(metrics.cash))}</span>
        </div>
        <div class="stat-cell">
          <span class="stat-label">Open P&amp;L</span>
          <span class="stat-value ${metrics.unrealized >= 0 ? 'up' : 'down'}">${esc(formatUsd(metrics.unrealized, { signed: true }))}</span>
        </div>
        <div class="stat-cell">
          <span class="stat-label">Realized${metrics.winRate != null ? ` (${metrics.winRate.toFixed(0)}% W)` : ''}</span>
          <span class="stat-value ${metrics.realized >= 0 ? 'up' : 'down'}">${esc(formatUsd(metrics.realized, { signed: true }))}</span>
        </div>
      </div>

      <!-- Order Ticket -->
      <form class="form-card" id="paper-order-form">
        <div class="item-card-top">
          <span class="section-label" style="margin:0">${esc(activeSymbol)} ${isReplay ? '· REPLAY' : '· PAPER'}</span>
          <span class="mono" style="font-size:11.5px; color:var(--text-primary)">${activePrice ? esc(formatPrice(activePrice, prec)) : '—'}</span>
        </div>

        <div class="side-toggle-grid">
          <button class="side-btn long ${ticketDraft.side === 'long' ? 'active' : ''}" data-side="long" type="button">Buy / Long</button>
          <button class="side-btn short ${ticketDraft.side === 'short' ? 'active' : ''}" data-side="short" type="button">Sell / Short</button>
        </div>

        <div class="form-row-2">
          <label class="field-label">
            <span>Order Type</span>
            <select class="select-input" id="paper-type-select">
              <option value="market" ${ticketDraft.type === 'market' ? 'selected' : ''}>Market</option>
              <option value="limit" ${ticketDraft.type === 'limit' ? 'selected' : ''}>Limit</option>
              <option value="stop" ${ticketDraft.type === 'stop' ? 'selected' : ''}>Stop</option>
            </select>
          </label>
          <label class="field-label">
            <span>Quantity</span>
            <input class="text-input compact mono" id="paper-qty-input" type="number" step="any" min="0.000001" value="${esc(defaultQty)}" required />
          </label>
        </div>

        <div class="quick-chips-row">
          <button class="quick-chip" data-size-usd="1000" type="button">$1k</button>
          <button class="quick-chip" data-size-usd="5000" type="button">$5k</button>
          <button class="quick-chip" data-size-usd="10000" type="button">$10k</button>
          <button class="quick-chip" data-size-pct="0.25" type="button">25% Cash</button>
          <button class="quick-chip" data-auto-bracket="1" type="button">Auto SL/TP</button>
        </div>

        ${
          ticketDraft.type !== 'market'
            ? `
          <label class="field-label">
            <span>${ticketDraft.type === 'limit' ? 'Limit Price' : 'Stop Trigger Price'}</span>
            <input class="text-input compact mono" id="paper-trigger-input" type="number" step="${step}" value="${esc(ticketDraft.triggerPrice || (activePrice ? activePrice.toFixed(prec) : ''))}" required />
          </label>
        `
            : ''
        }

        <div class="form-row-2">
          <label class="field-label">
            <span>Stop Loss</span>
            <input class="text-input compact mono" id="paper-sl-input" type="number" step="${step}" placeholder="Optional" value="${esc(ticketDraft.sl)}" />
          </label>
          <label class="field-label">
            <span>Take Profit</span>
            <input class="text-input compact mono" id="paper-tp-input" type="number" step="${step}" placeholder="Optional" value="${esc(ticketDraft.tp)}" />
          </label>
        </div>

        ${ticketDraft.error ? `<p class="form-error">${esc(ticketDraft.error)}</p>` : ''}

        <button class="primary-btn full-width ${ticketDraft.side === 'long' ? 'submit-long' : 'submit-short'}" type="submit">
          ${ticketDraft.type === 'market' ? (ticketDraft.side === 'long' ? 'Buy' : 'Sell Short') : `Place ${ticketDraft.type === 'limit' ? 'Limit' : 'Stop'} ${ticketDraft.side === 'long' ? 'Buy' : 'Sell'}`}
          ${estNotional > 0 ? ` · ${esc(formatUsd(estNotional))}` : ''}
        </button>
      </form>

      <!-- Positions / Orders / History Sub-tabs -->
      <div class="sub-tabs" role="tablist">
        <button class="tab-pill ${ticketDraft.subTab === 'positions' ? 'active' : ''}" data-psub="positions" type="button">Positions (${positions.length})</button>
        <button class="tab-pill ${ticketDraft.subTab === 'orders' ? 'active' : ''}" data-psub="orders" type="button">Orders (${orders.length})</button>
        <button class="tab-pill ${ticketDraft.subTab === 'history' ? 'active' : ''}" data-psub="history" type="button">History (${history.length})</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:6px;">
        ${
          ticketDraft.subTab === 'positions'
            ? renderPositionsList()
            : ticketDraft.subTab === 'orders'
              ? renderOrdersList()
              : renderHistoryList()
        }
      </div>
    </div>
  `;

  // Wire ticket interactions
  container.querySelectorAll('[data-side]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ticketDraft.side = btn.dataset.side;
      ticketDraft.error = '';
      onRerender();
    });
  });

  container.querySelector('#paper-type-select')?.addEventListener('change', (e) => {
    ticketDraft.type = e.target.value;
    ticketDraft.error = '';
    if (ticketDraft.type !== 'market' && activePrice) {
      const offset = ticketDraft.side === 'long' ? (ticketDraft.type === 'limit' ? 0.99 : 1.01) : (ticketDraft.type === 'limit' ? 1.01 : 0.99);
      ticketDraft.triggerPrice = (activePrice * offset).toFixed(prec);
    }
    onRerender();
  });

  const qtyInput = container.querySelector('#paper-qty-input');
  const trigInput = container.querySelector('#paper-trigger-input');
  const slInput = container.querySelector('#paper-sl-input');
  const tpInput = container.querySelector('#paper-tp-input');

  qtyInput?.addEventListener('input', () => { ticketDraft.qty = qtyInput.value; });
  trigInput?.addEventListener('input', () => { ticketDraft.triggerPrice = trigInput.value; });
  slInput?.addEventListener('input', () => { ticketDraft.sl = slInput.value; });
  tpInput?.addEventListener('input', () => { ticketDraft.tp = tpInput.value; });

  container.querySelectorAll('[data-size-usd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!activePrice) return;
      const usd = Number(btn.dataset.sizeUsd);
      const q = usd / activePrice;
      ticketDraft.qty = String(Number(q.toFixed(activePrice >= 500 ? 4 : activePrice >= 5 ? 2 : 0)));
      onRerender();
    });
  });

  container.querySelector('[data-size-pct]')?.addEventListener('click', (e) => {
    if (!activePrice) return;
    const usd = metrics.cash * Number(e.target.dataset.sizePct);
    const q = usd / activePrice;
    ticketDraft.qty = String(Number(q.toFixed(activePrice >= 500 ? 4 : activePrice >= 5 ? 2 : 0)));
    onRerender();
  });

  container.querySelector('[data-auto-bracket]')?.addEventListener('click', () => {
    const base = ticketDraft.type === 'market' ? activePrice : Number(ticketDraft.triggerPrice) || activePrice;
    if (!base) return;
    const isLong = ticketDraft.side === 'long';
    ticketDraft.sl = (base * (isLong ? 0.98 : 1.02)).toFixed(prec);
    ticketDraft.tp = (base * (isLong ? 1.04 : 0.96)).toFixed(prec);
    onRerender();
  });

  container.querySelector('#paper-order-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    ticketDraft.error = '';
    try {
      onPlaceOrder({
        symbol: activeSymbol,
        side: ticketDraft.side,
        type: ticketDraft.type,
        qty: Number(qtyInput.value),
        marketPrice: activePrice,
        triggerPrice: trigInput ? Number(trigInput.value) : null,
        sl: slInput?.value || null,
        tp: tpInput?.value || null,
        mode: isReplay ? 'replay' : 'live',
      });
      ticketDraft.sl = '';
      ticketDraft.tp = '';
      ticketDraft.subTab = ticketDraft.type === 'market' ? 'positions' : 'orders';
    } catch (err) {
      ticketDraft.error = err?.message || 'Unable to place order.';
      onRerender();
    }
  });

  container.querySelectorAll('[data-psub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ticketDraft.subTab = btn.dataset.psub;
      onRerender();
    });
  });

  container.querySelectorAll('[data-close-pos]').forEach((btn) => {
    btn.addEventListener('click', () => onClosePosition(btn.dataset.closePos));
  });

  container.querySelectorAll('[data-cancel-ord]').forEach((btn) => {
    btn.addEventListener('click', () => onCancelOrder(btn.dataset.cancelOrd));
  });

  container.querySelector('#reset-paper-btn')?.addEventListener('click', () => {
    onResetAccount();
  });

  container.querySelectorAll('[data-jump-sym]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectSymbol(btn.dataset.jumpSym));
  });
}
