import { formatPrice } from './chartEngine.js';

export const DRAWING_TOOLS = [
  { id: 'cursor', label: 'Cursor', hint: 'Pan, zoom & select drawings', points: 0, key: 'Esc' },
  { id: 'trend', label: 'Trend Line', hint: 'Tap start and end point', points: 2, key: 'Alt+T' },
  { id: 'ray', label: 'Trend Ray', hint: 'Tap origin and direction', points: 2, key: '' },
  { id: 'hline', label: 'Horizontal Level', hint: 'Tap price level', points: 1, key: 'Alt+H' },
  { id: 'hray', label: 'Horizontal Ray', hint: 'Tap start point', points: 1, key: 'Alt+J' },
  { id: 'vline', label: 'Vertical Line', hint: 'Tap bar timestamp', points: 1, key: 'Alt+V' },
  { id: 'rect', label: 'Price Zone', hint: 'Tap opposite corners', points: 2, key: 'Alt+Shift+R' },
  { id: 'fib', label: 'Fib Retracement', hint: 'Tap swing high/low & opposite', points: 2, key: 'Alt+F' },
];

export const DRAWING_COLORS = [
  '#38bdf8',
  '#f59e0b',
  '#26a69a',
  '#ef5350',
  '#e2e8f0',
  '#2dd4bf',
  '#fb923c',
  '#60a5fa',
];

const DEFAULT_TOOL_COLOR = {
  trend: '#38bdf8',
  ray: '#38bdf8',
  hline: '#f59e0b',
  hray: '#f59e0b',
  vline: '#94a3b8',
  rect: '#38bdf8',
  fib: '#94a3b8',
};

const FIB_LEVELS = [
  { ratio: 0, label: '0', color: '#94a3b8' },
  { ratio: 0.236, label: '0.236', color: '#ef5350' },
  { ratio: 0.382, label: '0.382', color: '#f59e0b' },
  { ratio: 0.5, label: '0.5', color: '#26a69a' },
  { ratio: 0.618, label: '0.618', color: '#38bdf8' },
  { ratio: 0.786, label: '0.786', color: '#60a5fa' },
  { ratio: 1, label: '1', color: '#94a3b8' },
];

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#38bdf8').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(56, 189, 248, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distToRay(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, ((px - x1) * dx + (py - y1) * dy) / lenSq);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

class DrawingsPrimitive {
  constructor(controller) {
    this.controller = controller;
    this.requestUpdate = null;
    this.views = [
      {
        zOrder: () => 'top',
        renderer: () => ({
          draw: (target) => {
            target.useMediaCoordinateSpace(({ context, mediaSize }) => {
              this.controller.render(context, mediaSize);
            });
          },
        }),
      },
    ];
  }

  attached({ requestUpdate }) {
    this.requestUpdate = requestUpdate;
  }

  detached() {
    this.requestUpdate = null;
  }

  updateAllViews() {}

  paneViews() {
    return this.views;
  }
}

export class DrawingsController {
  constructor(engine, { onDrawingsChange, onSelectionChange, onToolChange, onPickReplayBar }) {
    this.engine = engine;
    this.onDrawingsChange = onDrawingsChange;
    this.onSelectionChange = onSelectionChange;
    this.onToolChange = onToolChange;
    this.onPickReplayBar = onPickReplayBar;

    this.items = [];
    this.tool = 'cursor';
    this.magnet = false;
    this.replayPickMode = false;
    this.selectedId = null;

    this.placing = null; // { drawing, startScreen: { x, y }, movedFar: boolean }
    this.dragging = null; // { id, mode: 'handle'|'move', handleIndex, origPoints, startPoint, pointerId }
    this.hoverPoint = null;
    this.attachedSeries = null;
    this.primitive = new DrawingsPrimitive(this);

    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);

    const el = this.engine.mainContainer;
    el.addEventListener('pointerdown', this.handlePointerDown, true);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  attachToSeries(series) {
    if (this.attachedSeries && this.attachedSeries !== series) {
      try {
        this.attachedSeries.detachPrimitive(this.primitive);
      } catch {
        // old series already disposed
      }
    }
    this.attachedSeries = series;
    if (series) {
      series.attachPrimitive(this.primitive);
    }
    this.redraw();
  }

  setItems(items) {
    this.items = Array.isArray(items) ? structuredClone(items) : [];
    if (this.selectedId && !this.items.some((d) => d.id === this.selectedId)) {
      this.select(null);
    }
    this.redraw();
  }

  setMagnet(enabled) {
    this.magnet = Boolean(enabled);
  }

  setReplayPickMode(active) {
    this.replayPickMode = Boolean(active);
    if (active) {
      this.placing = null;
      this.dragging = null;
      this.setTool('cursor', { silent: true });
    }
    this.updateChartInteractionLock();
    this.engine.mainContainer.classList.toggle('replay-pick-mode', this.replayPickMode);
    this.redraw();
  }

  setTool(tool, { silent = false } = {}) {
    this.tool = DRAWING_TOOLS.some((t) => t.id === tool) ? tool : 'cursor';
    this.placing = null;
    this.hoverPoint = null;
    if (this.tool !== 'cursor') {
      this.select(null);
    }
    this.updateChartInteractionLock();
    this.engine.mainContainer.classList.toggle('drawing-active', this.tool !== 'cursor');
    if (!silent) this.onToolChange?.(this.tool, this.getStatusHint());
    this.redraw();
  }

  getStatusHint() {
    const def = DRAWING_TOOLS.find((t) => t.id === this.tool);
    if (!def || def.id === 'cursor') return '';
    if (this.placing && def.points === 2) return `${def.label} — Tap second point`;
    return `${def.label} — ${def.hint}`;
  }

  updateChartInteractionLock() {
    const locked = this.tool !== 'cursor' || Boolean(this.dragging) || this.replayPickMode;
    this.engine.setInteractive(!locked);
  }

  select(id) {
    this.selectedId = id;
    const selected = this.items.find((d) => d.id === id) || null;
    this.onSelectionChange?.(selected);
    this.redraw();
  }

  getSelected() {
    return this.items.find((d) => d.id === this.selectedId) || null;
  }

  updateSelected(patch) {
    if (!this.selectedId) return;
    this.items = this.items.map((d) => (d.id === this.selectedId ? { ...d, ...patch } : d));
    this.commit();
    this.onSelectionChange?.(this.getSelected());
  }

  cloneSelected() {
    const sel = this.getSelected();
    if (!sel) return;
    const candles = this.engine.candles;
    const stepPrice = candles.length ? (candles[candles.length - 1].high - candles[candles.length - 1].low) || 1 : 1;
    const cloned = {
      ...structuredClone(sel),
      id: `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      points: sel.points.map((pt) => ({ ...pt, price: pt.price + stepPrice * 0.5 })),
    };
    this.items = [...this.items, cloned];
    this.selectedId = cloned.id;
    this.commit();
    this.onSelectionChange?.(cloned);
  }

  deleteSelected() {
    if (!this.selectedId) return;
    this.items = this.items.filter((d) => d.id !== this.selectedId);
    this.selectedId = null;
    this.commit();
    this.onSelectionChange?.(null);
  }

  clearAll() {
    if (!this.items.length) return;
    this.items = [];
    this.selectedId = null;
    this.placing = null;
    this.commit();
    this.onSelectionChange?.(null);
  }

  commit() {
    this.redraw();
    this.onDrawingsChange?.(structuredClone(this.items));
  }

  redraw() {
    this.primitive.requestUpdate?.();
  }

  // ---- Coordinate Conversion ----

  getBarStepSec() {
    const candles = this.engine.candles;
    if (candles.length < 2) return 3600;
    const diffs = [];
    const start = Math.max(1, candles.length - 20);
    for (let i = start; i < candles.length; i++) {
      const d = candles[i].time - candles[i - 1].time;
      if (d > 0) diffs.push(d);
    }
    diffs.sort((a, b) => a - b);
    return diffs[Math.floor(diffs.length / 2)] || 3600;
  }

  xToTime(x) {
    const candles = this.engine.candles;
    if (!candles.length) return null;
    const logical = this.engine.mainChart.timeScale().coordinateToLogical(x);
    if (logical == null) return null;
    const idx = Math.round(logical);
    const step = this.getBarStepSec();
    if (idx < 0) return candles[0].time + idx * step;
    if (idx >= candles.length) return candles[candles.length - 1].time + (idx - (candles.length - 1)) * step;
    return candles[idx].time;
  }

  timeToX(time) {
    const ts = this.engine.mainChart.timeScale();
    const direct = ts.timeToCoordinate(time);
    if (direct != null) return direct;

    const candles = this.engine.candles;
    if (!candles.length) return null;
    const step = this.getBarStepSec();

    if (time <= candles[0].time) {
      const offset = (time - candles[0].time) / step;
      return ts.logicalToCoordinate(offset);
    }
    const lastIdx = candles.length - 1;
    if (time >= candles[lastIdx].time) {
      const offset = (time - candles[lastIdx].time) / step;
      return ts.logicalToCoordinate(lastIdx + offset);
    }

    // Binary search nearest candle (handles switching between timeframes)
    let lo = 0;
    let hi = lastIdx;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time === time) return ts.logicalToCoordinate(mid);
      if (candles[mid].time < time) lo = mid + 1;
      else hi = mid - 1;
    }
    const left = Math.max(0, hi);
    const right = Math.min(lastIdx, lo);
    const span = candles[right].time - candles[left].time;
    const frac = span > 0 ? (time - candles[left].time) / span : 0;
    return ts.logicalToCoordinate(left + frac);
  }

  yToPrice(y) {
    if (!this.attachedSeries) return null;
    return this.attachedSeries.coordinateToPrice(y);
  }

  priceToY(price) {
    if (!this.attachedSeries) return null;
    return this.attachedSeries.priceToCoordinate(price);
  }

  screenToPoint(x, y, applyMagnet = false) {
    const time = this.xToTime(x);
    let price = this.yToPrice(y);
    if (time == null || price == null || !Number.isFinite(price)) return null;

    if (applyMagnet) {
      const candle = this.findNearestCandle(time);
      if (candle) {
        const candidates = [candle.open, candle.high, candle.low, candle.close];
        let bestPrice = price;
        let bestDist = Infinity;
        for (const p of candidates) {
          const cy = this.priceToY(p);
          if (cy == null) continue;
          const dist = Math.abs(cy - y);
          if (dist < bestDist) {
            bestDist = dist;
            bestPrice = p;
          }
        }
        if (bestDist < 42) price = bestPrice;
      }
    }
    return { time, price };
  }

  findNearestCandle(time) {
    const candles = this.engine.candles;
    if (!candles.length) return null;
    let lo = 0;
    let hi = candles.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time === time) return candles[mid];
      if (candles[mid].time < time) lo = mid + 1;
      else hi = mid - 1;
    }
    const i1 = Math.max(0, Math.min(candles.length - 1, hi));
    const i2 = Math.max(0, Math.min(candles.length - 1, lo));
    return Math.abs(candles[i1].time - time) <= Math.abs(candles[i2].time - time) ? candles[i1] : candles[i2];
  }

  getLocalCoords(evt) {
    const rect = this.engine.mainContainer.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top, width: rect.width, height: rect.height };
  }

  // ---- Hit Testing ----

  hitTest(x, y, radius) {
    // Check handles of selected drawing first
    const sel = this.getSelected();
    if (sel) {
      for (let i = 0; i < sel.points.length; i++) {
        const px = this.timeToX(sel.points[i].time);
        const py = this.priceToY(sel.points[i].price);
        if (px != null && py != null && Math.hypot(x - px, y - py) <= radius + 4) {
          return { id: sel.id, mode: 'handle', handleIndex: i };
        }
      }
    }

    // Check drawings top-down
    for (let idx = this.items.length - 1; idx >= 0; idx--) {
      const d = this.items[idx];
      const pts = d.points.map((pt) => ({ x: this.timeToX(pt.time), y: this.priceToY(pt.price) }));
      if (pts.some((p) => p.x == null || p.y == null)) continue;

      if (d.type === 'hline') {
        if (Math.abs(y - pts[0].y) <= radius) return { id: d.id, mode: 'move' };
      } else if (d.type === 'hray') {
        if (x >= pts[0].x - radius && Math.abs(y - pts[0].y) <= radius) return { id: d.id, mode: 'move' };
      } else if (d.type === 'vline') {
        if (Math.abs(x - pts[0].x) <= radius) return { id: d.id, mode: 'move' };
      } else if (d.type === 'trend' && pts.length >= 2) {
        if (distToSegment(x, y, pts[0].x, pts[0].y, pts[1].x, pts[1].y) <= radius) {
          return { id: d.id, mode: 'move' };
        }
      } else if (d.type === 'ray' && pts.length >= 2) {
        if (distToRay(x, y, pts[0].x, pts[0].y, pts[1].x, pts[1].y) <= radius) {
          return { id: d.id, mode: 'move' };
        }
      } else if (d.type === 'rect' && pts.length >= 2) {
        const minX = Math.min(pts[0].x, pts[1].x);
        const maxX = Math.max(pts[0].x, pts[1].x);
        const minY = Math.min(pts[0].y, pts[1].y);
        const maxY = Math.max(pts[0].y, pts[1].y);
        const inside = x >= minX - radius && x <= maxX + radius && y >= minY - radius && y <= maxY + radius;
        if (inside) return { id: d.id, mode: 'move' };
      } else if (d.type === 'fib' && pts.length >= 2) {
        const minX = Math.min(pts[0].x, pts[1].x);
        const maxX = Math.max(pts[0].x, pts[1].x);
        if (x >= minX - radius && x <= maxX + radius) {
          const p0 = d.points[0].price;
          const p1 = d.points[1].price;
          for (const lvl of FIB_LEVELS) {
            const ly = this.priceToY(p1 + (p0 - p1) * lvl.ratio);
            if (ly != null && Math.abs(y - ly) <= radius) return { id: d.id, mode: 'move' };
          }
        }
      }
    }
    return null;
  }

  // ---- Pointer Handlers ----

  handlePointerDown(evt) {
    if (evt.button !== 0 && evt.pointerType === 'mouse') return;
    // Ignore clicks on HUD buttons overlaying the chart
    if (evt.target.closest('button, input, .chart-hud, .subpane, .floating-draw-bar, .replay-bar')) return;

    const { x, y, width } = this.getLocalCoords(evt);
    // Ignore clicks inside the right price axis gutter (~65px)
    if (x > width - 62) return;

    if (this.replayPickMode) {
      const time = this.xToTime(x);
      if (time != null) {
        evt.preventDefault();
        evt.stopPropagation();
        this.onPickReplayBar?.(time);
      }
      return;
    }

    const hitRadius = evt.pointerType === 'touch' ? 18 : 9;

    // 1. Drawing creation mode
    if (this.tool !== 'cursor') {
      evt.preventDefault();
      evt.stopPropagation();
      const pt = this.screenToPoint(x, y, this.magnet);
      if (!pt) return;
      const def = DRAWING_TOOLS.find((t) => t.id === this.tool);
      if (!def) return;

      if (def.points === 1) {
        const drawing = {
          id: `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          type: this.tool,
          points: [pt],
          color: DEFAULT_TOOL_COLOR[this.tool] || '#38bdf8',
          width: 2,
        };
        this.items = [...this.items, drawing];
        this.selectedId = drawing.id;
        this.setTool('cursor');
        this.commit();
        this.onSelectionChange?.(drawing);
        return;
      }

      // 2-point drawing
      if (!this.placing) {
        const drawing = {
          id: `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          type: this.tool,
          points: [pt, { ...pt }],
          color: DEFAULT_TOOL_COLOR[this.tool] || '#38bdf8',
          width: 2,
        };
        this.placing = {
          drawing,
          startScreen: { x, y },
          movedFar: false,
          pointerId: evt.pointerId,
        };
        this.onToolChange?.(this.tool, this.getStatusHint());
        this.redraw();
      } else {
        // Second tap/click finishes the 2-point drawing
        this.placing.drawing.points[1] = pt;
        const finished = this.placing.drawing;
        this.placing = null;
        this.items = [...this.items, finished];
        this.selectedId = finished.id;
        this.setTool('cursor');
        this.commit();
        this.onSelectionChange?.(finished);
      }
      return;
    }

    // 2. Cursor mode: select or drag existing drawing
    const hit = this.hitTest(x, y, hitRadius);
    if (hit) {
      evt.preventDefault();
      evt.stopPropagation();
      this.select(hit.id);
      const startPt = this.screenToPoint(x, y, false);
      const target = this.getSelected();
      if (startPt && target) {
        this.dragging = {
          id: hit.id,
          mode: hit.mode,
          handleIndex: hit.handleIndex ?? 0,
          origPoints: structuredClone(target.points),
          startPoint: startPt,
          pointerId: evt.pointerId,
          moved: false,
        };
        this.updateChartInteractionLock();
      }
    } else if (this.selectedId) {
      this.select(null);
    }
  }

  handlePointerMove(evt) {
    const rect = this.engine.mainContainer.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;

    // Live rubber-band preview while placing a 2-point drawing
    if (this.placing) {
      const pt = this.screenToPoint(x, y, this.magnet);
      if (pt) {
        this.placing.drawing.points[1] = pt;
        if (Math.hypot(x - this.placing.startScreen.x, y - this.placing.startScreen.y) > 22) {
          this.placing.movedFar = true;
        }
        this.redraw();
      }
      return;
    }

    // Hover preview dot when a drawing tool is armed (desktop)
    if (this.tool !== 'cursor' && evt.pointerType === 'mouse') {
      if (x >= 0 && y >= 0 && x <= rect.width - 62 && y <= rect.height) {
        this.hoverPoint = this.screenToPoint(x, y, this.magnet);
        this.redraw();
      } else if (this.hoverPoint) {
        this.hoverPoint = null;
        this.redraw();
      }
      return;
    }

    // Dragging a selected drawing handle or body
    if (this.dragging && evt.pointerId === this.dragging.pointerId) {
      const pt = this.screenToPoint(x, y, this.dragging.mode === 'handle' && this.magnet);
      if (!pt) return;
      const target = this.items.find((d) => d.id === this.dragging.id);
      if (!target) return;

      this.dragging.moved = true;
      if (this.dragging.mode === 'handle') {
        target.points[this.dragging.handleIndex] = pt;
      } else {
        const dt = pt.time - this.dragging.startPoint.time;
        const dp = pt.price - this.dragging.startPoint.price;
        target.points = this.dragging.origPoints.map((orig) => ({
          time: orig.time + dt,
          price: orig.price + dp,
        }));
      }
      this.redraw();
    }
  }

  handlePointerUp(evt) {
    // Allow press-drag-release on touch/mouse to finish a 2-point drawing cleanly in one gesture
    if (this.placing && evt.pointerId === this.placing.pointerId && this.placing.movedFar) {
      const finished = this.placing.drawing;
      this.placing = null;
      this.items = [...this.items, finished];
      this.selectedId = finished.id;
      this.setTool('cursor');
      this.commit();
      this.onSelectionChange?.(finished);
      return;
    }

    if (this.dragging && evt.pointerId === this.dragging.pointerId) {
      const wasMoved = this.dragging.moved;
      this.dragging = null;
      this.updateChartInteractionLock();
      if (wasMoved) {
        this.commit();
      }
    }
  }

  // ---- Canvas Rendering ----

  render(ctx, mediaSize) {
    const all = this.placing ? [...this.items, this.placing.drawing] : this.items;
    const width = mediaSize.width;
    const height = mediaSize.height;
    const precision = this.engine.precision ?? 2;

    ctx.save();
    for (const d of all) {
      const isSelected = d.id === this.selectedId || (this.placing && d.id === this.placing.drawing.id);
      this.drawItem(ctx, d, width, height, precision, isSelected);
    }

    // Magnet / armed hover cursor preview dot
    if (this.hoverPoint && this.tool !== 'cursor' && !this.placing) {
      const hx = this.timeToX(this.hoverPoint.time);
      const hy = this.priceToY(this.hoverPoint.price);
      if (hx != null && hy != null) {
        ctx.beginPath();
        ctx.arc(hx, hy, this.magnet ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = this.magnet ? 'rgba(56, 189, 248, 0.35)' : 'rgba(241, 245, 249, 0.25)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawHandle(ctx, x, y, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0e14';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color || '#38bdf8';
    ctx.stroke();
    ctx.restore();
  }

  drawPricePill(ctx, y, width, priceText, color) {
    ctx.save();
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    const padX = 6;
    const textW = ctx.measureText(priceText).width;
    const boxW = textW + padX * 2;
    const boxH = 18;
    const x = Math.max(4, width - boxW - 6);
    const by = y - boxH / 2;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, by, boxW, boxH, 4);
    ctx.fill();

    ctx.fillStyle = '#0b0e14';
    ctx.textBaseline = 'middle';
    ctx.fillText(priceText, x + padX, y + 0.5);
    ctx.restore();
  }

  drawItem(ctx, d, width, height, precision, isSelected) {
    const color = d.color || '#38bdf8';
    const lw = d.width || 2;
    const pts = d.points.map((pt) => ({ x: this.timeToX(pt.time), y: this.priceToY(pt.price), ...pt }));
    if (pts.some((p) => p.x == null || p.y == null)) return;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? lw + 0.6 : lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (d.type === 'hline') {
      const y = Math.round(pts[0].y) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      this.drawPricePill(ctx, y, width, formatPrice(pts[0].price, precision), color);
      if (isSelected) this.drawHandle(ctx, pts[0].x, y, color);
    } else if (d.type === 'hray') {
      const y = Math.round(pts[0].y) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      this.drawPricePill(ctx, y, width, formatPrice(pts[0].price, precision), color);
      if (isSelected) this.drawHandle(ctx, pts[0].x, y, color);
    } else if (d.type === 'vline') {
      const x = Math.round(pts[0].x) + 0.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
      ctx.setLineDash([]);
      if (isSelected) this.drawHandle(ctx, x, pts[0].y, color);
    } else if (d.type === 'trend' && pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      if (isSelected) {
        this.drawHandle(ctx, pts[0].x, pts[0].y, color);
        this.drawHandle(ctx, pts[1].x, pts[1].y, color);
      }
    } else if (d.type === 'ray' && pts.length >= 2) {
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const len = Math.hypot(dx, dy);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (len > 0.5) {
        const scale = Math.max(width, height) * 2 / len;
        ctx.lineTo(pts[0].x + dx * scale, pts[0].y + dy * scale);
      } else {
        ctx.lineTo(pts[1].x, pts[1].y);
      }
      ctx.stroke();
      if (isSelected) {
        this.drawHandle(ctx, pts[0].x, pts[0].y, color);
        this.drawHandle(ctx, pts[1].x, pts[1].y, color);
      }
    } else if (d.type === 'rect' && pts.length >= 2) {
      const x = Math.min(pts[0].x, pts[1].x);
      const y = Math.min(pts[0].y, pts[1].y);
      const w = Math.abs(pts[1].x - pts[0].x);
      const h = Math.abs(pts[1].y - pts[0].y);
      ctx.fillStyle = hexToRgba(color, 0.14);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      if (isSelected) {
        this.drawHandle(ctx, pts[0].x, pts[0].y, color);
        this.drawHandle(ctx, pts[1].x, pts[1].y, color);
      }
    } else if (d.type === 'fib' && pts.length >= 2) {
      const minX = Math.min(pts[0].x, pts[1].x);
      const maxX = Math.max(pts[0].x, pts[1].x);
      const spanW = Math.max(60, maxX - minX);
      const p0 = pts[0].price;
      const p1 = pts[1].price;

      // Subtle anchor diagonal
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft golden-zone shading between 0.382 and 0.618
      const y382 = this.priceToY(p1 + (p0 - p1) * 0.382);
      const y618 = this.priceToY(p1 + (p0 - p1) * 0.618);
      if (y382 != null && y618 != null) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.fillRect(minX, Math.min(y382, y618), spanW, Math.abs(y618 - y382));
      }

      ctx.font = '500 10.5px "JetBrains Mono", monospace';
      for (const lvl of FIB_LEVELS) {
        const price = p1 + (p0 - p1) * lvl.ratio;
        const y = this.priceToY(price);
        if (y == null) continue;
        const yy = Math.round(y) + 0.5;
        ctx.strokeStyle = lvl.color;
        ctx.lineWidth = lvl.ratio === 0.5 || lvl.ratio === 0.618 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(minX, yy);
        ctx.lineTo(minX + spanW, yy);
        ctx.stroke();

        ctx.fillStyle = lvl.color;
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${lvl.label} (${formatPrice(price, precision)})`, minX + 4, yy - 2);
      }

      if (isSelected) {
        this.drawHandle(ctx, pts[0].x, pts[0].y, color);
        this.drawHandle(ctx, pts[1].x, pts[1].y, color);
      }
    }

    ctx.restore();
  }

  dispose() {
    const el = this.engine.mainContainer;
    el.removeEventListener('pointerdown', this.handlePointerDown, true);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    if (this.attachedSeries) {
      try {
        this.attachedSeries.detachPrimitive(this.primitive);
      } catch {
        // ignore
      }
    }
  }
}
