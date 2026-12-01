import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_CHARTS = [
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
    indicators: [
      { id: 'ema-20-2', type: 'ema', visible: true, params: { length: 20 }, color: '#38bdf8' },
    ],
  },
  {
    symbol: 'EURUSD=X',
    interval: '1h',
    chartType: 'candles',
    showVolume: false,
    priceScaleMode: 'normal',
    indicators: [
      { id: 'bb-20-3', type: 'bb', visible: true, params: { length: 20, mult: 2 }, color: '#38bdf8' },
    ],
  },
  {
    symbol: 'GC=F',
    interval: '4h',
    chartType: 'candles',
    showVolume: true,
    priceScaleMode: 'normal',
    indicators: [
      { id: 'ema-50-4', type: 'ema', visible: true, params: { length: 50 }, color: '#f59e0b' },
    ],
  },
];

export const DEFAULT_PAPER = {
  startingBalance: 100000,
  cash: 100000,
  positions: [],
  orders: [],
  history: [],
};

export const DEFAULT_STATE = {
  version: 3,
  updatedAt: 0,
  theme: 'obsidian',
  layout: '1', // '1' | '2h' | '2v' | '2x2'
  activeChartIndex: 0,
  layoutSync: { symbol: false, interval: false, crosshair: true },
  magnet: false,
  charts: DEFAULT_CHARTS,
  drawings: {}, // { [symbol]: [{ id, type, points: [{ time, price }], color, width }] }
  alerts: [], // [{ id, symbol, condition, price, frequency, active, note, createdAt, lastTriggeredAt }]
  alertLog: [], // [{ id, alertId, symbol, condition, price, triggeredPrice, note, triggeredAt }]
  paper: DEFAULT_PAPER,
  favorites: [
    'BTC-USD',
    'ETH-USD',
    'SOL-USD',
    'NVDA',
    'AAPL',
    'SPY',
    'QQQ',
    'EURUSD=X',
    'GC=F',
    '^GSPC',
  ],
};

function sanitizeWorkspaceId(raw) {
  const cleaned = String(raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return cleaned || 'default';
}

function normalizePaper(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    startingBalance: Number.isFinite(Number(src.startingBalance)) ? Number(src.startingBalance) : 100000,
    cash: Number.isFinite(Number(src.cash)) ? Number(src.cash) : 100000,
    positions: Array.isArray(src.positions) ? src.positions : [],
    orders: Array.isArray(src.orders) ? src.orders : [],
    history: Array.isArray(src.history) ? src.history.slice(0, 150) : [],
  };
}

function normalizeState(raw = {}) {
  const merged = {
    ...DEFAULT_STATE,
    ...raw,
    layoutSync: { ...DEFAULT_STATE.layoutSync, ...(raw.layoutSync || {}) },
    drawings: raw.drawings && typeof raw.drawings === 'object' && !Array.isArray(raw.drawings) ? raw.drawings : {},
    alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
    alertLog: Array.isArray(raw.alertLog) ? raw.alertLog.slice(0, 80) : [],
    paper: normalizePaper(raw.paper),
  };

  // Migrate v1 single-chart state cleanly into charts[0]
  if (!Array.isArray(raw.charts) || raw.charts.length === 0) {
    const charts = structuredClone(DEFAULT_CHARTS);
    if (raw.symbol) charts[0].symbol = raw.symbol;
    if (raw.interval) charts[0].interval = raw.interval;
    if (raw.chartType) charts[0].chartType = raw.chartType;
    if (raw.showVolume !== undefined) charts[0].showVolume = raw.showVolume;
    if (raw.priceScaleMode) charts[0].priceScaleMode = raw.priceScaleMode;
    if (Array.isArray(raw.indicators)) charts[0].indicators = raw.indicators;
    merged.charts = charts;
  } else {
    merged.charts = DEFAULT_CHARTS.map((def, idx) => ({
      ...structuredClone(def),
      ...(raw.charts[idx] || {}),
      indicators: Array.isArray(raw.charts[idx]?.indicators)
        ? raw.charts[idx].indicators
        : structuredClone(def.indicators),
    }));
  }

  if (!Array.isArray(merged.favorites)) merged.favorites = [...DEFAULT_STATE.favorites];
  if (!['1', '2h', '2v', '2x2'].includes(merged.layout)) merged.layout = '1';
  merged.activeChartIndex = Math.max(0, Math.min(3, Number(merged.activeChartIndex) || 0));
  return merged;
}

export class WorkspaceStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.memory = new Map();
    this.clients = new Map(); // workspaceId -> Set<res>
    this.writeQueues = new Map();
  }

  async init() {
    await fs.mkdir(this.dataDir, { recursive: true });
  }

  filePath(workspaceId) {
    return path.join(this.dataDir, `workspace-${sanitizeWorkspaceId(workspaceId)}.json`);
  }

  async getState(rawWorkspaceId = 'default') {
    const id = sanitizeWorkspaceId(rawWorkspaceId);
    if (this.memory.has(id)) return this.memory.get(id);

    const file = this.filePath(id);
    try {
      const raw = await fs.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      const merged = normalizeState(parsed);
      this.memory.set(id, merged);
      return merged;
    } catch {
      const fresh = normalizeState({ updatedAt: Date.now() });
      this.memory.set(id, fresh);
      return fresh;
    }
  }

  async saveState(rawWorkspaceId = 'default', patch = {}, senderId = null) {
    const id = sanitizeWorkspaceId(rawWorkspaceId);
    const current = await this.getState(id);

    const next = normalizeState({
      ...current,
      ...patch,
      drawings:
        patch.drawings && typeof patch.drawings === 'object'
          ? { ...current.drawings, ...patch.drawings }
          : current.drawings,
      layoutSync:
        patch.layoutSync && typeof patch.layoutSync === 'object'
          ? { ...current.layoutSync, ...patch.layoutSync }
          : current.layoutSync,
      paper:
        patch.paper && typeof patch.paper === 'object'
          ? { ...current.paper, ...patch.paper }
          : current.paper,
      version: (current.version || 0) + 1,
      updatedAt: Date.now(),
    });

    this.memory.set(id, next);

    // Serialize atomic disk writes per workspace
    const prevQueue = this.writeQueues.get(id) || Promise.resolve();
    const writeTask = prevQueue
      .catch(() => {})
      .then(async () => {
        const target = this.filePath(id);
        const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(next, null, 2), 'utf8');
        await fs.rename(tmp, target);
      });
    this.writeQueues.set(id, writeTask);
    await writeTask;

    this.broadcast(id, next, senderId);
    return next;
  }

  subscribe(rawWorkspaceId, res, clientId) {
    const id = sanitizeWorkspaceId(rawWorkspaceId);
    if (!this.clients.has(id)) this.clients.set(id, new Set());
    const entry = { res, clientId };
    this.clients.get(id).add(entry);

    return () => {
      const set = this.clients.get(id);
      if (set) {
        set.delete(entry);
        if (set.size === 0) this.clients.delete(id);
      }
    };
  }

  broadcast(workspaceId, state, senderId) {
    const set = this.clients.get(workspaceId);
    if (!set || set.size === 0) return;
    const payload = `event: state\ndata: ${JSON.stringify({ state, senderId })}\n\n`;
    for (const entry of set) {
      if (senderId && entry.clientId === senderId) continue;
      try {
        entry.res.write(payload);
      } catch {
        set.delete(entry);
      }
    }
  }
}
