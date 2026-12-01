import { ChartEngine, formatCompactVolume, formatPrice, inferPriceFormat } from './chartEngine.js';
import { DRAWING_COLORS, DRAWING_TOOLS, DrawingsController } from './drawings.js';
import {
  COLOR_PALETTE,
  INDICATOR_CATALOG,
  INDICATOR_PRESETS,
  formatIndicatorLabel,
} from './indicators.js';
import {
  conditionLabel,
  createAlertObj,
  evaluateAlertsForPrice,
  playAlertChime,
  sendBrowserNotification,
} from './alerts.js';
import {
  cancelPaperOrder,
  closePaperPosition,
  defaultPaperState,
  evaluatePaperBar,
  placePaperOrder,
} from './trading.js';
import { renderAlertsPanel, renderTradePanel } from './panels.js';
import { THEMES, applyDocumentTheme } from './themes.js';
import { SyncClient } from './sync.js';

const INTERVALS = [
  { id: '1m', label: '1m' },
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '30m', label: '30m' },
  { id: '1h', label: '1H' },
  { id: '4h', label: '4H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
  { id: '1M', label: '1M' },
];

const CHART_STYLES = [
  { id: 'candles', name: 'Candles', desc: 'Classic Japanese candlesticks' },
  { id: 'hollow', name: 'Hollow Candles', desc: 'Hollow up bodies, filled down' },
  { id: 'heikin', name: 'Heikin Ashi', desc: 'Trend-smoothed candlesticks' },
  { id: 'line', name: 'Line', desc: 'Clean closing price line' },
  { id: 'area', name: 'Area', desc: 'Shaded price trend curve' },
  { id: 'bars', name: 'OHLC Bars', desc: 'Traditional high-low bars' },
];

const LAYOUTS = [
  { id: '1', label: '1', name: 'Single Chart', desc: 'Full-screen focus view', count: 1 },
  { id: '2h', label: '2H', name: '2 Side-by-Side', desc: 'Compare 2 charts horizontally', count: 2 },
  { id: '2v', label: '2V', name: '2 Stacked', desc: 'Great for mobile portrait & multi-TF', count: 2 },
  { id: '2x2', label: '2×2', name: '2 × 2 Grid', desc: '4 simultaneous charts', count: 4 },
];

const MARKET_TABS = [
  { id: 'favorites', label: '★ Watch' },
  { id: 'us', label: 'US' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodities', label: 'Cmdty' },
  { id: 'indices', label: 'Indices' },
];

const TOOL_SVGS = {
  cursor: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 3.5l10 7.2-4.8 1-2.2 4.8L5 3.5z" stroke-linejoin="round"/></svg>',
  trend: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><line x1="4" y1="15" x2="16" y2="5" stroke-linecap="round"/><circle cx="4" cy="15" r="1.8" fill="currentColor"/><circle cx="16" cy="5" r="1.8" fill="currentColor"/></svg>',
  ray: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><line x1="4" y1="15" x2="16.5" y2="4.5" stroke-linecap="round"/><path d="M12.5 4.5h4v4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="4" cy="15" r="1.8" fill="currentColor"/></svg>',
  hline: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><line x1="2.5" y1="10" x2="17.5" y2="10" stroke-linecap="round"/><circle cx="10" cy="10" r="2" fill="currentColor"/></svg>',
  hray: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><line x1="5" y1="10" x2="17.5" y2="10" stroke-linecap="round"/><circle cx="5" cy="10" r="2" fill="currentColor"/></svg>',
  vline: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><line x1="10" y1="2.5" x2="10" y2="17.5" stroke-dasharray="3 2.5" stroke-linecap="round"/><circle cx="10" cy="10" r="2" fill="currentColor"/></svg>',
  rect: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="5" width="13" height="10" rx="1.5" fill="currentColor" fill-opacity="0.14"/></svg>',
  fib: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="3" y1="4.5" x2="17" y2="4.5"/><line x1="3" y1="8.5" x2="17" y2="8.5" stroke-dasharray="2.5 2"/><line x1="3" y1="12" x2="17" y2="12"/><line x1="3" y1="15.5" x2="17" y2="15.5"/></svg>',
  magnet: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5.5 4.5v5.5a4.5 4.5 0 009 0V4.5" stroke-linecap="round"/><line x1="4" y1="4.5" x2="7" y2="4.5" stroke-linecap="round"/><line x1="13" y1="4.5" x2="16" y2="4.5" stroke-linecap="round"/></svg>',
  trash: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4.5 6h11M7.5 6V4.5a1 1 0 011-1h3a1 1 0 011 1V6M6 6l.8 9.8a1 1 0 001 .9h4.4a1 1 0 001-.9L14 6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const DEFAULT_CHARTS = [
  {
    symbol: 'BTC-USD',
    interval: '1h',
    chartType: 'candles',
    showVolume: true,
    priceScaleMode: 'normal',
    indicators: [
      { id: 'ema-20', type: 'ema', visible: true, params: { length: 20 }, color: '#38bdf8' },
      { id: 'ema-50', type: 'ema', visible: true, params: { length: 50 }, color: '#f59e0b' },
      { id: 'rsi-14', type: 'rsi', visible: true, params: { length: 14 }, color: '#22c55e' },
    ],
  },
  {
    symbol: 'NVDA',
    interval: '1d',
    chartType: 'candles',
    showVolume: true,
    priceScaleMode: 'normal',
    indicators: [{ id: 'ema-20-2', type: 'ema', visible: true, params: { length: 20 }, color: '#38bdf8' }],
  },
  {
    symbol: 'EURUSD=X',
    interval: '1h',
    chartType: 'candles',
    showVolume: false,
    priceScaleMode: 'normal',
    indicators: [{ id: 'bb-20-3', type: 'bb', visible: true, params: { length: 20, mult: 2 }, color: '#38bdf8' }],
  },
  {
    symbol: 'GC=F',
    interval: '4h',
    chartType: 'candles',
    showVolume: true,
    priceScaleMode: 'normal',
    indicators: [{ id: 'ema-50-4', type: 'ema', visible: true, params: { length: 50 }, color: '#f59e0b' }],
  },
];

const appState = {
  theme: 'obsidian',
  layout: '1',
  activeChartIndex: 0,
  layoutSync: { symbol: false, interval: false, crosshair: true },
  magnet: false,
  charts: structuredClone(DEFAULT_CHARTS),
  drawings: {},
  alerts: [],
  alertLog: [],
  paper: defaultPaperState(),
  favorites: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA', 'AAPL', 'SPY', 'QQQ', 'EURUSD=X', 'GC=F', '^GSPC'],

  markets: [],
  quotes: new Map(),
  sidebarMode: 'markets', // 'markets' | 'alerts' | 'trade'
  sidebarTab: 'favorites',
  sidebarFilter: '',
  activeSheet: null,
  editingIndicatorId: null,
  alertPrefillPrice: null,
  mobileDrawOpen: false,
  deferredInstallPrompt: null,
};

// Runtime mounted chart panes
let mountedPanes = [];
let syncClient = null;
let quotePollTimer = null;
let lastTradeUiRender = 0;

const dom = {
  symbolTrigger: document.getElementById('symbol-trigger'),
  headerSymbol: document.getElementById('header-symbol'),
  headerExchange: document.getElementById('header-exchange'),
  headerName: document.getElementById('header-name'),
  headerPrice: document.getElementById('header-price'),
  headerChange: document.getElementById('header-change'),
  streamBadge: document.getElementById('stream-badge'),
  streamLabel: document.getElementById('stream-label'),

  desktopIntervals: document.getElementById('desktop-intervals'),
  mobileIntervals: document.getElementById('mobile-intervals'),
  desktopStyleBtn: document.getElementById('desktop-style-btn'),
  desktopStyleLabel: document.getElementById('desktop-style-label'),
  desktopIndBtn: document.getElementById('desktop-indicators-btn'),
  desktopIndCount: document.getElementById('desktop-ind-count'),
  desktopReplayBtn: document.getElementById('desktop-replay-btn'),
  desktopLayoutBtn: document.getElementById('desktop-layout-btn'),
  desktopLayoutLabel: document.getElementById('desktop-layout-label'),
  alertsTopBtn: document.getElementById('alerts-top-btn'),
  alertsBadge: document.getElementById('alerts-badge'),
  mobileIndCount: document.getElementById('mobile-ind-count'),
  mobilePosCount: document.getElementById('mobile-pos-count'),

  btnScaleLog: document.getElementById('btn-scale-log'),
  btnScalePct: document.getElementById('btn-scale-pct'),
  btnScaleAuto: document.getElementById('btn-scale-auto'),
  mobileLogBtn: document.getElementById('mobile-log-btn'),
  mobileAutoBtn: document.getElementById('mobile-auto-btn'),

  syncBtn: document.getElementById('sync-btn'),
  syncDot: document.getElementById('sync-dot'),
  syncText: document.getElementById('sync-text'),
  themeQuickBtn: document.getElementById('theme-quick-btn'),
  sidebarToggleBtn: document.getElementById('sidebar-toggle-btn'),
  marketsSidebar: document.getElementById('markets-sidebar'),
  sideAlertsCount: document.getElementById('side-alerts-count'),
  sidePosCount: document.getElementById('side-pos-count'),
  sidePanelMarkets: document.getElementById('side-panel-markets'),
  sidePanelAlerts: document.getElementById('side-panel-alerts'),
  sidePanelTrade: document.getElementById('side-panel-trade'),
  sidebarTabs: document.getElementById('sidebar-tabs'),
  sidebarSearch: document.getElementById('sidebar-search'),
  sidebarMarketList: document.getElementById('sidebar-market-list'),

  drawRail: document.getElementById('draw-rail'),
  chartsGrid: document.getElementById('charts-grid'),
  floatingDrawBar: document.getElementById('floating-draw-bar'),
  replayBar: document.getElementById('replay-bar'),
  mobileDrawStrip: document.getElementById('mobile-draw-strip'),
  toastStack: document.getElementById('toast-stack'),

  mobileMarketsBtn: document.getElementById('mobile-markets-btn'),
  mobileDrawBtn: document.getElementById('mobile-draw-btn'),
  mobileIndicatorsBtn: document.getElementById('mobile-indicators-btn'),
  mobileTradeBtn: document.getElementById('mobile-trade-btn'),
  mobileToolsBtn: document.getElementById('mobile-tools-btn'),

  sheetBackdrop: document.getElementById('sheet-backdrop'),
  sheetTitle: document.getElementById('sheet-title'),
  sheetBody: document.getElementById('sheet-body'),
  sheetClose: document.getElementById('sheet-close'),

  authScreen: document.getElementById('auth-screen'),
  authForm: document.getElementById('auth-form'),
  authPasscode: document.getElementById('auth-passcode'),
  authError: document.getElementById('auth-error'),
};

// ---- State Helpers ----

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLayoutCount(layoutId = appState.layout) {
  return LAYOUTS.find((l) => l.id === layoutId)?.count || 1;
}

function getActivePane() {
  return mountedPanes[appState.activeChartIndex] || mountedPanes[0] || null;
}

function getActiveConfig() {
  return appState.charts[appState.activeChartIndex] || appState.charts[0];
}

function getSyncedSnapshot() {
  return {
    theme: appState.theme,
    layout: appState.layout,
    activeChartIndex: appState.activeChartIndex,
    layoutSync: appState.layoutSync,
    magnet: appState.magnet,
    charts: appState.charts,
    drawings: appState.drawings,
    alerts: appState.alerts,
    alertLog: appState.alertLog,
    paper: appState.paper,
    favorites: appState.favorites,
  };
}

function persistState(patch) {
  if (patch.drawings) {
    appState.drawings = { ...appState.drawings, ...patch.drawings };
  }
  if (patch.layoutSync) {
    appState.layoutSync = { ...appState.layoutSync, ...patch.layoutSync };
  }
  if (patch.paper) {
    appState.paper = { ...appState.paper, ...patch.paper };
  }
  for (const [k, v] of Object.entries(patch)) {
    if (k !== 'drawings' && k !== 'layoutSync' && k !== 'paper') appState[k] = v;
  }
  syncClient?.queueSave(patch, getSyncedSnapshot());
}

function normalizeIncomingState(raw) {
  if (!raw || typeof raw !== 'object') return;
  if (raw.theme) appState.theme = raw.theme;
  if (raw.layout && LAYOUTS.some((l) => l.id === raw.layout)) appState.layout = raw.layout;
  if (raw.layoutSync) appState.layoutSync = { ...appState.layoutSync, ...raw.layoutSync };
  if (raw.magnet !== undefined) appState.magnet = Boolean(raw.magnet);
  if (Array.isArray(raw.favorites)) appState.favorites = raw.favorites;
  if (raw.drawings && typeof raw.drawings === 'object') appState.drawings = raw.drawings;
  if (Array.isArray(raw.alerts)) appState.alerts = raw.alerts;
  if (Array.isArray(raw.alertLog)) appState.alertLog = raw.alertLog;
  if (raw.paper && typeof raw.paper === 'object') {
    appState.paper = {
      ...defaultPaperState(),
      ...raw.paper,
      positions: Array.isArray(raw.paper.positions) ? raw.paper.positions : [],
      orders: Array.isArray(raw.paper.orders) ? raw.paper.orders : [],
      history: Array.isArray(raw.paper.history) ? raw.paper.history : [],
    };
  }

  if (Array.isArray(raw.charts) && raw.charts.length > 0) {
    appState.charts = DEFAULT_CHARTS.map((def, i) => ({
      ...structuredClone(def),
      ...(raw.charts[i] || {}),
      indicators: Array.isArray(raw.charts[i]?.indicators)
        ? raw.charts[i].indicators
        : structuredClone(def.indicators),
    }));
  } else if (raw.symbol) {
    // Migrate v1 cached state
    appState.charts[0].symbol = raw.symbol;
    if (raw.interval) appState.charts[0].interval = raw.interval;
    if (raw.chartType) appState.charts[0].chartType = raw.chartType;
    if (raw.showVolume !== undefined) appState.charts[0].showVolume = raw.showVolume;
    if (raw.priceScaleMode) appState.charts[0].priceScaleMode = raw.priceScaleMode;
    if (Array.isArray(raw.indicators)) appState.charts[0].indicators = raw.indicators;
  }

  const maxIdx = getLayoutCount(appState.layout) - 1;
  appState.activeChartIndex = Math.max(0, Math.min(maxIdx, Number(raw.activeChartIndex) || 0));
}

function updateSyncBadge(status) {
  dom.syncDot.className = `sync-dot ${status}`;
  const labels = {
    synced: 'Synced',
    saving: 'Saving…',
    syncing: 'Syncing…',
    reconnecting: 'Reconnecting',
    offline: 'Offline',
  };
  dom.syncText.textContent = labels[status] || 'Synced';
}

function updateStreamBadge(mode, meta) {
  dom.streamBadge.classList.toggle('is-live', mode === 'live');
  dom.streamBadge.classList.toggle('is-replay', mode === 'replay');
  if (mode === 'replay') {
    dom.streamLabel.textContent = 'Replay';
  } else if (mode === 'live') {
    dom.streamLabel.textContent = 'Live';
  } else if (mode === 'connecting' || mode === 'reconnecting') {
    dom.streamLabel.textContent = 'Sync…';
  } else {
    dom.streamLabel.textContent = meta?.provider === 'Binance' ? 'Live' : 'Delayed';
  }
}

// ---- Price Lookup, Toasts, Chart Price Lines, Alerts & Paper Trading ----

function getLatestPriceForSymbol(symbol) {
  const sym = String(symbol || '').toUpperCase();
  for (const p of mountedPanes) {
    if (appState.charts[p.index]?.symbol.toUpperCase() === sym && Number.isFinite(p.livePrice)) {
      return p.livePrice;
    }
  }
  const q = appState.quotes.get(sym);
  if (q && Number.isFinite(q.price)) return q.price;
  return null;
}

function showToast({ title, message, kind = 'alert', symbol = null }) {
  const el = document.createElement('div');
  el.className = `toast is-${kind}`;
  el.innerHTML = `
    <div class="toast-body">
      <span class="toast-title">${escapeHtml(title)}</span>
      <span class="toast-msg mono">${escapeHtml(message)}</span>
    </div>
    <button class="chip-btn" type="button" aria-label="Dismiss">✕</button>
  `;
  const dismiss = () => el.remove();
  el.querySelector('.chip-btn').addEventListener('click', dismiss);
  if (symbol) {
    el.querySelector('.toast-body').addEventListener('click', () => {
      selectSymbol(symbol);
      dismiss();
    });
  }
  dom.toastStack.appendChild(el);
  setTimeout(dismiss, 7500);
}

function syncPanePriceLines(pane) {
  if (!pane?.engine) return;
  const sym = appState.charts[pane.index]?.symbol.toUpperCase();
  if (!sym) return;
  const lines = [];

  for (const al of appState.alerts || []) {
    if (!al.active || al.symbol.toUpperCase() !== sym) continue;
    lines.push({
      price: al.price,
      color: '#f59e0b',
      lineWidth: 1,
      lineStyle: 'dashed',
      title: `Alert ${conditionLabel(al.condition)}`,
    });
  }

  for (const pos of appState.paper?.positions || []) {
    if (pos.symbol.toUpperCase() !== sym) continue;
    const isLong = pos.side === 'long';
    lines.push({
      price: pos.entryPrice,
      color: isLong ? '#26a69a' : '#ef5350',
      lineWidth: 2,
      lineStyle: 'solid',
      title: `${isLong ? 'LONG' : 'SHORT'} ×${pos.qty}`,
    });
    if (pos.tp) {
      lines.push({ price: pos.tp, color: '#26a69a', lineWidth: 1, lineStyle: 'dashed', title: 'TP' });
    }
    if (pos.sl) {
      lines.push({ price: pos.sl, color: '#ef5350', lineWidth: 1, lineStyle: 'dashed', title: 'SL' });
    }
  }

  for (const ord of appState.paper?.orders || []) {
    if (ord.symbol.toUpperCase() !== sym) continue;
    lines.push({
      price: ord.triggerPrice,
      color: '#38bdf8',
      lineWidth: 1,
      lineStyle: 'dotted',
      title: `${ord.type.toUpperCase()} ${ord.side.toUpperCase()} ×${ord.qty}`,
    });
  }

  pane.engine.setPriceLines(lines);
}

function syncAllPanePriceLines() {
  for (const pane of mountedPanes) syncPanePriceLines(pane);
}

function updateAlertAndTradeBadges() {
  const armedCount = (appState.alerts || []).filter((a) => a.active).length;
  const posCount = (appState.paper?.positions || []).length;

  dom.alertsBadge.textContent = String(armedCount);
  dom.alertsBadge.classList.toggle('hidden', armedCount === 0);

  dom.sideAlertsCount.textContent = String(armedCount);
  dom.sideAlertsCount.classList.toggle('hidden', armedCount === 0);

  dom.sidePosCount.textContent = String(posCount);
  dom.sidePosCount.classList.toggle('hidden', posCount === 0);

  dom.mobilePosCount.textContent = String(posCount);
  dom.mobilePosCount.classList.toggle('hidden', posCount === 0);
}

function setSidebarMode(mode) {
  appState.sidebarMode = mode;
  // Ensure desktop sidebar is expanded when user clicks Alerts or Trade
  if (dom.marketsSidebar.classList.contains('collapsed')) {
    dom.marketsSidebar.classList.remove('collapsed');
    dom.sidebarToggleBtn.classList.add('active');
    requestAnimationFrame(() => mountedPanes.forEach((p) => p.engine.handleResize()));
  }

  document.querySelectorAll('.sidebar-mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.sideMode === mode);
  });
  dom.sidePanelMarkets.classList.toggle('hidden', mode !== 'markets');
  dom.sidePanelAlerts.classList.toggle('hidden', mode !== 'alerts');
  dom.sidePanelTrade.classList.toggle('hidden', mode !== 'trade');

  if (mode === 'alerts') renderAlertsUI();
  if (mode === 'trade') renderTradeUI();
}

function buildAlertsContext() {
  const pane = getActivePane();
  const cfg = getActiveConfig();
  return {
    activeSymbol: cfg.symbol.toUpperCase(),
    activePrice: pane?.livePrice ?? pane?.meta?.price ?? getLatestPriceForSymbol(cfg.symbol),
    alerts: appState.alerts,
    alertLog: appState.alertLog,
    prefillPrice: appState.alertPrefillPrice,
    onCreateAlert: (opts) => {
      appState.alertPrefillPrice = null;
      const al = createAlertObj(opts);
      persistState({ alerts: [al, ...appState.alerts] });
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderAlertsUI();
      showToast({
        title: 'Alert Armed',
        message: `${al.symbol} ${conditionLabel(al.condition)} ${formatPrice(al.price, inferPriceFormat(al.symbol, al.price).precision)}`,
        kind: 'alert',
      });
    },
    onToggleAlert: (id) => {
      const next = appState.alerts.map((a) => (a.id === id ? { ...a, active: !a.active } : a));
      persistState({ alerts: next });
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderAlertsUI();
    },
    onDeleteAlert: (id) => {
      const next = appState.alerts.filter((a) => a.id !== id);
      persistState({ alerts: next });
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderAlertsUI();
    },
    onClearLog: () => {
      persistState({ alertLog: [] });
      renderAlertsUI();
    },
    onSelectSymbol: (sym) => selectSymbol(sym),
  };
}

function renderAlertsUI() {
  const ctx = buildAlertsContext();
  if (appState.sidebarMode === 'alerts') {
    renderAlertsPanel(dom.sidePanelAlerts, ctx);
  }
  if (appState.activeSheet === 'alerts') {
    renderAlertsPanel(dom.sheetBody, ctx);
  }
}

function openAlertsSurface(prefillPrice = null) {
  appState.alertPrefillPrice = prefillPrice;
  if (window.innerWidth >= 960) {
    setSidebarMode('alerts');
  } else {
    openSheet(`Price Alerts · ${getActiveConfig().symbol}`, 'alerts');
    renderAlertsUI();
  }
}

function buildTradeContext() {
  const pane = getActivePane();
  const cfg = getActiveConfig();
  return {
    activeSymbol: cfg.symbol.toUpperCase(),
    activePrice: pane?.livePrice ?? pane?.meta?.price ?? getLatestPriceForSymbol(cfg.symbol),
    isReplay: Boolean(pane?.engine?.replay),
    paper: appState.paper,
    priceLookup: getLatestPriceForSymbol,
    onPlaceOrder: (opts) => {
      const res = placePaperOrder(appState.paper, opts);
      persistState({ paper: res.paper });
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderTradeUI();
      if (res.filled) {
        showToast({
          title: `Opened ${res.filled.side.toUpperCase()} ${res.filled.symbol}`,
          message: `Qty ${res.filled.qty} @ ${formatPrice(res.filled.entryPrice, inferPriceFormat(res.filled.symbol, res.filled.entryPrice).precision)}`,
          kind: 'trade',
        });
      } else if (res.order) {
        showToast({
          title: `Placed ${res.order.type.toUpperCase()} Order`,
          message: `${res.order.side.toUpperCase()} ${res.order.qty} ${res.order.symbol} @ ${res.order.triggerPrice}`,
          kind: 'trade',
        });
      }
    },
    onClosePosition: (posId) => {
      const pos = (appState.paper.positions || []).find((p) => p.id === posId);
      if (!pos) return;
      const mark = getLatestPriceForSymbol(pos.symbol) ?? pos.entryPrice;
      const res = closePaperPosition(appState.paper, posId, mark, 'Manual');
      if (!res) return;
      persistState({ paper: res.paper });
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderTradeUI();
      const sign = res.trade.pnl >= 0 ? '+' : '';
      showToast({
        title: `Closed ${res.trade.symbol}`,
        message: `Realized ${sign}$${res.trade.pnl.toFixed(2)} (${sign}${res.trade.pnlPct.toFixed(2)}%)`,
        kind: 'trade',
      });
    },
    onCancelOrder: (orderId) => {
      const next = cancelPaperOrder(appState.paper, orderId);
      if (!next) return;
      persistState({ paper: next });
      syncAllPanePriceLines();
      renderTradeUI();
    },
    onResetAccount: () => {
      persistState({ paper: defaultPaperState() });
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderTradeUI();
      showToast({ title: 'Paper Account Reset', message: 'Virtual balance restored to $100,000.00', kind: 'trade' });
    },
    onSelectSymbol: (sym) => selectSymbol(sym),
    onRerender: () => renderTradeUI(),
  };
}

function renderTradeUI() {
  const ctx = buildTradeContext();
  if (appState.sidebarMode === 'trade') {
    renderTradePanel(dom.sidePanelTrade, ctx);
  }
  if (appState.activeSheet === 'trade') {
    renderTradePanel(dom.sheetBody, ctx);
  }
}

function openTradeSurface() {
  if (window.innerWidth >= 960) {
    setSidebarMode('trade');
  } else {
    openSheet(`Paper Trading · ${getActiveConfig().symbol}`, 'trade');
    renderTradeUI();
  }
}

function processMarketEvaluation(symbol, barOrPrice, { skipAlerts = false } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const bar = typeof barOrPrice === 'number' ? { close: barOrPrice, high: barOrPrice, low: barOrPrice } : barOrPrice;
  if (!sym || !bar || !Number.isFinite(Number(bar.close))) return;

  // 1. Evaluate Price Alerts (skip during historical Bar Replay playback)
  if (!skipAlerts && appState.alerts.length) {
    const res = evaluateAlertsForPrice(appState.alerts, sym, bar.close);
    if (res) {
      const nextLog = [...res.triggered, ...appState.alertLog].slice(0, 80);
      persistState({ alerts: res.alerts, alertLog: nextLog });
      playAlertChime();
      for (const entry of res.triggered) {
        showToast({ title: `Price Alert · ${entry.symbol}`, message: entry.summary, kind: 'alert', symbol: entry.symbol });
        sendBrowserNotification(`PulseCharts Alert: ${entry.symbol}`, entry.summary);
      }
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderAlertsUI();
    }
  }

  // 2. Evaluate Paper Trading Limit/Stop Orders & SL/TP
  if ((appState.paper.orders || []).length || (appState.paper.positions || []).length) {
    const pRes = evaluatePaperBar(appState.paper, sym, bar);
    if (pRes) {
      persistState({ paper: pRes.paper });
      playAlertChime();
      for (const ev of pRes.events) {
        showToast({ title: 'Paper Execution', message: ev.message, kind: 'trade', symbol: ev.symbol });
      }
      syncAllPanePriceLines();
      updateAlertAndTradeBadges();
      renderTradeUI();
      return;
    }
  }

  // Throttled live P&L refresh while viewing Trade panel (never interrupt typing in an input)
  const now = Date.now();
  const activeTag = document.activeElement?.tagName;
  if (
    now - lastTradeUiRender > 1200 &&
    activeTag !== 'INPUT' &&
    activeTag !== 'SELECT' &&
    (appState.sidebarMode === 'trade' || appState.activeSheet === 'trade') &&
    (appState.paper.positions || []).length > 0
  ) {
    lastTradeUiRender = now;
    renderTradeUI();
  }
}

function updateHeaderForActivePane() {
  const pane = getActivePane();
  const cfg = getActiveConfig();
  if (!cfg) return;

  dom.headerSymbol.textContent = pane?.meta?.symbol || cfg.symbol;
  dom.headerExchange.textContent = pane?.meta?.exchange || pane?.meta?.provider || '';
  dom.headerName.textContent = pane?.meta?.name || cfg.symbol;

  if (pane?.meta) {
    const price = pane.livePrice ?? pane.meta.price;
    const prev = pane.meta.prevClose;
    const precision = inferPriceFormat(cfg.symbol, price).precision;
    dom.headerPrice.textContent = formatPrice(price, precision);
    if (prev != null && prev !== 0 && Number.isFinite(price)) {
      const diff = price - prev;
      const pct = (diff / prev) * 100;
      dom.headerChange.textContent = `${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      dom.headerChange.classList.toggle('up', diff >= 0);
      dom.headerChange.classList.toggle('down', diff < 0);
    } else {
      dom.headerChange.textContent = '—';
      dom.headerChange.classList.remove('up', 'down');
    }
    document.title = `${cfg.symbol} ${formatPrice(price, precision)} · PulseCharts`;
    updateStreamBadge(pane.streamMode || 'polling', pane.meta);
  } else {
    dom.headerPrice.textContent = '—';
    dom.headerChange.textContent = '—';
    dom.headerChange.classList.remove('up', 'down');
  }

  renderIntervalButtons();
  renderToolbarStates();
  renderDrawControls();
  renderFloatingDrawBar();
  renderReplayBar();
  updateAlertAndTradeBadges();
  renderSidebarMarketList();
}

function updatePaneMiniHeader(pane) {
  const cfg = appState.charts[pane.index];
  if (!cfg) return;
  pane.miniSymEl.textContent = pane.meta?.symbol || cfg.symbol;
  pane.miniIvEl.textContent = INTERVALS.find((i) => i.id === cfg.interval)?.label || cfg.interval;
  if (pane.meta) {
    const price = pane.livePrice ?? pane.meta.price;
    const prev = pane.meta.prevClose;
    const precision = inferPriceFormat(cfg.symbol, price).precision;
    pane.miniPriceEl.textContent = formatPrice(price, precision);
    if (prev != null && prev !== 0 && Number.isFinite(price)) {
      const diff = price - prev;
      const pct = (diff / prev) * 100;
      pane.miniPctEl.textContent = `${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      pane.miniPctEl.className = `cell-mini-pct mono ${diff >= 0 ? 'up' : 'down'}`;
    } else {
      pane.miniPctEl.textContent = '';
    }
  }
}

// ---- Multi-Chart Layout Mounting ----

function disposeMountedPanes() {
  for (const pane of mountedPanes) {
    clearInterval(pane.pollTimer);
    pane.drawings?.dispose();
    pane.engine?.dispose();
  }
  mountedPanes = [];
  dom.chartsGrid.innerHTML = '';
}

function buildChartCellDom(index) {
  const cell = document.createElement('div');
  cell.className = `chart-cell ${index === appState.activeChartIndex ? 'is-active' : ''}`;
  cell.dataset.index = String(index);
  cell.innerHTML = `
    <div class="cell-mini-bar">
      <div class="cell-mini-left">
        <span class="cell-badge-num">${index + 1}</span>
        <span class="cell-mini-sym"></span>
        <span class="cell-mini-iv"></span>
      </div>
      <div class="cell-mini-right">
        <span class="cell-mini-price mono"></span>
        <span class="cell-mini-pct mono"></span>
      </div>
    </div>
    <div class="chart-stage">
      <div class="chart-hud" aria-live="off">
        <div class="ohlc-bar mono">
          <span class="ohlc-item"><span class="ohlc-k">O</span><span class="ohlc-o-val">—</span></span>
          <span class="ohlc-item"><span class="ohlc-k">H</span><span class="ohlc-h-val">—</span></span>
          <span class="ohlc-item"><span class="ohlc-k">L</span><span class="ohlc-l-val">—</span></span>
          <span class="ohlc-item"><span class="ohlc-k">C</span><span class="ohlc-c-val">—</span></span>
          <span class="ohlc-item"><span class="ohlc-k">V</span><span class="ohlc-v-val">—</span></span>
        </div>
        <div class="overlay-legend"></div>
      </div>
      <div class="main-chart"></div>
      <div class="subpanes-container"></div>
      <div class="chart-overlay loading-overlay hidden" role="status">
        <div class="spinner"></div>
        <span class="loading-text">Loading market data…</span>
      </div>
      <div class="chart-overlay error-overlay hidden" role="alert">
        <p class="error-message">Unable to load chart data.</p>
        <button class="primary-btn retry-btn" type="button">Retry</button>
      </div>
    </div>
  `;
  return cell;
}

function mountLayout(layoutId = appState.layout) {
  disposeMountedPanes();
  const count = getLayoutCount(layoutId);
  dom.chartsGrid.setAttribute('data-layout', layoutId);
  if (appState.activeChartIndex >= count) appState.activeChartIndex = 0;

  for (let i = 0; i < count; i++) {
    const cfg = appState.charts[i];
    const cellEl = buildChartCellDom(i);
    dom.chartsGrid.appendChild(cellEl);

    const pane = {
      index: i,
      cellEl,
      miniSymEl: cellEl.querySelector('.cell-mini-sym'),
      miniIvEl: cellEl.querySelector('.cell-mini-iv'),
      miniPriceEl: cellEl.querySelector('.cell-mini-price'),
      miniPctEl: cellEl.querySelector('.cell-mini-pct'),
      ohlcBar: cellEl.querySelector('.ohlc-bar'),
      ohlcO: cellEl.querySelector('.ohlc-o-val'),
      ohlcH: cellEl.querySelector('.ohlc-h-val'),
      ohlcL: cellEl.querySelector('.ohlc-l-val'),
      ohlcC: cellEl.querySelector('.ohlc-c-val'),
      ohlcV: cellEl.querySelector('.ohlc-v-val'),
      overlayLegend: cellEl.querySelector('.overlay-legend'),
      mainChartEl: cellEl.querySelector('.main-chart'),
      subpanesEl: cellEl.querySelector('.subpanes-container'),
      loadingEl: cellEl.querySelector('.loading-overlay'),
      loadingText: cellEl.querySelector('.loading-text'),
      errorEl: cellEl.querySelector('.error-overlay'),
      errorText: cellEl.querySelector('.error-message'),
      meta: null,
      livePrice: null,
      streamMode: 'polling',
      loadSeq: 0,
      lastOverlayValues: {},
      pollTimer: null,
      replayPicking: false,
      engine: null,
      drawings: null,
    };

    cellEl.addEventListener('pointerdown', () => {
      if (appState.activeChartIndex !== i) {
        setActiveChart(i);
      }
    }, true);

    cellEl.querySelector('.retry-btn').addEventListener('click', () => loadPaneMarket(pane));

    pane.engine = new ChartEngine({
      mainContainer: pane.mainChartEl,
      subpanesContainer: pane.subpanesEl,
      onCrosshair: (payload) => handlePaneCrosshair(pane, payload),
      onLiveTick: (bar) => {
        pane.livePrice = bar.close;
        updatePaneMiniHeader(pane);
        if (pane.index === appState.activeChartIndex) {
          updateHeaderForActivePane();
        }
        const sym = appState.charts[pane.index]?.symbol;
        if (sym) {
          processMarketEvaluation(sym, bar, { skipAlerts: Boolean(pane.engine.replay) });
        }
      },
      onStreamState: (mode) => {
        pane.streamMode = mode;
        if (pane.index === appState.activeChartIndex) {
          updateStreamBadge(mode, pane.meta);
        }
      },
      onEditIndicator: (indId) => {
        setActiveChart(pane.index);
        openEditIndicatorSheet(indId);
      },
      onToggleIndicator: (indId) => {
        setActiveChart(pane.index);
        toggleIndicator(indId);
      },
      onRemoveIndicator: (indId) => {
        setActiveChart(pane.index);
        removeIndicator(indId);
      },
      onMainSeriesReady: (series) => {
        pane.drawings?.attachToSeries(series);
      },
      onReplayChange: () => {
        if (pane.index === appState.activeChartIndex) {
          renderReplayBar();
          renderToolbarStates();
        }
      },
    });

    pane.drawings = new DrawingsController(pane.engine, {
      onDrawingsChange: (items) => {
        const sym = appState.charts[pane.index].symbol.toUpperCase();
        persistState({ drawings: { [sym]: items } });
        // Mirror drawings to any sibling chart showing the same symbol
        for (const other of mountedPanes) {
          if (other !== pane && appState.charts[other.index].symbol.toUpperCase() === sym) {
            other.drawings.setItems(items);
          }
        }
      },
      onSelectionChange: () => {
        if (pane.index === appState.activeChartIndex) {
          renderFloatingDrawBar();
        }
      },
      onToolChange: () => {
        if (pane.index === appState.activeChartIndex) {
          renderDrawControls();
          renderFloatingDrawBar();
        }
      },
      onPickReplayBar: (time) => {
        pane.replayPicking = false;
        pane.drawings.setReplayPickMode(false);
        pane.engine.startReplayByTime(time);
        renderReplayBar();
        renderToolbarStates();
      },
    });

    pane.drawings.setMagnet(appState.magnet);
    pane.drawings.setItems(appState.drawings[cfg.symbol.toUpperCase()] || []);

    pane.engine.setTheme(appState.theme);
    pane.engine.setChartType(cfg.chartType);
    pane.engine.setShowVolume(cfg.showVolume);
    pane.engine.setPriceScaleMode(cfg.priceScaleMode);
    pane.engine.setIndicators(cfg.indicators);

    updatePaneMiniHeader(pane);
    mountedPanes.push(pane);
  }

  updateHeaderForActivePane();
  Promise.all(mountedPanes.map((pane) => loadPaneMarket(pane)));
}

function setActiveChart(index, { syncSave = false } = {}) {
  const maxIdx = mountedPanes.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, index));
  const prevPane = getActivePane();
  if (prevPane && prevPane.index !== clamped) {
    // Disarm active drawing tool on previous pane cleanly
    if (prevPane.drawings.tool !== 'cursor') prevPane.drawings.setTool('cursor', { silent: true });
    prevPane.drawings.select(null);
  }

  appState.activeChartIndex = clamped;
  mountedPanes.forEach((p, idx) => {
    p.cellEl.classList.toggle('is-active', idx === clamped);
  });
  if (syncSave) persistState({ activeChartIndex: clamped });
  updateHeaderForActivePane();
}

function handlePaneCrosshair(pane, { candle, precision, overlayValues, fromPointer, rawTime }) {
  if (!candle) return;
  pane.ohlcO.textContent = formatPrice(candle.open, precision);
  pane.ohlcH.textContent = formatPrice(candle.high, precision);
  pane.ohlcL.textContent = formatPrice(candle.low, precision);
  pane.ohlcC.textContent = formatPrice(candle.close, precision);
  pane.ohlcV.textContent = formatCompactVolume(candle.volume);
  const up = candle.close >= candle.open;
  pane.ohlcBar.classList.toggle('up', up);
  pane.ohlcBar.classList.toggle('down', !up);

  pane.lastOverlayValues = overlayValues || {};
  renderPaneOverlayLegend(pane);

  if (fromPointer && appState.layoutSync.crosshair && mountedPanes.length > 1) {
    for (const other of mountedPanes) {
      if (other !== pane) {
        other.engine.syncCrosshairAtTime(rawTime);
      }
    }
  }
}

function renderPaneOverlayLegend(pane) {
  const cfg = appState.charts[pane.index];
  const overlays = (cfg?.indicators || []).filter((ind) => INDICATOR_CATALOG[ind.type]?.category === 'overlay');
  if (!overlays.length) {
    pane.overlayLegend.innerHTML = '';
    return;
  }

  pane.overlayLegend.innerHTML = overlays
    .map((ind) => {
      const vals = pane.lastOverlayValues[ind.id];
      const valText =
        vals && vals.length
          ? vals.map((v) => formatPrice(v, pane.engine?.precision ?? 2)).join(' / ')
          : '';
      const hidden = ind.visible === false;
      return `
        <div class="ind-chip ${hidden ? 'dimmed' : ''}" data-id="${escapeHtml(ind.id)}">
          <span class="ind-dot" style="background:${escapeHtml(ind.color || '#38bdf8')}"></span>
          <span>${escapeHtml(formatIndicatorLabel(ind))}</span>
          ${valText ? `<span class="ind-val mono">${escapeHtml(valText)}</span>` : ''}
          <button class="chip-btn" data-act="toggle" title="${hidden ? 'Show' : 'Hide'}">${hidden ? '○' : '●'}</button>
          <button class="chip-btn" data-act="edit" title="Edit settings">⚙</button>
          <button class="chip-btn" data-act="remove" title="Remove">✕</button>
        </div>
      `;
    })
    .join('');

  pane.overlayLegend.querySelectorAll('.ind-chip').forEach((chip) => {
    const id = chip.dataset.id;
    chip.querySelector('[data-act="toggle"]').addEventListener('click', (e) => {
      e.stopPropagation();
      setActiveChart(pane.index);
      toggleIndicator(id);
    });
    chip.querySelector('[data-act="edit"]').addEventListener('click', (e) => {
      e.stopPropagation();
      setActiveChart(pane.index);
      openEditIndicatorSheet(id);
    });
    chip.querySelector('[data-act="remove"]').addEventListener('click', (e) => {
      e.stopPropagation();
      setActiveChart(pane.index);
      removeIndicator(id);
    });
  });
}

// ---- Market Data Loading per Pane ----

async function loadPaneMarket(pane, { silent = false } = {}) {
  const cfg = appState.charts[pane.index];
  if (!cfg) return;
  const seq = ++pane.loadSeq;

  pane.replayPicking = false;
  pane.drawings?.setReplayPickMode(false);

  if (!silent) {
    pane.errorEl.classList.add('hidden');
    pane.loadingText.textContent = `Loading ${cfg.symbol} (${cfg.interval})…`;
    pane.loadingEl.classList.remove('hidden');
  }

  try {
    const res = await fetch(
      `/api/candles?symbol=${encodeURIComponent(cfg.symbol)}&interval=${encodeURIComponent(cfg.interval)}`
    );
    if (res.status === 401) {
      showAuthScreen();
      return;
    }
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
    if (seq !== pane.loadSeq || !pane.engine.mainChart) return;

    pane.meta = { ...payload.meta, provider: payload.provider, live: payload.live };
    pane.livePrice = payload.meta.price;
    pane.streamMode = payload.stream ? 'connecting' : 'polling';

    pane.drawings.setItems(appState.drawings[cfg.symbol.toUpperCase()] || []);

    pane.engine.setMarketData({
      symbol: payload.meta.symbol,
      interval: cfg.interval,
      candles: payload.candles,
      stream: payload.stream,
    });
    syncPanePriceLines(pane);

    pane.loadingEl.classList.add('hidden');
    pane.errorEl.classList.add('hidden');
    updatePaneMiniHeader(pane);

    if (pane.index === appState.activeChartIndex) {
      updateHeaderForActivePane();
      if (appState.sidebarMode === 'alerts') renderAlertsUI();
      if (appState.sidebarMode === 'trade') renderTradeUI();
    }

    clearInterval(pane.pollTimer);
    if (!payload.stream) {
      pane.pollTimer = setInterval(() => {
        if (!document.hidden && !pane.engine.replay) refreshPaneQuote(pane);
      }, 15_000);
    }
  } catch (err) {
    if (seq !== pane.loadSeq) return;
    pane.loadingEl.classList.add('hidden');
    pane.errorText.textContent = err?.message || 'Failed to load market data.';
    pane.errorEl.classList.remove('hidden');
  }
}

async function refreshPaneQuote(pane) {
  const cfg = appState.charts[pane.index];
  if (!cfg) return;
  try {
    const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(cfg.symbol)}`);
    if (!res.ok) return;
    const { quotes } = await res.json();
    const q = quotes?.[0];
    if (!q) return;
    appState.quotes.set(q.symbol.toUpperCase(), q);
    pane.livePrice = q.price;
    if (pane.meta) pane.meta.prevClose = q.price - q.change;
    updatePaneMiniHeader(pane);
    if (pane.index === appState.activeChartIndex) updateHeaderForActivePane();
    processMarketEvaluation(cfg.symbol, q.price);
  } catch {
    // ignore transient failures
  }
}

function selectSymbol(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return;
  closeSheet();

  const targets = appState.layoutSync.symbol ? mountedPanes : [getActivePane()].filter(Boolean);
  let changed = false;
  for (const p of targets) {
    if (appState.charts[p.index].symbol !== sym) {
      appState.charts[p.index].symbol = sym;
      changed = true;
    }
  }
  if (!changed) return;
  persistState({ charts: appState.charts });
  for (const p of targets) loadPaneMarket(p);
  updateHeaderForActivePane();
}

function selectInterval(iv) {
  const targets = appState.layoutSync.interval ? mountedPanes : [getActivePane()].filter(Boolean);
  let changed = false;
  for (const p of targets) {
    if (appState.charts[p.index].interval !== iv) {
      appState.charts[p.index].interval = iv;
      changed = true;
    }
  }
  if (!changed) return;
  persistState({ charts: appState.charts });
  renderIntervalButtons();
  for (const p of targets) loadPaneMarket(p);
}

// ---- Toolbar, Drawing Rail & Replay Bar Rendering ----

function renderIntervalButtons() {
  const cfg = getActiveConfig();
  const makeHtml = () =>
    INTERVALS.map(
      (iv) =>
        `<button class="tf-btn ${cfg.interval === iv.id ? 'active' : ''}" data-iv="${iv.id}" type="button">${iv.label}</button>`
    ).join('');

  dom.desktopIntervals.innerHTML = makeHtml();
  dom.mobileIntervals.innerHTML = makeHtml();

  for (const container of [dom.desktopIntervals, dom.mobileIntervals]) {
    container.querySelectorAll('.tf-btn').forEach((btn) => {
      btn.addEventListener('click', () => selectInterval(btn.dataset.iv));
    });
  }
}

function renderToolbarStates() {
  const cfg = getActiveConfig();
  const pane = getActivePane();
  const styleObj = CHART_STYLES.find((s) => s.id === cfg.chartType) || CHART_STYLES[0];
  dom.desktopStyleLabel.textContent = styleObj.name;

  const activeCount = (cfg.indicators || []).filter((i) => i.visible !== false).length;
  dom.desktopIndCount.textContent = String(activeCount);
  dom.mobileIndCount.textContent = String(activeCount);

  dom.btnScaleLog.classList.toggle('active', cfg.priceScaleMode === 'log');
  dom.btnScalePct.classList.toggle('active', cfg.priceScaleMode === 'percentage');
  dom.mobileLogBtn.classList.toggle('active', cfg.priceScaleMode === 'log');

  const layoutObj = LAYOUTS.find((l) => l.id === appState.layout) || LAYOUTS[0];
  dom.desktopLayoutLabel.textContent = layoutObj.label;

  const isReplay = Boolean(pane?.engine?.replay || pane?.replayPicking);
  dom.desktopReplayBtn.classList.toggle('active', isReplay);
  dom.mobileDrawBtn.classList.toggle('active', appState.mobileDrawOpen || (pane?.drawings?.tool && pane.drawings.tool !== 'cursor'));
}

function renderDrawControls() {
  const pane = getActivePane();
  const activeTool = pane?.drawings?.tool || 'cursor';
  const sym = getActiveConfig().symbol.toUpperCase();
  const hasDrawings = (appState.drawings[sym] || []).length > 0;

  // Desktop left vertical rail
  dom.drawRail.innerHTML =
    DRAWING_TOOLS.map(
      (t) => `
      <button class="rail-btn ${activeTool === t.id ? 'active' : ''}" data-tool="${t.id}" type="button"
        title="${escapeHtml(t.label)}${t.key ? ` (${t.key})` : ''}" aria-label="${escapeHtml(t.label)}">
        ${TOOL_SVGS[t.id] || ''}
      </button>
    `
    ).join('') +
    `<span class="rail-sep"></span>
     <button class="rail-btn ${appState.magnet ? 'active' : ''}" data-act="magnet" type="button" title="Magnet snap to OHLC" aria-label="Magnet snap">${TOOL_SVGS.magnet}</button>
     <button class="rail-btn danger" data-act="clear" type="button" title="Clear drawings on ${escapeHtml(sym)}" aria-label="Clear drawings" ${hasDrawings ? '' : 'style="opacity:0.4"'}>${TOOL_SVGS.trash}</button>`;

  // Mobile horizontal inline draw strip
  dom.mobileDrawStrip.innerHTML =
    DRAWING_TOOLS.map(
      (t) => `
      <button class="mobile-draw-chip ${activeTool === t.id ? 'active' : ''}" data-tool="${t.id}" type="button">
        ${TOOL_SVGS[t.id] || ''}
        <span>${escapeHtml(t.id === 'ray' ? 'Ray' : t.id === 'hline' ? 'Level' : t.id === 'hray' ? 'H-Ray' : t.id === 'vline' ? 'V-Line' : t.id === 'rect' ? 'Zone' : t.id === 'fib' ? 'Fib' : t.label.split(' ')[0])}</span>
      </button>
    `
    ).join('') +
    `<button class="mobile-draw-chip ${appState.magnet ? 'active' : ''}" data-act="magnet" type="button">${TOOL_SVGS.magnet}<span>Snap</span></button>
     ${hasDrawings ? `<button class="mobile-draw-chip danger" data-act="clear" type="button">${TOOL_SVGS.trash}<span>Clear</span></button>` : ''}`;

  const wire = (container) => {
    container.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => activateDrawingTool(btn.dataset.tool));
    });
    container.querySelector('[data-act="magnet"]')?.addEventListener('click', toggleMagnet);
    container.querySelector('[data-act="clear"]')?.addEventListener('click', clearActiveDrawings);
  };
  wire(dom.drawRail);
  wire(dom.mobileDrawStrip);
}

function activateDrawingTool(toolId) {
  const pane = getActivePane();
  if (!pane) return;
  if (pane.replayPicking) {
    pane.replayPicking = false;
    pane.drawings.setReplayPickMode(false);
    renderReplayBar();
  }
  const next = pane.drawings.tool === toolId && toolId !== 'cursor' ? 'cursor' : toolId;
  pane.drawings.setTool(next);
  renderDrawControls();
  renderFloatingDrawBar();
  renderToolbarStates();
}

function toggleMagnet() {
  const next = !appState.magnet;
  persistState({ magnet: next });
  for (const p of mountedPanes) p.drawings.setMagnet(next);
  renderDrawControls();
  renderFloatingDrawBar();
}

function clearActiveDrawings() {
  const pane = getActivePane();
  if (!pane) return;
  pane.drawings.clearAll();
  renderDrawControls();
  renderFloatingDrawBar();
}

function renderFloatingDrawBar() {
  const pane = getActivePane();
  if (!pane) {
    dom.floatingDrawBar.classList.add('hidden');
    return;
  }

  const tool = pane.drawings.tool;
  const selected = pane.drawings.getSelected();

  if (tool !== 'cursor') {
    dom.floatingDrawBar.classList.remove('hidden');
    dom.floatingDrawBar.innerHTML = `
      <span class="draw-bar-label">${escapeHtml(pane.drawings.getStatusHint())}</span>
      <button id="fdb-magnet" class="mini-pill-btn ${appState.magnet ? 'active' : ''}" type="button">Magnet ${appState.magnet ? 'On' : 'Off'}</button>
      <button id="fdb-done" class="mini-pill-btn" type="button">Done</button>
    `;
    document.getElementById('fdb-magnet').addEventListener('click', toggleMagnet);
    document.getElementById('fdb-done').addEventListener('click', () => activateDrawingTool('cursor'));
    return;
  }

  if (selected) {
    const toolMeta = DRAWING_TOOLS.find((t) => t.id === selected.type);
    const isHorizontal = selected.type === 'hline' || selected.type === 'hray';
    dom.floatingDrawBar.classList.remove('hidden');
    dom.floatingDrawBar.innerHTML = `
      <span class="draw-bar-label">${escapeHtml(toolMeta?.label || 'Drawing')}</span>
      ${DRAWING_COLORS.map(
        (c) => `<button class="mini-swatch ${selected.color === c ? 'active' : ''}" data-dcolor="${c}" style="background:${c}" type="button" aria-label="Color ${c}"></button>`
      ).join('')}
      ${[1, 2, 3]
        .map(
          (w) => `<button class="mini-pill-btn ${(selected.width || 2) === w ? 'active' : ''}" data-dwidth="${w}" type="button">${w}px</button>`
        )
        .join('')}
      ${isHorizontal ? '<button id="fdb-alert" class="mini-pill-btn active" type="button">🔔 Alert</button>' : ''}
      <button id="fdb-clone" class="mini-pill-btn" type="button">Clone</button>
      <button id="fdb-del" class="mini-pill-btn danger" type="button">Delete</button>
    `;
    dom.floatingDrawBar.querySelectorAll('[data-dcolor]').forEach((btn) => {
      btn.addEventListener('click', () => pane.drawings.updateSelected({ color: btn.dataset.dcolor }));
    });
    dom.floatingDrawBar.querySelectorAll('[data-dwidth]').forEach((btn) => {
      btn.addEventListener('click', () => pane.drawings.updateSelected({ width: Number(btn.dataset.dwidth) }));
    });
    document.getElementById('fdb-alert')?.addEventListener('click', () => {
      const targetPrice = selected.points?.[0]?.price;
      if (Number.isFinite(targetPrice)) openAlertsSurface(targetPrice);
    });
    document.getElementById('fdb-clone').addEventListener('click', () => pane.drawings.cloneSelected());
    document.getElementById('fdb-del').addEventListener('click', () => {
      pane.drawings.deleteSelected();
      renderDrawControls();
    });
    return;
  }

  dom.floatingDrawBar.classList.add('hidden');
}

// ---- Bar Replay Controls ----

function toggleReplayMode() {
  const pane = getActivePane();
  if (!pane) return;

  if (pane.engine.replay) {
    pane.engine.exitReplay();
    renderReplayBar();
    renderToolbarStates();
    return;
  }

  if (pane.replayPicking) {
    pane.replayPicking = false;
    pane.drawings.setReplayPickMode(false);
    renderReplayBar();
    renderToolbarStates();
    return;
  }

  pane.replayPicking = true;
  pane.drawings.setReplayPickMode(true);
  renderDrawControls();
  renderFloatingDrawBar();
  renderReplayBar();
  renderToolbarStates();
}

function formatReplayTimestamp(ts) {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderReplayBar() {
  const pane = getActivePane();
  if (!pane) {
    dom.replayBar.classList.add('hidden');
    return;
  }

  if (pane.replayPicking) {
    dom.replayBar.classList.remove('hidden');
    dom.replayBar.innerHTML = `
      <span class="replay-tag">REPLAY</span>
      <span class="replay-meta">Tap any candle to slice history</span>
      <button id="rb-quick-50" class="replay-btn play" type="button">50 Bars Back</button>
      <button id="rb-cancel" class="replay-btn exit" type="button">Cancel</button>
    `;
    document.getElementById('rb-quick-50').addEventListener('click', () => {
      pane.replayPicking = false;
      pane.drawings.setReplayPickMode(false);
      const startIdx = Math.max(5, pane.engine.fullCandles.length - 50);
      pane.engine.startReplayAt(startIdx);
      renderReplayBar();
      renderToolbarStates();
    });
    document.getElementById('rb-cancel').addEventListener('click', toggleReplayMode);
    return;
  }

  const r = pane.engine.getReplayState();
  if (!r) {
    dom.replayBar.classList.add('hidden');
    return;
  }

  dom.replayBar.classList.remove('hidden');
  dom.replayBar.innerHTML = `
    <span class="replay-tag">REPLAY</span>
    <button id="rb-back" class="replay-btn" type="button" title="Step back (Shift+←)">⏮</button>
    <button id="rb-play" class="replay-btn play" type="button" title="Play / Pause (Shift+Space)">${r.playing ? '⏸' : '▶'}</button>
    <button id="rb-next" class="replay-btn" type="button" title="Step forward (Shift+→)">⏭</button>
    <select id="rb-speed" class="replay-speed-select" aria-label="Replay speed">
      ${[1, 2, 5, 10, 25].map((s) => `<option value="${s}" ${r.speed === s ? 'selected' : ''}>${s}×</option>`).join('')}
    </select>
    <span class="replay-meta mono">${r.index + 1}/${r.total}${r.time ? ` · ${escapeHtml(formatReplayTimestamp(r.time))}` : ''}</span>
    <button id="rb-exit" class="replay-btn exit" type="button">Exit</button>
  `;

  document.getElementById('rb-back').addEventListener('click', () => pane.engine.stepReplay(-1));
  document.getElementById('rb-play').addEventListener('click', () => pane.engine.toggleReplayPlay());
  document.getElementById('rb-next').addEventListener('click', () => pane.engine.stepReplay(1));
  document.getElementById('rb-speed').addEventListener('change', (e) => pane.engine.setReplaySpeed(Number(e.target.value)));
  document.getElementById('rb-exit').addEventListener('click', () => pane.engine.exitReplay());
}

// ---- Indicator Mutations (Act on Active Chart) ----

function applyIndicatorsChange(nextList) {
  const pane = getActivePane();
  if (!pane) return;
  appState.charts[pane.index].indicators = nextList;
  persistState({ charts: appState.charts });
  pane.engine.setIndicators(nextList);
  renderToolbarStates();
  renderPaneOverlayLegend(pane);
}

function addIndicator(type) {
  const meta = INDICATOR_CATALOG[type];
  const cfg = getActiveConfig();
  if (!meta || !cfg) return;
  const usedColors = new Set(cfg.indicators.map((i) => i.color));
  const color = usedColors.has(meta.defaultColor)
    ? COLOR_PALETTE.find((c) => !usedColors.has(c)) || meta.defaultColor
    : meta.defaultColor;

  applyIndicatorsChange([
    ...cfg.indicators,
    {
      id: `${type}-${Date.now().toString(36)}`,
      type,
      visible: true,
      params: { ...meta.defaultParams },
      color,
    },
  ]);
}

function toggleIndicator(id) {
  const cfg = getActiveConfig();
  applyIndicatorsChange(
    cfg.indicators.map((ind) => (ind.id === id ? { ...ind, visible: ind.visible === false ? true : false } : ind))
  );
}

function removeIndicator(id) {
  const cfg = getActiveConfig();
  applyIndicatorsChange(cfg.indicators.filter((ind) => ind.id !== id));
}

function updateIndicator(id, params, color) {
  const cfg = getActiveConfig();
  applyIndicatorsChange(
    cfg.indicators.map((ind) => (ind.id === id ? { ...ind, params: { ...ind.params, ...params }, color } : ind))
  );
}

// ---- Watchlist & Quotes ----

async function loadMarketsCatalog() {
  try {
    const res = await fetch('/api/markets');
    if (!res.ok) return;
    const { markets } = await res.json();
    appState.markets = markets || [];
    renderSidebarTabs();
    renderSidebarMarketList();
    pollVisibleQuotes();
  } catch {
    // ignore
  }
}

function getFilteredMarkets(tab, filterText = '') {
  const q = filterText.trim().toLowerCase();
  let list = [];
  if (tab === 'favorites') {
    const map = new Map(appState.markets.map((m) => [m.symbol.toUpperCase(), m]));
    list = appState.favorites.map((sym) => {
      const upper = sym.toUpperCase();
      return (
        map.get(upper) || {
          symbol: upper,
          name: appState.quotes.get(upper)?.name || upper,
          exchange: appState.quotes.get(upper)?.exchange || '',
          category: 'custom',
        }
      );
    });
  } else {
    list = appState.markets.filter((m) => m.category === tab);
  }
  if (!q) return list;
  return list.filter((m) => m.symbol.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q));
}

async function pollVisibleQuotes(explicitSymbols = null) {
  const extraSymbols = [
    ...(appState.alerts || []).filter((a) => a.active).map((a) => a.symbol),
    ...(appState.paper?.positions || []).map((p) => p.symbol),
    ...(appState.paper?.orders || []).map((o) => o.symbol),
  ];
  const baseSymbols =
    explicitSymbols ||
    getFilteredMarkets(appState.sidebarTab, appState.sidebarFilter)
      .slice(0, 16)
      .map((m) => m.symbol);
  const symbols = [...new Set([...baseSymbols, ...extraSymbols])].slice(0, 28);
  if (!symbols.length) return;
  try {
    const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(symbols.join(','))}`);
    if (!res.ok) return;
    const { quotes } = await res.json();
    for (const q of quotes || []) {
      appState.quotes.set(q.symbol.toUpperCase(), q);
      processMarketEvaluation(q.symbol, q.price);
    }
    renderSidebarMarketList();
    if (appState.activeSheet === 'markets') updateSheetQuotePrices();
  } catch {
    // ignore
  }
}

function toggleFavorite(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  const exists = appState.favorites.includes(sym);
  const next = exists ? appState.favorites.filter((s) => s !== sym) : [sym, ...appState.favorites];
  persistState({ favorites: next });
  renderSidebarMarketList();
  if (appState.activeSheet === 'markets') refreshActiveMarketsSheet();
}

function renderSidebarTabs() {
  dom.sidebarTabs.innerHTML = MARKET_TABS.map(
    (t) =>
      `<button class="tab-pill ${appState.sidebarTab === t.id ? 'active' : ''}" data-tab="${t.id}" type="button" role="tab">${t.label}</button>`
  ).join('');

  dom.sidebarTabs.querySelectorAll('.tab-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.sidebarTab = btn.dataset.tab;
      renderSidebarTabs();
      renderSidebarMarketList();
      pollVisibleQuotes();
    });
  });
}

function marketRowHtml(item) {
  const sym = item.symbol.toUpperCase();
  const activeSym = getActiveConfig().symbol.toUpperCase();
  const q = appState.quotes.get(sym);
  const starred = appState.favorites.includes(sym);
  const active = sym === activeSym;
  const priceText = q ? formatPrice(q.price, inferPriceFormat(sym, q.price).precision) : '—';
  const pct = q && Number.isFinite(q.changePct) ? q.changePct : null;
  const pctText = pct == null ? '' : `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
  const pctClass = pct == null ? '' : pct >= 0 ? 'up' : 'down';

  return `
    <div class="market-row ${active ? 'active' : ''}" data-sym="${escapeHtml(sym)}" role="listitem">
      <div class="market-row-left">
        <button class="star-btn ${starred ? 'starred' : ''}" data-star="${escapeHtml(sym)}" type="button" aria-label="Toggle watchlist">${starred ? '★' : '☆'}</button>
        <div class="market-meta">
          <span class="market-sym">${escapeHtml(sym)}</span>
          <span class="market-name">${escapeHtml(item.name || item.exchange || '')}</span>
        </div>
      </div>
      <div class="market-quote mono" data-quote-sym="${escapeHtml(sym)}">
        <span class="market-price">${escapeHtml(priceText)}</span>
        <span class="market-pct ${pctClass}">${escapeHtml(pctText)}</span>
      </div>
    </div>
  `;
}

function wireMarketRows(container) {
  container.querySelectorAll('.market-row').forEach((row) => {
    row.addEventListener('click', (evt) => {
      if (evt.target.closest('.star-btn')) return;
      selectSymbol(row.dataset.sym);
    });
  });
  container.querySelectorAll('.star-btn').forEach((btn) => {
    btn.addEventListener('click', (evt) => {
      evt.stopPropagation();
      toggleFavorite(btn.dataset.star);
    });
  });
}

function renderSidebarMarketList() {
  const items = getFilteredMarkets(appState.sidebarTab, appState.sidebarFilter);
  if (!items.length) {
    dom.sidebarMarketList.innerHTML = `<p class="helper-text" style="padding:14px">No matching symbols. Press <strong>/</strong> to search all global markets.</p>`;
    return;
  }
  dom.sidebarMarketList.innerHTML = items.map(marketRowHtml).join('');
  wireMarketRows(dom.sidebarMarketList);
}

// ---- Reusable Modal / Mobile Bottom Sheet ----

function openSheet(title, sheetType) {
  appState.activeSheet = sheetType;
  dom.sheetTitle.textContent = title;
  dom.sheetBackdrop.classList.remove('hidden');
  dom.sheetBackdrop.setAttribute('aria-hidden', 'false');
}

function closeSheet() {
  appState.activeSheet = null;
  appState.editingIndicatorId = null;
  dom.sheetBackdrop.classList.add('hidden');
  dom.sheetBackdrop.setAttribute('aria-hidden', 'true');
  dom.sheetBody.innerHTML = '';
}

// 1. Markets Sheet
let sheetMarketTab = 'favorites';
let sheetSearchTimer = null;

function openMarketsSheet(focusSearch = false) {
  openSheet('Markets & Symbol Search', 'markets');
  sheetMarketTab = appState.sidebarTab;

  dom.sheetBody.innerHTML = `
    <input id="global-search-input" class="text-input" type="search" placeholder="Search ticker or company (e.g. NVDA, BTC-USD, EURUSD=X, GC=F)…" autocomplete="off" />
    <div id="sheet-market-tabs" class="pill-tabs"></div>
    <div id="sheet-market-list" class="market-list" style="padding:0; max-height:52dvh;"></div>
  `;

  const input = document.getElementById('global-search-input');
  const tabsEl = document.getElementById('sheet-market-tabs');

  const renderTabs = () => {
    tabsEl.innerHTML = MARKET_TABS.map(
      (t) => `<button class="tab-pill ${sheetMarketTab === t.id ? 'active' : ''}" data-tab="${t.id}" type="button">${t.label}</button>`
    ).join('');
    tabsEl.querySelectorAll('.tab-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        sheetMarketTab = btn.dataset.tab;
        input.value = '';
        renderTabs();
        refreshActiveMarketsSheet();
      });
    });
  };

  input.addEventListener('input', () => {
    clearTimeout(sheetSearchTimer);
    const val = input.value.trim();
    if (!val) {
      refreshActiveMarketsSheet();
      return;
    }
    sheetSearchTimer = setTimeout(() => runGlobalSearch(val), 220);
  });

  renderTabs();
  refreshActiveMarketsSheet();
  if (focusSearch) setTimeout(() => input.focus(), 50);
}

function refreshActiveMarketsSheet() {
  const listEl = document.getElementById('sheet-market-list');
  if (!listEl) return;
  const items = getFilteredMarkets(sheetMarketTab, '');
  listEl.innerHTML = items.length
    ? items.map(marketRowHtml).join('')
    : '<p class="helper-text">Your watchlist is empty. Star symbols to pin them across devices.</p>';
  wireMarketRows(listEl);
  pollVisibleQuotes(items.slice(0, 20).map((i) => i.symbol));
}

function updateSheetQuotePrices() {
  dom.sheetBody.querySelectorAll('[data-quote-sym]').forEach((el) => {
    const sym = el.dataset.quoteSym;
    const q = appState.quotes.get(sym);
    if (!q) return;
    const priceEl = el.querySelector('.market-price');
    const pctEl = el.querySelector('.market-pct');
    if (priceEl) priceEl.textContent = formatPrice(q.price, inferPriceFormat(sym, q.price).precision);
    if (pctEl && Number.isFinite(q.changePct)) {
      pctEl.textContent = `${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`;
      pctEl.className = `market-pct ${q.changePct >= 0 ? 'up' : 'down'}`;
    }
  });
}

async function runGlobalSearch(query) {
  const listEl = document.getElementById('sheet-market-list');
  if (!listEl) return;
  listEl.innerHTML = '<p class="helper-text">Searching global markets…</p>';
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error('Search failed');
    const { results } = await res.json();
    if (!document.getElementById('sheet-market-list')) return;
    listEl.innerHTML = results.length
      ? results.map(marketRowHtml).join('')
      : `<p class="helper-text">No results for "${escapeHtml(query)}".</p>`;
    wireMarketRows(listEl);
  } catch {
    listEl.innerHTML = '<p class="helper-text">Unable to reach search right now.</p>';
  }
}

// 2. Indicators Studio Sheet
function openIndicatorsSheet() {
  const cfg = getActiveConfig();
  openSheet(`Technical Indicators · ${cfg.symbol}`, 'indicators');

  const renderContent = (filter = '') => {
    const current = getActiveConfig();
    const q = filter.trim().toLowerCase();
    const allMeta = Object.values(INDICATOR_CATALOG);
    const overlays = allMeta.filter(
      (m) => m.category === 'overlay' && (!q || m.name.toLowerCase().includes(q) || m.shortName.toLowerCase().includes(q))
    );
    const panes = allMeta.filter(
      (m) => m.category === 'pane' && (!q || m.name.toLowerCase().includes(q) || m.shortName.toLowerCase().includes(q))
    );

    const activeSection = current.indicators.length
      ? `
        <div>
          <p class="section-label">Active on Chart (${current.indicators.length})</p>
          <div class="active-ind-list">
            ${current.indicators
              .map(
                (ind) => `
              <div class="ind-row">
                <div class="ind-row-info">
                  <span class="ind-row-title">
                    <span class="ind-dot" style="background:${escapeHtml(ind.color || '#38bdf8')}"></span>
                    ${escapeHtml(formatIndicatorLabel(ind))}
                  </span>
                  <span class="ind-row-sub">${escapeHtml(INDICATOR_CATALOG[ind.type]?.name || ind.type)}</span>
                </div>
                <div class="ind-row-actions">
                  <button class="secondary-btn" data-edit-ind="${escapeHtml(ind.id)}" type="button">Edit</button>
                  <button class="danger-btn" data-del-ind="${escapeHtml(ind.id)}" type="button">Remove</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    const presetsSection = !q
      ? `
        <div>
          <p class="section-label">1-Tap Indicator Setups</p>
          <div class="preset-grid">
            ${INDICATOR_PRESETS.map(
              (pr) => `
              <button class="option-card" data-preset="${pr.id}" type="button">
                <span class="option-card-title">${escapeHtml(pr.name)}</span>
                <span class="option-card-desc">${escapeHtml(pr.description)}</span>
              </button>
            `
            ).join('')}
          </div>
        </div>
      `
      : '';

    const renderCatalogGroup = (title, list) =>
      list.length
        ? `
        <div>
          <p class="section-label">${title}</p>
          <div class="ind-catalog-list">
            ${list
              .map(
                (m) => `
              <div class="ind-row">
                <div class="ind-row-info">
                  <span class="ind-row-title">${escapeHtml(m.name)}</span>
                  <span class="ind-row-sub">${m.category === 'overlay' ? 'Price overlay' : 'Separate oscillator pane'}</span>
                </div>
                <button class="primary-btn" data-add-ind="${m.type}" type="button">+ Add</button>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
        : '';

    const listWrap = document.getElementById('ind-sheet-content');
    listWrap.innerHTML =
      activeSection +
      presetsSection +
      renderCatalogGroup('Price Overlays', overlays) +
      renderCatalogGroup('Oscillators & Sub-Panes', panes);

    listWrap.querySelectorAll('[data-add-ind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        addIndicator(btn.dataset.addInd);
        renderContent(document.getElementById('ind-search-input')?.value || '');
      });
    });

    listWrap.querySelectorAll('[data-del-ind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        removeIndicator(btn.dataset.delInd);
        renderContent(document.getElementById('ind-search-input')?.value || '');
      });
    });

    listWrap.querySelectorAll('[data-edit-ind]').forEach((btn) => {
      btn.addEventListener('click', () => openEditIndicatorSheet(btn.dataset.editInd));
    });

    listWrap.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = INDICATOR_PRESETS.find((p) => p.id === btn.dataset.preset);
        if (!preset) return;
        const cloned = preset.indicators.map((i, idx) => ({
          ...i,
          id: `${i.type}-${Date.now().toString(36)}-${idx}`,
          params: { ...i.params },
        }));
        applyIndicatorsChange(cloned);
        renderContent('');
      });
    });
  };

  dom.sheetBody.innerHTML = `
    <input id="ind-search-input" class="text-input" type="search" placeholder="Search indicators (EMA, VWAP, RSI, MACD, Supertrend…)" autocomplete="off" />
    <div id="ind-sheet-content" style="display:flex; flex-direction:column; gap:14px;"></div>
  `;

  document.getElementById('ind-search-input').addEventListener('input', (e) => renderContent(e.target.value));
  renderContent('');
}

// 3. Edit Single Indicator Sheet
function openEditIndicatorSheet(id) {
  const cfg = getActiveConfig();
  const ind = cfg.indicators.find((i) => i.id === id);
  if (!ind) return;
  const meta = INDICATOR_CATALOG[ind.type];
  if (!meta) return;

  appState.editingIndicatorId = id;
  openSheet(`Edit ${meta.name}`, 'edit-indicator');

  let selectedColor = ind.color || meta.defaultColor;

  dom.sheetBody.innerHTML = `
    ${
      meta.paramDefs.length
        ? `
      <div>
        <p class="section-label">Parameters</p>
        <div class="param-grid">
          ${meta.paramDefs
            .map(
              (def) => `
            <label class="field-label">
              <span>${escapeHtml(def.label)}</span>
              <input class="text-input mono" type="number" data-param="${def.key}"
                min="${def.min}" max="${def.max}" step="${def.step}"
                value="${escapeHtml(ind.params?.[def.key] ?? meta.defaultParams[def.key])}" />
            </label>
          `
            )
            .join('')}
        </div>
      </div>
    `
        : '<p class="helper-text">This indicator has no numeric parameters — customize its line color below.</p>'
    }
    <div>
      <p class="section-label">Line Color</p>
      <div class="color-row">
        ${COLOR_PALETTE.map(
          (c) =>
            `<button class="color-swatch-btn ${c === selectedColor ? 'active' : ''}" data-color="${c}" style="background:${c}" type="button" aria-label="Color ${c}"></button>`
        ).join('')}
      </div>
    </div>
    <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:6px;">
      <button id="edit-ind-remove" class="danger-btn" type="button">Remove</button>
      <button id="edit-ind-save" class="primary-btn" type="button">Apply Changes</button>
    </div>
  `;

  dom.sheetBody.querySelectorAll('.color-swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedColor = btn.dataset.color;
      dom.sheetBody.querySelectorAll('.color-swatch-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('edit-ind-remove').addEventListener('click', () => {
    removeIndicator(id);
    closeSheet();
  });

  document.getElementById('edit-ind-save').addEventListener('click', () => {
    const params = {};
    dom.sheetBody.querySelectorAll('[data-param]').forEach((input) => {
      const val = Number(input.value);
      if (Number.isFinite(val)) params[input.dataset.param] = val;
    });
    updateIndicator(id, params, selectedColor);
    closeSheet();
  });
}

// 4. Multi-Chart Layout Sheet (Desktop Layout button)
function openLayoutSheet() {
  openSheet('Multi-Chart Layout', 'layout');
  dom.sheetBody.innerHTML = `
    <div>
      <p class="section-label">Grid Arrangement</p>
      <div class="style-grid">
        ${LAYOUTS.map(
          (l) => `
          <button class="option-card ${appState.layout === l.id ? 'active' : ''}" data-layout-pick="${l.id}" type="button">
            <span class="option-card-title">${escapeHtml(l.name)}</span>
            <span class="option-card-desc">${escapeHtml(l.desc)}</span>
          </button>
        `
        ).join('')}
      </div>
    </div>

    <div>
      <p class="section-label">Sync Across Charts</p>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <div class="setting-row">
          <div>
            <div class="option-card-title">Sync Crosshair</div>
            <div class="option-card-desc">Hovering one chart highlights the matching timestamp on others</div>
          </div>
          <button class="${appState.layoutSync.crosshair ? 'primary-btn' : 'secondary-btn'}" data-lsync="crosshair" type="button">${appState.layoutSync.crosshair ? 'On' : 'Off'}</button>
        </div>
        <div class="setting-row">
          <div>
            <div class="option-card-title">Sync Symbol</div>
            <div class="option-card-desc">All charts follow the same ticker (ideal for multi-timeframe views)</div>
          </div>
          <button class="${appState.layoutSync.symbol ? 'primary-btn' : 'secondary-btn'}" data-lsync="symbol" type="button">${appState.layoutSync.symbol ? 'On' : 'Off'}</button>
        </div>
        <div class="setting-row">
          <div>
            <div class="option-card-title">Sync Timeframe</div>
            <div class="option-card-desc">Switching interval changes every visible chart together</div>
          </div>
          <button class="${appState.layoutSync.interval ? 'primary-btn' : 'secondary-btn'}" data-lsync="interval" type="button">${appState.layoutSync.interval ? 'On' : 'Off'}</button>
        </div>
      </div>
    </div>
  `;

  dom.sheetBody.querySelectorAll('[data-layout-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLayout = btn.dataset.layoutPick;
      if (nextLayout !== appState.layout) {
        persistState({ layout: nextLayout });
        mountLayout(nextLayout);
      }
      closeSheet();
    });
  });

  dom.sheetBody.querySelectorAll('[data-lsync]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.lsync;
      const nextVal = !appState.layoutSync[key];
      persistState({ layoutSync: { [key]: nextVal } });
      openLayoutSheet();
    });
  });
}

// 5. Chart Style & Display Sheet (and Mobile Tools unified sheet)
function openStyleSheet({ includeMobileTools = false } = {}) {
  const cfg = getActiveConfig();
  const pane = getActivePane();
  const isReplay = Boolean(pane?.engine?.replay || pane?.replayPicking);
  openSheet(includeMobileTools ? 'Chart Tools, Layout & Style' : 'Chart Style & Display', 'style');

  const mobileExtras = includeMobileTools
    ? `
      <div class="setting-row">
        <div>
          <div class="option-card-title">Bar Replay Mode</div>
          <div class="option-card-desc">Rewind candles and step forward bar-by-bar to practice setups</div>
        </div>
        <button id="tools-replay-btn" class="${isReplay ? 'danger-btn' : 'primary-btn'}" type="button">
          ${isReplay ? 'Exit Replay' : 'Start Replay'}
        </button>
      </div>

      <div class="form-row-2">
        <button id="tools-alerts-btn" class="secondary-btn" type="button">🔔 Price Alerts</button>
        <button id="tools-settings-btn" class="secondary-btn" type="button">⚙ Themes &amp; Sync</button>
      </div>

      <div>
        <p class="section-label">Multi-Chart Layout</p>
        <div class="style-grid">
          ${LAYOUTS.map(
            (l) => `
            <button class="option-card ${appState.layout === l.id ? 'active' : ''}" data-layout-pick="${l.id}" type="button">
              <span class="option-card-title">${escapeHtml(l.name)}</span>
              <span class="option-card-desc">${escapeHtml(l.desc)}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>
    `
    : '';

  dom.sheetBody.innerHTML = `
    ${mobileExtras}
    <div>
      <p class="section-label">Series Type</p>
      <div class="style-grid">
        ${CHART_STYLES.map(
          (s) => `
          <button class="option-card ${cfg.chartType === s.id ? 'active' : ''}" data-style="${s.id}" type="button">
            <span class="option-card-title">${escapeHtml(s.name)}</span>
            <span class="option-card-desc">${escapeHtml(s.desc)}</span>
          </button>
        `
        ).join('')}
      </div>
    </div>

    <div class="setting-row">
      <div>
        <div class="option-card-title">Volume Histogram</div>
        <div class="option-card-desc">Show trading volume bars along the bottom</div>
      </div>
      <button id="toggle-volume-btn" class="${cfg.showVolume ? 'primary-btn' : 'secondary-btn'}" type="button">
        ${cfg.showVolume ? 'On' : 'Off'}
      </button>
    </div>

    <div>
      <p class="section-label">Price Scale</p>
      <div class="preset-grid">
        <button class="option-card ${cfg.priceScaleMode === 'normal' ? 'active' : ''}" data-scale="normal" type="button">
          <span class="option-card-title">Linear</span>
          <span class="option-card-desc">Standard price axis</span>
        </button>
        <button class="option-card ${cfg.priceScaleMode === 'log' ? 'active' : ''}" data-scale="log" type="button">
          <span class="option-card-title">Logarithmic</span>
          <span class="option-card-desc">Equal % spacing</span>
        </button>
        <button class="option-card ${cfg.priceScaleMode === 'percentage' ? 'active' : ''}" data-scale="percentage" type="button">
          <span class="option-card-title">Percentage</span>
          <span class="option-card-desc">Relative % change</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('tools-replay-btn')?.addEventListener('click', () => {
    closeSheet();
    toggleReplayMode();
  });

  document.getElementById('tools-alerts-btn')?.addEventListener('click', () => {
    closeSheet();
    openAlertsSurface();
  });

  document.getElementById('tools-settings-btn')?.addEventListener('click', () => {
    closeSheet();
    openSettingsSheet();
  });

  dom.sheetBody.querySelectorAll('[data-layout-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLayout = btn.dataset.layoutPick;
      if (nextLayout !== appState.layout) {
        persistState({ layout: nextLayout });
        mountLayout(nextLayout);
      }
      closeSheet();
    });
  });

  dom.sheetBody.querySelectorAll('[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const style = btn.dataset.style;
      appState.charts[pane.index].chartType = style;
      persistState({ charts: appState.charts });
      pane.engine.setChartType(style);
      renderToolbarStates();
      openStyleSheet({ includeMobileTools });
    });
  });

  document.getElementById('toggle-volume-btn').addEventListener('click', () => {
    const next = !appState.charts[pane.index].showVolume;
    appState.charts[pane.index].showVolume = next;
    persistState({ charts: appState.charts });
    pane.engine.setShowVolume(next);
    openStyleSheet({ includeMobileTools });
  });

  dom.sheetBody.querySelectorAll('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.scale;
      appState.charts[pane.index].priceScaleMode = mode;
      persistState({ charts: appState.charts });
      pane.engine.setPriceScaleMode(mode);
      renderToolbarStates();
      openStyleSheet({ includeMobileTools });
    });
  });
}

// 6. Settings, Themes & Multi-Device Cloud Sync Sheet
function openSettingsSheet() {
  openSheet('Themes & Cloud Sync', 'settings');
  const shareUrl = `${window.location.origin}/?workspace=${encodeURIComponent(syncClient.workspaceId)}`;

  dom.sheetBody.innerHTML = `
    <div>
      <p class="section-label">Appearance Theme</p>
      <div class="theme-grid">
        ${Object.values(THEMES)
          .map(
            (t) => `
          <button class="option-card ${appState.theme === t.id ? 'active' : ''}" data-theme-id="${t.id}" type="button">
            <div class="swatch-row">
              ${t.swatches.map((hex) => `<span class="swatch" style="background:${hex}"></span>`).join('')}
            </div>
            <span class="option-card-title">${escapeHtml(t.name)}</span>
            <span class="option-card-desc">${escapeHtml(t.description)}</span>
          </button>
        `
          )
          .join('')}
      </div>
    </div>

    <div>
      <p class="section-label">Phone ↔ Desktop Cloud Sync</p>
      <div class="sync-box">
        <p class="helper-text">
          All devices using the same <strong>Workspace Key</strong> automatically sync multi-chart layouts, drawings per symbol, indicators, themes, and watchlists in real time.
        </p>
        <div class="sync-input-row">
          <input id="workspace-key-input" class="text-input mono" type="text" value="${escapeHtml(syncClient.workspaceId)}" placeholder="default" />
          <button id="workspace-apply-btn" class="primary-btn" type="button">Switch</button>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button id="copy-sync-link-btn" class="secondary-btn" type="button">Copy Pairing Link</button>
          ${appState.deferredInstallPrompt ? '<button id="pwa-install-btn" class="primary-btn" type="button">Install App</button>' : ''}
        </div>
        <p class="helper-text">
          On iPhone/Android: open this URL in Safari or Chrome and tap <strong>Add to Home Screen</strong> to use PulseCharts full-screen like a native app.
        </p>
      </div>
    </div>
  `;

  dom.sheetBody.querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTheme = btn.dataset.themeId;
      applyDocumentTheme(nextTheme);
      persistState({ theme: nextTheme });
      for (const p of mountedPanes) p.engine.setTheme(nextTheme);
      openSettingsSheet();
    });
  });

  document.getElementById('workspace-apply-btn').addEventListener('click', async () => {
    const val = document.getElementById('workspace-key-input').value.trim();
    syncClient.setWorkspace(val || 'default');
    const remote = await syncClient.loadState();
    syncClient.connectStream();
    if (remote) applyRemoteWorkspaceState(remote);
    openSettingsSheet();
  });

  document.getElementById('copy-sync-link-btn').addEventListener('click', async (evt) => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      evt.target.textContent = 'Copied!';
      setTimeout(() => { evt.target.textContent = 'Copy Pairing Link'; }, 1800);
    } catch {
      window.prompt('Copy this link to open on your phone:', shareUrl);
    }
  });

  const installBtn = document.getElementById('pwa-install-btn');
  if (installBtn && appState.deferredInstallPrompt) {
    installBtn.addEventListener('click', async () => {
      appState.deferredInstallPrompt.prompt();
      await appState.deferredInstallPrompt.userChoice;
      appState.deferredInstallPrompt = null;
      installBtn.remove();
    });
  }
}

// ---- Remote Sync Application ----

function applyRemoteWorkspaceState(remote) {
  if (!remote || typeof remote !== 'object') return;
  const prevLayout = appState.layout;
  const prevCharts = structuredClone(appState.charts);
  normalizeIncomingState(remote);

  applyDocumentTheme(appState.theme);

  if (appState.layout !== prevLayout) {
    mountLayout(appState.layout);
    return;
  }

  for (const pane of mountedPanes) {
    const prev = prevCharts[pane.index];
    const next = appState.charts[pane.index];
    pane.engine.setTheme(appState.theme);
    pane.engine.setChartType(next.chartType);
    pane.engine.setShowVolume(next.showVolume);
    pane.engine.setPriceScaleMode(next.priceScaleMode);
    pane.engine.setIndicators(next.indicators);
    pane.drawings.setMagnet(appState.magnet);
    pane.drawings.setItems(appState.drawings[next.symbol.toUpperCase()] || []);

    if (prev.symbol !== next.symbol || prev.interval !== next.interval) {
      loadPaneMarket(pane);
    } else {
      renderPaneOverlayLegend(pane);
      syncPanePriceLines(pane);
    }
  }

  updateHeaderForActivePane();
  if (appState.sidebarMode === 'alerts' || appState.activeSheet === 'alerts') renderAlertsUI();
  if (appState.sidebarMode === 'trade' || appState.activeSheet === 'trade') renderTradeUI();
}

// ---- Optional Passcode Auth ----

function showAuthScreen() {
  dom.authScreen.classList.remove('hidden');
  setTimeout(() => dom.authPasscode.focus(), 50);
}

dom.authForm.addEventListener('submit', async (evt) => {
  evt.preventDefault();
  dom.authError.classList.add('hidden');
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: dom.authPasscode.value }),
    });
    const body = await res.json();
    if (!res.ok) {
      dom.authError.textContent = body.error || 'Incorrect passcode';
      dom.authError.classList.remove('hidden');
      return;
    }
    dom.authPasscode.value = '';
    dom.authScreen.classList.add('hidden');
    await startWorkspace();
  } catch {
    dom.authError.textContent = 'Connection error. Please try again.';
    dom.authError.classList.remove('hidden');
  }
});

// ---- Global Event Wiring ----

function wireEvents() {
  dom.symbolTrigger.addEventListener('click', () => openMarketsSheet(true));
  dom.desktopStyleBtn.addEventListener('click', () => openStyleSheet({ includeMobileTools: false }));
  dom.desktopIndBtn.addEventListener('click', openIndicatorsSheet);
  dom.desktopReplayBtn.addEventListener('click', toggleReplayMode);
  dom.desktopLayoutBtn.addEventListener('click', openLayoutSheet);
  dom.alertsTopBtn.addEventListener('click', () => openAlertsSurface());
  dom.syncBtn.addEventListener('click', openSettingsSheet);

  dom.themeQuickBtn.addEventListener('click', () => {
    const order = Object.keys(THEMES);
    const nextTheme = order[(order.indexOf(appState.theme) + 1) % order.length];
    applyDocumentTheme(nextTheme);
    persistState({ theme: nextTheme });
    for (const p of mountedPanes) p.engine.setTheme(nextTheme);
  });

  dom.sidebarToggleBtn.addEventListener('click', () => {
    const collapsed = dom.marketsSidebar.classList.toggle('collapsed');
    dom.sidebarToggleBtn.classList.toggle('active', !collapsed);
    requestAnimationFrame(() => mountedPanes.forEach((p) => p.engine.handleResize()));
  });

  document.querySelectorAll('.sidebar-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setSidebarMode(btn.dataset.sideMode));
  });

  dom.sidebarSearch.addEventListener('input', () => {
    appState.sidebarFilter = dom.sidebarSearch.value;
    renderSidebarMarketList();
  });

  const toggleScale = (target) => {
    const pane = getActivePane();
    if (!pane) return;
    const cfg = appState.charts[pane.index];
    const next = cfg.priceScaleMode === target ? 'normal' : target;
    cfg.priceScaleMode = next;
    persistState({ charts: appState.charts });
    pane.engine.setPriceScaleMode(next);
    renderToolbarStates();
  };

  dom.btnScaleLog.addEventListener('click', () => toggleScale('log'));
  dom.btnScalePct.addEventListener('click', () => toggleScale('percentage'));
  dom.btnScaleAuto.addEventListener('click', () => getActivePane()?.engine.fitContent());
  dom.mobileLogBtn.addEventListener('click', () => toggleScale('log'));
  dom.mobileAutoBtn.addEventListener('click', () => getActivePane()?.engine.fitContent());

  // Mobile dock buttons
  dom.mobileMarketsBtn.addEventListener('click', () => openMarketsSheet(false));
  dom.mobileDrawBtn.addEventListener('click', () => {
    appState.mobileDrawOpen = !appState.mobileDrawOpen;
    dom.mobileDrawStrip.classList.toggle('hidden', !appState.mobileDrawOpen);
    renderDrawControls();
    renderToolbarStates();
    requestAnimationFrame(() => mountedPanes.forEach((p) => p.engine.handleResize()));
  });
  dom.mobileIndicatorsBtn.addEventListener('click', openIndicatorsSheet);
  dom.mobileTradeBtn.addEventListener('click', openTradeSurface);
  dom.mobileToolsBtn.addEventListener('click', () => openStyleSheet({ includeMobileTools: true }));

  // Sheet dismiss
  dom.sheetClose.addEventListener('click', closeSheet);
  dom.sheetBackdrop.addEventListener('click', (evt) => {
    if (evt.target === dom.sheetBackdrop) closeSheet();
  });

  // Keyboard shortcuts (desktop)
  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      if (appState.activeSheet) {
        closeSheet();
        return;
      }
      const pane = getActivePane();
      if (pane?.replayPicking) {
        toggleReplayMode();
        return;
      }
      if (pane?.drawings?.tool && pane.drawings.tool !== 'cursor') {
        activateDrawingTool('cursor');
        return;
      }
      if (pane?.drawings?.selectedId) {
        pane.drawings.select(null);
      }
      return;
    }

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const pane = getActivePane();

    // Delete selected drawing
    if ((evt.key === 'Delete' || evt.key === 'Backspace') && pane?.drawings?.selectedId) {
      evt.preventDefault();
      pane.drawings.deleteSelected();
      renderDrawControls();
      return;
    }

    // Replay shortcuts
    if (evt.shiftKey && evt.code === 'Space' && pane?.engine?.replay) {
      evt.preventDefault();
      pane.engine.toggleReplayPlay();
      return;
    }
    if (evt.shiftKey && evt.key === 'ArrowRight' && pane?.engine?.replay) {
      evt.preventDefault();
      pane.engine.stepReplay(1);
      return;
    }
    if (evt.shiftKey && evt.key === 'ArrowLeft' && pane?.engine?.replay) {
      evt.preventDefault();
      pane.engine.stepReplay(-1);
      return;
    }

    // Alt shortcuts (Drawing tools, Alerts, Replay, Active chart 1-4)
    if (evt.altKey) {
      const k = evt.key.toLowerCase();
      if (k === 'a') { evt.preventDefault(); openAlertsSurface(); return; }
      if (k === 't') { evt.preventDefault(); activateDrawingTool('trend'); return; }
      if (k === 'h') { evt.preventDefault(); activateDrawingTool('hline'); return; }
      if (k === 'j') { evt.preventDefault(); activateDrawingTool('hray'); return; }
      if (k === 'v') { evt.preventDefault(); activateDrawingTool('vline'); return; }
      if (k === 'f') { evt.preventDefault(); activateDrawingTool('fib'); return; }
      if (k === 'r' && evt.shiftKey) { evt.preventDefault(); activateDrawingTool('rect'); return; }
      if (k === 'r' && !evt.shiftKey) { evt.preventDefault(); toggleReplayMode(); return; }
      if (['1', '2', '3', '4'].includes(evt.key)) {
        const idx = Number(evt.key) - 1;
        if (idx < mountedPanes.length) {
          evt.preventDefault();
          setActiveChart(idx, { syncSave: true });
        }
        return;
      }
    }

    if (evt.key === '/') {
      evt.preventDefault();
      openMarketsSheet(true);
    } else if (evt.key.toLowerCase() === 'i') {
      evt.preventDefault();
      openIndicatorsSheet();
    } else if (evt.key.toLowerCase() === 'l') {
      evt.preventDefault();
      toggleScale('log');
    }
  });

  window.addEventListener('beforeinstallprompt', (evt) => {
    evt.preventDefault();
    appState.deferredInstallPrompt = evt;
  });
}

// ---- Boot ----

async function startWorkspace() {
  syncClient = new SyncClient({
    onRemoteState: (remote) => applyRemoteWorkspaceState(remote),
    onStatus: (status) => updateSyncBadge(status),
  });

  const cached = syncClient.getCachedState();
  if (cached) normalizeIncomingState(cached);

  applyDocumentTheme(appState.theme);

  try {
    const remote = await syncClient.loadState();
    if (remote) normalizeIncomingState(remote);
    applyDocumentTheme(appState.theme);
    syncClient.connectStream();
  } catch (err) {
    if (err?.status === 401) {
      showAuthScreen();
      return;
    }
  }

  mountLayout(appState.layout);
  updateAlertAndTradeBadges();
  await loadMarketsCatalog();

  clearInterval(quotePollTimer);
  quotePollTimer = setInterval(() => {
    if (document.hidden) return;
    const hasWatchedTriggers =
      (appState.alerts || []).some((a) => a.active) ||
      (appState.paper?.positions || []).length > 0 ||
      (appState.paper?.orders || []).length > 0;
    if (!dom.marketsSidebar.classList.contains('collapsed') || hasWatchedTriggers) {
      pollVisibleQuotes();
    }
  }, 15_000);
}

async function init() {
  wireEvents();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  try {
    const res = await fetch('/api/auth/status');
    const status = await res.json();
    if (status.authRequired && !status.authenticated) {
      showAuthScreen();
      return;
    }
  } catch {
    // Offline fallback
  }

  await startWorkspace();
}

init();
