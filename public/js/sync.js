/**
 * Multi-device workspace sync client (localStorage cache + REST + live SSE push).
 */

const WORKSPACE_STORAGE_KEY = 'pulsecharts_workspace_id';
const STATE_CACHE_PREFIX = 'pulsecharts_state_v1_';

function makeClientId() {
  return `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export class SyncClient {
  constructor({ onRemoteState, onStatus }) {
    this.clientId = makeClientId();
    this.workspaceId = this.resolveInitialWorkspace();
    this.onRemoteState = onRemoteState;
    this.onStatus = onStatus;
    this.eventSource = null;
    this.saveTimer = null;
    this.pendingPatch = {};
  }

  resolveInitialWorkspace() {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('workspace');
    if (fromUrl) {
      const cleaned = fromUrl.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'default';
      localStorage.setItem(WORKSPACE_STORAGE_KEY, cleaned);
      return cleaned;
    }
    return localStorage.getItem(WORKSPACE_STORAGE_KEY) || 'default';
  }

  setWorkspace(rawId) {
    const cleaned = String(rawId || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'default';
    this.workspaceId = cleaned;
    localStorage.setItem(WORKSPACE_STORAGE_KEY, cleaned);
    this.disconnect();
    return this.workspaceId;
  }

  getCachedState() {
    try {
      const raw = localStorage.getItem(STATE_CACHE_PREFIX + this.workspaceId);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  cacheState(state) {
    try {
      localStorage.setItem(STATE_CACHE_PREFIX + this.workspaceId, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  async loadState() {
    this.onStatus?.('syncing');
    try {
      const res = await fetch(`/api/state?workspace=${encodeURIComponent(this.workspaceId)}`);
      if (res.status === 401) throw Object.assign(new Error('Unauthorized'), { status: 401 });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { state } = await res.json();
      this.cacheState(state);
      this.onStatus?.('synced');
      return state;
    } catch (err) {
      if (err?.status === 401) throw err;
      this.onStatus?.('offline');
      return this.getCachedState();
    }
  }

  connectStream() {
    this.disconnect();
    const url = `/api/sync-stream?workspace=${encodeURIComponent(this.workspaceId)}&clientId=${encodeURIComponent(this.clientId)}`;
    const es = new EventSource(url);
    this.eventSource = es;

    es.addEventListener('connected', () => {
      this.onStatus?.('synced');
    });

    es.addEventListener('state', (evt) => {
      try {
        const { state, senderId } = JSON.parse(evt.data);
        if (senderId === this.clientId) return;
        this.cacheState(state);
        this.onRemoteState?.(state);
      } catch {
        // Ignore malformed messages
      }
    });

    es.onerror = () => {
      this.onStatus?.('reconnecting');
    };
  }

  disconnect() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  queueSave(patch, fullStateSnapshot) {
    if (fullStateSnapshot) this.cacheState(fullStateSnapshot);
    this.pendingPatch = { ...this.pendingPatch, ...patch };
    clearTimeout(this.saveTimer);
    this.onStatus?.('saving');
    this.saveTimer = setTimeout(() => this.flush(), 320);
  }

  async flush() {
    const patch = this.pendingPatch;
    this.pendingPatch = {};
    if (!Object.keys(patch).length) return;
    try {
      const res = await fetch(`/api/state?workspace=${encodeURIComponent(this.workspaceId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Id': this.clientId,
        },
        body: JSON.stringify({ patch }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { state } = await res.json();
      this.cacheState(state);
      this.onStatus?.('synced');
    } catch {
      this.onStatus?.('offline');
    }
  }
}
