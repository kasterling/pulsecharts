import { ChartEngine, formatCompactVolume, formatPrice, inferPriceFormat } from './chartEngine.js';
import {
  COLOR_PALETTE,
  INDICATOR_CATALOG,
  INDICATOR_PRESETS,
  formatIndicatorLabel,
} from './indicators.js';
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

const MARKET_TABS = [
  { id: 'favorites', label: '★ Watch' },
  { id: 'us', label: 'US' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodities', label: 'Cmdty' },
  { id: 'indices', label: 'Indices' },
];

const DEFAULT_STATE = {
  symbol: 'BTC-USD',
  interval: '1h',
  chartType: 'candles',
  theme: 'obsidian',
  showVolume: true,
  priceScaleMode: 'normal',
  indicators: [
    { id: 'ema-20', type: 'ema', visible: true, params: { length: 20 }, color: '#38bdf8' },
    { id: 'ema-50', type: 'ema', visible: true, params: { length: 50 }, color: '#f59e0b' },
    { id: 'rsi-14', type: 'rsi', visible: true, params: { length: 14 }, color: '#22c55e' },
  ],
  favorites: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA', 'AAPL', 'SPY', 'QQQ', 'EURUSD=X', 'GC=F', '^GSPC'],
};

const appState = {
  ...DEFAULT_STATE,
  meta: null,
  markets: [],
  quotes: new Map(),
  sidebarTab: 'favorites',
  sidebarFilter: '',
  activeSheet: null, // 'markets' | 'indicators' | 'edit-indicator' | 'style' | 'settings'
  editingIndicatorId: null,
  loadSeq: 0,
  deferredInstallPrompt: null,
};

// DOM references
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
  mobileIndCount: document.getElementById('mobile-ind-count'),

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
  sidebarTabs: document.getElementById('sidebar-tabs'),
  sidebarSearch: document.getElementById('sidebar-search'),
  sidebarMarketList: document.getElementById('sidebar-market-list'),

  mobileMarketsBtn: document.getElementById('mobile-markets-btn'),
  mobileIndicatorsBtn: document.getElementById('mobile-indicators-btn'),
  mobileStyleBtn: document.getElementById('mobile-style-btn'),
  mobileSettingsBtn: document.getElementById('mobile-settings-btn'),

  ohlcBar: document.getElementById('ohlc-bar'),
  ohlcO: document.getElementById('ohlc-o'),
  ohlcH: document.getElementById('ohlc-h'),
  ohlcL: document.getElementById('ohlc-l'),
  ohlcC: document.getElementById('ohlc-c'),
  ohlcV: document.getElementById('ohlc-v'),
  overlayLegend: document.getElementById('overlay-legend'),

  mainChart: document.getElementById('main-chart'),
  subpanesContainer: document.getElementById('subpanes-container'),
  chartLoading: document.getElementById('chart-loading'),
  loadingText: document.getElementById('loading-text'),
  chartError: document.getElementById('chart-error'),
  errorText: document.getElementById('error-text'),
  retryBtn: document.getElementById('retry-btn'),

  sheetBackdrop: document.getElementById('sheet-backdrop'),
  sheetTitle: document.getElementById('sheet-title'),
  sheetBody: document.getElementById('sheet-body'),
  sheetClose: document.getElementById('sheet-close'),

  authScreen: document.getElementById('auth-screen'),
  authForm: document.getElementById('auth-form'),
  authPasscode: document.getElementById('auth-passcode'),
  authError: document.getElementById('auth-error'),
};

let chartEngine = null;
let syncClient = null;
let quotePollTimer = null;
let activeCandlePollTimer = null;
let lastOverlayValues = {};

// ---- Helpers ----

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSyncedSnapshot() {
  return {
    symbol: appState.symbol,
    interval: appState.interval,
    chartType: appState.chartType,
    theme: appState.theme,
    showVolume: appState.showVolume,
    priceScaleMode: appState.priceScaleMode,
    indicators: appState.indicators,
    favorites: appState.favorites,
  };
}

function persistState(patch) {
  Object.assign(appState, patch);
  syncClient?.queueSave(patch, getSyncedSnapshot());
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

function updateStreamBadge(mode) {
  dom.streamBadge.classList.toggle('is-live', mode === 'live');
  if (mode === 'live') {
    dom.streamLabel.textContent = 'Live';
  } else if (mode === 'connecting' || mode === 'reconnecting') {
    dom.streamLabel.textContent = 'Sync…';
  } else {
    dom.streamLabel.textContent = appState.meta?.provider === 'Binance' ? 'Live' : 'Delayed';
  }
}

function updateHeaderQuote(price, prevClose) {
  const precision = inferPriceFormat(appState.symbol, price).precision;
  dom.headerPrice.textContent = formatPrice(price, precision);
  if (prevClose != null && prevClose !== 0 && Number.isFinite(price)) {
    const diff = price - prevClose;
    const pct = (diff / prevClose) * 100;
    const sign = diff >= 0 ? '+' : '';
    dom.headerChange.textContent = `${sign}${pct.toFixed(2)}%`;
    dom.headerChange.classList.toggle('up', diff >= 0);
    dom.headerChange.classList.toggle('down', diff < 0);
  } else {
    dom.headerChange.textContent = '—';
    dom.headerChange.classList.remove('up', 'down');
  }
  document.title = `${appState.symbol} ${formatPrice(price, precision)} · PulseCharts`;
}

// ---- Render UI Controls ----

function renderIntervalButtons() {
  const makeHtml = () =>
    INTERVALS.map(
      (iv) =>
        `<button class="tf-btn ${appState.interval === iv.id ? 'active' : ''}" data-iv="${iv.id}" type="button">${iv.label}</button>`
    ).join('');

  dom.desktopIntervals.innerHTML = makeHtml();
  dom.mobileIntervals.innerHTML = makeHtml();

  for (const container of [dom.desktopIntervals, dom.mobileIntervals]) {
    container.querySelectorAll('.tf-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iv = btn.dataset.iv;
        if (iv === appState.interval) return;
        persistState({ interval: iv });
        renderIntervalButtons();
        loadActiveMarket();
      });
    });
  }
}

function renderToolbarStates() {
  const styleObj = CHART_STYLES.find((s) => s.id === appState.chartType) || CHART_STYLES[0];
  dom.desktopStyleLabel.textContent = styleObj.name;

  const activeCount = appState.indicators.filter((i) => i.visible !== false).length;
  dom.desktopIndCount.textContent = String(activeCount);
  dom.mobileIndCount.textContent = String(activeCount);

  dom.btnScaleLog.classList.toggle('active', appState.priceScaleMode === 'log');
  dom.btnScalePct.classList.toggle('active', appState.priceScaleMode === 'percentage');
  dom.mobileLogBtn.classList.toggle('active', appState.priceScaleMode === 'log');
}

function renderOverlayLegend() {
  const overlays = appState.indicators.filter((ind) => INDICATOR_CATALOG[ind.type]?.category === 'overlay');
  if (!overlays.length) {
    dom.overlayLegend.innerHTML = '';
    return;
  }

  dom.overlayLegend.innerHTML = overlays
    .map((ind) => {
      const vals = lastOverlayValues[ind.id];
      const valText =
        vals && vals.length
          ? vals.map((v) => formatPrice(v, chartEngine?.precision ?? 2)).join(' / ')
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

  dom.overlayLegend.querySelectorAll('.ind-chip').forEach((chip) => {
    const id = chip.dataset.id;
    chip.querySelector('[data-act="toggle"]').addEventListener('click', () => toggleIndicator(id));
    chip.querySelector('[data-act="edit"]').addEventListener('click', () => openEditIndicatorSheet(id));
    chip.querySelector('[data-act="remove"]').addEventListener('click', () => removeIndicator(id));
  });
}

function updateCrosshairHud({ candle, precision, overlayValues }) {
  if (!candle) return;
  dom.ohlcO.textContent = formatPrice(candle.open, precision);
  dom.ohlcH.textContent = formatPrice(candle.high, precision);
  dom.ohlcL.textContent = formatPrice(candle.low, precision);
  dom.ohlcC.textContent = formatPrice(candle.close, precision);
  dom.ohlcV.textContent = formatCompactVolume(candle.volume);
  const up = candle.close >= candle.open;
  dom.ohlcBar.classList.toggle('up', up);
  dom.ohlcBar.classList.toggle('down', !up);

  lastOverlayValues = overlayValues || {};
  renderOverlayLegend();
}

// ---- Indicator Mutations ----

function applyIndicatorsChange(nextList) {
  persistState({ indicators: nextList });
  chartEngine.setIndicators(nextList);
  renderToolbarStates();
  renderOverlayLegend();
}

function addIndicator(type) {
  const meta = INDICATOR_CATALOG[type];
  if (!meta) return;
  // Pick a distinct color from palette when stacking multiple indicators
  const usedColors = new Set(appState.indicators.map((i) => i.color));
  const color = usedColors.has(meta.defaultColor)
    ? COLOR_PALETTE.find((c) => !usedColors.has(c)) || meta.defaultColor
    : meta.defaultColor;

  const next = [
    ...appState.indicators,
    {
      id: `${type}-${Date.now().toString(36)}`,
      type,
      visible: true,
      params: { ...meta.defaultParams },
      color,
    },
  ];
  applyIndicatorsChange(next);
}

function toggleIndicator(id) {
  const next = appState.indicators.map((ind) =>
    ind.id === id ? { ...ind, visible: ind.visible === false ? true : false } : ind
  );
  applyIndicatorsChange(next);
}

function removeIndicator(id) {
  const next = appState.indicators.filter((ind) => ind.id !== id);
  applyIndicatorsChange(next);
}

function updateIndicator(id, params, color) {
  const next = appState.indicators.map((ind) =>
    ind.id === id ? { ...ind, params: { ...ind.params, ...params }, color } : ind
  );
  applyIndicatorsChange(next);
}

// ---- Market Data Loading ----

async function loadActiveMarket({ silent = false } = {}) {
  const seq = ++appState.loadSeq;
  if (!silent) {
    dom.chartError.classList.add('hidden');
    dom.loadingText.textContent = `Loading ${appState.symbol} (${appState.interval})…`;
    dom.chartLoading.classList.remove('hidden');
  }

  try {
    const res = await fetch(
      `/api/candles?symbol=${encodeURIComponent(appState.symbol)}&interval=${encodeURIComponent(appState.interval)}`
    );
    if (res.status === 401) {
      showAuthScreen();
      return;
    }
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
    if (seq !== appState.loadSeq) return;

    appState.meta = { ...payload.meta, provider: payload.provider, live: payload.live };
    dom.headerSymbol.textContent = payload.meta.symbol;
    dom.headerExchange.textContent = payload.meta.exchange || payload.provider;
    dom.headerName.textContent = payload.meta.name || payload.meta.symbol;
    updateHeaderQuote(payload.meta.price, payload.meta.prevClose);

    chartEngine.setMarketData({
      symbol: payload.meta.symbol,
      interval: appState.interval,
      candles: payload.candles,
      stream: payload.stream,
    });

    dom.chartLoading.classList.add('hidden');
    dom.chartError.classList.add('hidden');
    updateStreamBadge(payload.stream ? 'connecting' : 'polling');
    renderSidebarMarketList();

    // Schedule lightweight background refresh for non-WebSocket markets (stocks/forex/commodities/indices)
    clearInterval(activeCandlePollTimer);
    if (!payload.stream) {
      activeCandlePollTimer = setInterval(() => {
        if (!document.hidden) refreshNonLiveQuote();
      }, 15_000);
    }
  } catch (err) {
    if (seq !== appState.loadSeq) return;
    dom.chartLoading.classList.add('hidden');
    dom.errorText.textContent = err?.message || 'Failed to load market data.';
    dom.chartError.classList.remove('hidden');
  }
}

async function refreshNonLiveQuote() {
  try {
    const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(appState.symbol)}`);
    if (!res.ok) return;
    const { quotes } = await res.json();
    const q = quotes?.[0];
    if (!q) return;
    appState.quotes.set(q.symbol.toUpperCase(), q);
    if (appState.meta) {
      updateHeaderQuote(q.price, q.price - q.change);
    }
  } catch {
    // ignore transient poll failures
  }
}

function selectSymbol(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return;
  closeSheet();
  if (sym === appState.symbol) return;
  persistState({ symbol: sym });
  loadActiveMarket();
}

function toggleFavorite(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  const exists = appState.favorites.includes(sym);
  const next = exists ? appState.favorites.filter((s) => s !== sym) : [sym, ...appState.favorites];
  persistState({ favorites: next });
  renderSidebarMarketList();
  if (appState.activeSheet === 'markets') {
    refreshActiveMarketsSheet();
  }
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
  return list.filter(
    (m) => m.symbol.toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q)
  );
}

async function pollVisibleQuotes(explicitSymbols = null) {
  const symbols =
    explicitSymbols ||
    getFilteredMarkets(appState.sidebarTab, appState.sidebarFilter)
      .slice(0, 20)
      .map((m) => m.symbol);
  if (!symbols.length) return;
  try {
    const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(symbols.join(','))}`);
    if (!res.ok) return;
    const { quotes } = await res.json();
    for (const q of quotes || []) {
      appState.quotes.set(q.symbol.toUpperCase(), q);
    }
    renderSidebarMarketList();
    if (appState.activeSheet === 'markets') {
      updateSheetQuotePrices();
    }
  } catch {
    // ignore
  }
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
  const q = appState.quotes.get(sym);
  const starred = appState.favorites.includes(sym);
  const active = sym === appState.symbol.toUpperCase();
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

// 1. Markets & Global Search Sheet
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
    if (!results.length) {
      listEl.innerHTML = `<p class="helper-text">No results for "${escapeHtml(query)}".</p>`;
      return;
    }
    listEl.innerHTML = results.map(marketRowHtml).join('');
    wireMarketRows(listEl);
  } catch {
    listEl.innerHTML = '<p class="helper-text">Unable to reach search right now.</p>';
  }
}

// 2. Indicators Studio Sheet
function openIndicatorsSheet() {
  openSheet('Technical Indicators', 'indicators');

  const renderContent = (filter = '') => {
    const q = filter.trim().toLowerCase();
    const allMeta = Object.values(INDICATOR_CATALOG);
    const overlays = allMeta.filter(
      (m) => m.category === 'overlay' && (!q || m.name.toLowerCase().includes(q) || m.shortName.toLowerCase().includes(q))
    );
    const panes = allMeta.filter(
      (m) => m.category === 'pane' && (!q || m.name.toLowerCase().includes(q) || m.shortName.toLowerCase().includes(q))
    );

    const activeSection = appState.indicators.length
      ? `
        <div>
          <p class="section-label">Active on Chart (${appState.indicators.length})</p>
          <div class="active-ind-list">
            ${appState.indicators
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

  const searchInput = document.getElementById('ind-search-input');
  searchInput.addEventListener('input', () => renderContent(searchInput.value));
  renderContent('');
}

// 3. Edit Single Indicator Sheet
function openEditIndicatorSheet(id) {
  const ind = appState.indicators.find((i) => i.id === id);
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
      <div class="color-row" id="ind-color-row">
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

// 4. Chart Style & Volume Sheet
function openStyleSheet() {
  openSheet('Chart Style & Display', 'style');
  dom.sheetBody.innerHTML = `
    <div>
      <p class="section-label">Series Type</p>
      <div class="style-grid">
        ${CHART_STYLES.map(
          (s) => `
          <button class="option-card ${appState.chartType === s.id ? 'active' : ''}" data-style="${s.id}" type="button">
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
      <button id="toggle-volume-btn" class="${appState.showVolume ? 'primary-btn' : 'secondary-btn'}" type="button">
        ${appState.showVolume ? 'On' : 'Off'}
      </button>
    </div>

    <div>
      <p class="section-label">Price Scale</p>
      <div class="preset-grid">
        <button class="option-card ${appState.priceScaleMode === 'normal' ? 'active' : ''}" data-scale="normal" type="button">
          <span class="option-card-title">Linear</span>
          <span class="option-card-desc">Standard price axis</span>
        </button>
        <button class="option-card ${appState.priceScaleMode === 'log' ? 'active' : ''}" data-scale="log" type="button">
          <span class="option-card-title">Logarithmic</span>
          <span class="option-card-desc">Equal % spacing</span>
        </button>
        <button class="option-card ${appState.priceScaleMode === 'percentage' ? 'active' : ''}" data-scale="percentage" type="button">
          <span class="option-card-title">Percentage</span>
          <span class="option-card-desc">Relative % change</span>
        </button>
      </div>
    </div>
  `;

  dom.sheetBody.querySelectorAll('[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const style = btn.dataset.style;
      persistState({ chartType: style });
      chartEngine.setChartType(style);
      renderToolbarStates();
      openStyleSheet();
    });
  });

  document.getElementById('toggle-volume-btn').addEventListener('click', () => {
    const next = !appState.showVolume;
    persistState({ showVolume: next });
    chartEngine.setShowVolume(next);
    openStyleSheet();
  });

  dom.sheetBody.querySelectorAll('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.scale;
      persistState({ priceScaleMode: mode });
      chartEngine.setPriceScaleMode(mode);
      renderToolbarStates();
      openStyleSheet();
    });
  });
}

// 5. Settings, Themes & Multi-Device Cloud Sync Sheet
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
          All devices using the same <strong>Workspace Key</strong> automatically sync active charts, indicators, themes, and watchlists in real time.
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
      chartEngine.setTheme(nextTheme);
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
  const symbolChanged = remote.symbol && remote.symbol !== appState.symbol;
  const intervalChanged = remote.interval && remote.interval !== appState.interval;

  Object.assign(appState, {
    symbol: remote.symbol || appState.symbol,
    interval: remote.interval || appState.interval,
    chartType: remote.chartType || appState.chartType,
    theme: remote.theme || appState.theme,
    showVolume: remote.showVolume !== undefined ? remote.showVolume : appState.showVolume,
    priceScaleMode: remote.priceScaleMode || appState.priceScaleMode,
    indicators: Array.isArray(remote.indicators) ? remote.indicators : appState.indicators,
    favorites: Array.isArray(remote.favorites) ? remote.favorites : appState.favorites,
  });

  applyDocumentTheme(appState.theme);
  chartEngine.setTheme(appState.theme);
  chartEngine.setChartType(appState.chartType);
  chartEngine.setShowVolume(appState.showVolume);
  chartEngine.setPriceScaleMode(appState.priceScaleMode);
  chartEngine.setIndicators(appState.indicators);

  renderIntervalButtons();
  renderToolbarStates();
  renderOverlayLegend();
  renderSidebarMarketList();

  if (symbolChanged || intervalChanged) {
    loadActiveMarket();
  }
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
  dom.desktopStyleBtn.addEventListener('click', openStyleSheet);
  dom.desktopIndBtn.addEventListener('click', openIndicatorsSheet);
  dom.syncBtn.addEventListener('click', openSettingsSheet);

  dom.themeQuickBtn.addEventListener('click', () => {
    const order = Object.keys(THEMES);
    const nextTheme = order[(order.indexOf(appState.theme) + 1) % order.length];
    applyDocumentTheme(nextTheme);
    persistState({ theme: nextTheme });
    chartEngine.setTheme(nextTheme);
  });

  dom.sidebarToggleBtn.addEventListener('click', () => {
    const collapsed = dom.marketsSidebar.classList.toggle('collapsed');
    dom.sidebarToggleBtn.classList.toggle('active', !collapsed);
    requestAnimationFrame(() => chartEngine.handleResize());
  });

  dom.sidebarSearch.addEventListener('input', () => {
    appState.sidebarFilter = dom.sidebarSearch.value;
    renderSidebarMarketList();
  });

  const toggleScale = (target) => {
    const next = appState.priceScaleMode === target ? 'normal' : target;
    persistState({ priceScaleMode: next });
    chartEngine.setPriceScaleMode(next);
    renderToolbarStates();
  };

  dom.btnScaleLog.addEventListener('click', () => toggleScale('log'));
  dom.btnScalePct.addEventListener('click', () => toggleScale('percentage'));
  dom.btnScaleAuto.addEventListener('click', () => chartEngine.fitContent());
  dom.mobileLogBtn.addEventListener('click', () => toggleScale('log'));
  dom.mobileAutoBtn.addEventListener('click', () => chartEngine.fitContent());

  // Mobile dock buttons
  dom.mobileMarketsBtn.addEventListener('click', () => openMarketsSheet(false));
  dom.mobileIndicatorsBtn.addEventListener('click', openIndicatorsSheet);
  dom.mobileStyleBtn.addEventListener('click', openStyleSheet);
  dom.mobileSettingsBtn.addEventListener('click', openSettingsSheet);

  // Sheet dismiss
  dom.sheetClose.addEventListener('click', closeSheet);
  dom.sheetBackdrop.addEventListener('click', (evt) => {
    if (evt.target === dom.sheetBackdrop) closeSheet();
  });

  dom.retryBtn.addEventListener('click', () => loadActiveMarket());

  // Keyboard shortcuts (desktop)
  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && appState.activeSheet) {
      closeSheet();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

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

  // PWA install prompt capture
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

  // Instant boot from local cache
  const cached = syncClient.getCachedState();
  if (cached) Object.assign(appState, cached);

  applyDocumentTheme(appState.theme);
  renderIntervalButtons();
  renderToolbarStates();

  chartEngine = new ChartEngine({
    mainContainer: dom.mainChart,
    subpanesContainer: dom.subpanesContainer,
    onCrosshair: updateCrosshairHud,
    onLiveTick: (bar) => {
      if (appState.meta) {
        updateHeaderQuote(bar.close, appState.meta.prevClose);
      }
    },
    onStreamState: updateStreamBadge,
    onEditIndicator: openEditIndicatorSheet,
    onToggleIndicator: toggleIndicator,
    onRemoveIndicator: removeIndicator,
  });

  chartEngine.setTheme(appState.theme);
  chartEngine.setChartType(appState.chartType);
  chartEngine.setShowVolume(appState.showVolume);
  chartEngine.setPriceScaleMode(appState.priceScaleMode);
  chartEngine.setIndicators(appState.indicators);

  // Pull latest cloud workspace state & open live SSE sync stream
  try {
    const remote = await syncClient.loadState();
    if (remote) {
      Object.assign(appState, remote);
      applyDocumentTheme(appState.theme);
      chartEngine.setTheme(appState.theme);
      chartEngine.setChartType(appState.chartType);
      chartEngine.setShowVolume(appState.showVolume);
      chartEngine.setPriceScaleMode(appState.priceScaleMode);
      chartEngine.setIndicators(appState.indicators);
      renderIntervalButtons();
      renderToolbarStates();
    }
    syncClient.connectStream();
  } catch (err) {
    if (err?.status === 401) {
      showAuthScreen();
      return;
    }
  }

  await Promise.all([loadMarketsCatalog(), loadActiveMarket()]);

  // Refresh sidebar watchlist prices periodically
  clearInterval(quotePollTimer);
  quotePollTimer = setInterval(() => {
    if (!document.hidden && !dom.marketsSidebar.classList.contains('collapsed')) {
      pollVisibleQuotes();
    }
  }, 20_000);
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
    // Offline fallback — continue with local cache
  }

  await startWorkspace();
}

init();
