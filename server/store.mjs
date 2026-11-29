import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_STATE = {
  version: 1,
  updatedAt: 0,
  symbol: 'BTC-USD',
  interval: '1h',
  chartType: 'candles',
  theme: 'obsidian',
  showVolume: true,
  priceScaleMode: 'normal', // normal | log | percentage
  indicators: [
    { id: 'ema-20', type: 'ema', visible: true, params: { length: 20 }, color: '#38bdf8' },
    { id: 'ema-50', type: 'ema', visible: true, params: { length: 50 }, color: '#f59e0b' },
    { id: 'rsi-14', type: 'rsi', visible: true, params: { length: 14 }, color: '#22c55e' },
  ],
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
      const merged = { ...DEFAULT_STATE, ...parsed };
      this.memory.set(id, merged);
      return merged;
    } catch {
      const fresh = { ...DEFAULT_STATE, updatedAt: Date.now() };
      this.memory.set(id, fresh);
      return fresh;
    }
  }

  async saveState(rawWorkspaceId = 'default', patch = {}, senderId = null) {
    const id = sanitizeWorkspaceId(rawWorkspaceId);
    const current = await this.getState(id);

    const next = {
      ...current,
      ...patch,
      version: (current.version || 0) + 1,
      updatedAt: Date.now(),
    };

    // Guard arrays and scalar shapes
    if (!Array.isArray(next.indicators)) next.indicators = current.indicators;
    if (!Array.isArray(next.favorites)) next.favorites = current.favorites;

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
