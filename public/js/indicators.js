/**
 * PulseCharts Technical Indicator Engine
 * 16 built-in indicators: 10 price overlays + 6 synchronized oscillator sub-panes.
 */

export const INDICATOR_CATALOG = {
  // ---- Price Overlays ----
  sma: {
    type: 'sma',
    name: 'Simple Moving Average',
    shortName: 'SMA',
    category: 'overlay',
    defaultColor: '#38bdf8',
    defaultParams: { length: 20 },
    paramDefs: [{ key: 'length', label: 'Period', min: 2, max: 400, step: 1 }],
  },
  ema: {
    type: 'ema',
    name: 'Exponential Moving Average',
    shortName: 'EMA',
    category: 'overlay',
    defaultColor: '#f59e0b',
    defaultParams: { length: 20 },
    paramDefs: [{ key: 'length', label: 'Period', min: 2, max: 400, step: 1 }],
  },
  wma: {
    type: 'wma',
    name: 'Weighted Moving Average',
    shortName: 'WMA',
    category: 'overlay',
    defaultColor: '#14b8a6',
    defaultParams: { length: 20 },
    paramDefs: [{ key: 'length', label: 'Period', min: 2, max: 400, step: 1 }],
  },
  hma: {
    type: 'hma',
    name: 'Hull Moving Average',
    shortName: 'HMA',
    category: 'overlay',
    defaultColor: '#fb7185',
    defaultParams: { length: 21 },
    paramDefs: [{ key: 'length', label: 'Period', min: 4, max: 200, step: 1 }],
  },
  vwap: {
    type: 'vwap',
    name: 'VWAP (Session)',
    shortName: 'VWAP',
    category: 'overlay',
    defaultColor: '#eab308',
    defaultParams: {},
    paramDefs: [],
  },
  bb: {
    type: 'bb',
    name: 'Bollinger Bands',
    shortName: 'BB',
    category: 'overlay',
    defaultColor: '#38bdf8',
    defaultParams: { length: 20, mult: 2 },
    paramDefs: [
      { key: 'length', label: 'Period', min: 5, max: 200, step: 1 },
      { key: 'mult', label: 'StdDev', min: 0.5, max: 5, step: 0.1 },
    ],
  },
  kc: {
    type: 'kc',
    name: 'Keltner Channels',
    shortName: 'KC',
    category: 'overlay',
    defaultColor: '#2dd4bf',
    defaultParams: { length: 20, mult: 2 },
    paramDefs: [
      { key: 'length', label: 'Period', min: 5, max: 200, step: 1 },
      { key: 'mult', label: 'ATR Mult', min: 0.5, max: 5, step: 0.1 },
    ],
  },
  dc: {
    type: 'dc',
    name: 'Donchian Channels',
    shortName: 'DC',
    category: 'overlay',
    defaultColor: '#fb923c',
    defaultParams: { length: 20 },
    paramDefs: [{ key: 'length', label: 'Lookback', min: 5, max: 200, step: 1 }],
  },
  supertrend: {
    type: 'supertrend',
    name: 'Supertrend',
    shortName: 'ST',
    category: 'overlay',
    defaultColor: '#22c55e',
    defaultParams: { length: 10, mult: 3 },
    paramDefs: [
      { key: 'length', label: 'ATR Period', min: 2, max: 100, step: 1 },
      { key: 'mult', label: 'Multiplier', min: 0.5, max: 10, step: 0.1 },
    ],
  },
  psar: {
    type: 'psar',
    name: 'Parabolic SAR',
    shortName: 'PSAR',
    category: 'overlay',
    defaultColor: '#facc15',
    defaultParams: { step: 0.02, maxStep: 0.2 },
    paramDefs: [
      { key: 'step', label: 'Step', min: 0.005, max: 0.2, step: 0.005 },
      { key: 'maxStep', label: 'Max', min: 0.05, max: 0.5, step: 0.05 },
    ],
  },

  // ---- Oscillator Sub-Panes ----
  rsi: {
    type: 'rsi',
    name: 'Relative Strength Index',
    shortName: 'RSI',
    category: 'pane',
    defaultColor: '#22c55e',
    defaultParams: { length: 14 },
    paramDefs: [{ key: 'length', label: 'Period', min: 2, max: 100, step: 1 }],
    guides: [
      { value: 70, color: 'rgba(239, 83, 80, 0.45)' },
      { value: 50, color: 'rgba(148, 163, 184, 0.22)' },
      { value: 30, color: 'rgba(38, 166, 154, 0.45)' },
    ],
  },
  macd: {
    type: 'macd',
    name: 'MACD',
    shortName: 'MACD',
    category: 'pane',
    defaultColor: '#38bdf8',
    defaultParams: { fast: 12, slow: 26, signal: 9 },
    paramDefs: [
      { key: 'fast', label: 'Fast', min: 2, max: 100, step: 1 },
      { key: 'slow', label: 'Slow', min: 3, max: 200, step: 1 },
      { key: 'signal', label: 'Signal', min: 2, max: 50, step: 1 },
    ],
    guides: [{ value: 0, color: 'rgba(148, 163, 184, 0.28)' }],
  },
  stoch: {
    type: 'stoch',
    name: 'Stochastic Oscillator',
    shortName: 'Stoch',
    category: 'pane',
    defaultColor: '#38bdf8',
    defaultParams: { k: 14, d: 3, smooth: 3 },
    paramDefs: [
      { key: 'k', label: '%K', min: 2, max: 100, step: 1 },
      { key: 'smooth', label: 'Smooth', min: 1, max: 20, step: 1 },
      { key: 'd', label: '%D', min: 1, max: 20, step: 1 },
    ],
    guides: [
      { value: 80, color: 'rgba(239, 83, 80, 0.45)' },
      { value: 20, color: 'rgba(38, 166, 154, 0.45)' },
    ],
  },
  atr: {
    type: 'atr',
    name: 'Average True Range',
    shortName: 'ATR',
    category: 'pane',
    defaultColor: '#f59e0b',
    defaultParams: { length: 14 },
    paramDefs: [{ key: 'length', label: 'Period', min: 2, max: 100, step: 1 }],
  },
  obv: {
    type: 'obv',
    name: 'On-Balance Volume',
    shortName: 'OBV',
    category: 'pane',
    defaultColor: '#06b6d4',
    defaultParams: {},
    paramDefs: [],
  },
  cci: {
    type: 'cci',
    name: 'Commodity Channel Index',
    shortName: 'CCI',
    category: 'pane',
    defaultColor: '#fb923c',
    defaultParams: { length: 20 },
    paramDefs: [{ key: 'length', label: 'Period', min: 5, max: 100, step: 1 }],
    guides: [
      { value: 100, color: 'rgba(239, 83, 80, 0.45)' },
      { value: 0, color: 'rgba(148, 163, 184, 0.22)' },
      { value: -100, color: 'rgba(38, 166, 154, 0.45)' },
    ],
  },
};

export const INDICATOR_PRESETS = [
  {
    id: 'swing',
    name: 'Swing Trader',
    description: 'EMA 20 + EMA 50 + RSI 14',
    indicators: [
      { id: 'ema-20', type: 'ema', visible: true, params: { length: 20 }, color: '#38bdf8' },
      { id: 'ema-50', type: 'ema', visible: true, params: { length: 50 }, color: '#f59e0b' },
      { id: 'rsi-14', type: 'rsi', visible: true, params: { length: 14 }, color: '#22c55e' },
    ],
  },
  {
    id: 'intraday',
    name: 'Intraday Momentum',
    description: 'VWAP + EMA 9 + EMA 21 + MACD',
    indicators: [
      { id: 'vwap-1', type: 'vwap', visible: true, params: {}, color: '#eab308' },
      { id: 'ema-9', type: 'ema', visible: true, params: { length: 9 }, color: '#2dd4bf' },
      { id: 'ema-21', type: 'ema', visible: true, params: { length: 21 }, color: '#fb7185' },
      { id: 'macd-1', type: 'macd', visible: true, params: { fast: 12, slow: 26, signal: 9 }, color: '#38bdf8' },
    ],
  },
  {
    id: 'volatility',
    name: 'Volatility Breakout',
    description: 'Bollinger Bands + Supertrend + ATR',
    indicators: [
      { id: 'bb-20', type: 'bb', visible: true, params: { length: 20, mult: 2 }, color: '#38bdf8' },
      { id: 'st-10', type: 'supertrend', visible: true, params: { length: 10, mult: 3 }, color: '#22c55e' },
      { id: 'atr-14', type: 'atr', visible: true, params: { length: 14 }, color: '#f59e0b' },
    ],
  },
];

export const COLOR_PALETTE = [
  '#38bdf8',
  '#f59e0b',
  '#22c55e',
  '#fb7185',
  '#14b8a6',
  '#fb923c',
  '#eab308',
  '#60a5fa',
  '#e2e8f0',
];

export function formatIndicatorLabel(ind) {
  const meta = INDICATOR_CATALOG[ind.type];
  if (!meta) return ind.type.toUpperCase();
  const vals = Object.values(ind.params || {});
  return vals.length ? `${meta.shortName}(${vals.join(', ')})` : meta.shortName;
}

// ---- Math Helpers ----

function smaValues(values, length) {
  const n = Math.max(1, Math.round(length));
  const out = new Array(values.length).fill(null);
  let sum = 0;
  let valid = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v != null && Number.isFinite(v)) {
      sum += v;
      valid++;
    }
    if (i >= n) {
      const old = values[i - n];
      if (old != null && Number.isFinite(old)) {
        sum -= old;
        valid--;
      }
    }
    if (i >= n - 1 && valid === n) {
      out[i] = sum / n;
    }
  }
  return out;
}

function emaValues(values, length) {
  const n = Math.max(1, Math.round(length));
  const k = 2 / (n + 1);
  const out = new Array(values.length).fill(null);
  let ema = null;
  let seedSum = 0;
  let seedCount = 0;

  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (ema === null) {
      seedSum += v;
      seedCount++;
      if (seedCount === n) {
        ema = seedSum / n;
        out[i] = ema;
      }
    } else {
      ema = v * k + ema * (1 - k);
      out[i] = ema;
    }
  }
  return out;
}

function wmaValues(values, length) {
  const n = Math.max(1, Math.round(length));
  const denom = (n * (n + 1)) / 2;
  const out = new Array(values.length).fill(null);
  for (let i = n - 1; i < values.length; i++) {
    let sum = 0;
    let ok = true;
    for (let j = 0; j < n; j++) {
      const v = values[i - n + 1 + j];
      if (v == null || !Number.isFinite(v)) {
        ok = false;
        break;
      }
      sum += v * (j + 1);
    }
    if (ok) out[i] = sum / denom;
  }
  return out;
}

function trueRange(candles) {
  const tr = new Array(candles.length).fill(0);
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      tr[i] = c.high - c.low;
    } else {
      const prevClose = candles[i - 1].close;
      tr[i] = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
    }
  }
  return tr;
}

function rmaValues(values, length) {
  const n = Math.max(1, Math.round(length));
  const out = new Array(values.length).fill(null);
  let sum = 0;
  let prev = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null || !Number.isFinite(v)) continue;
    if (i < n) {
      sum += v;
      if (i === n - 1) {
        prev = sum / n;
        out[i] = prev;
      }
    } else if (prev !== null) {
      prev = (prev * (n - 1) + v) / n;
      out[i] = prev;
    }
  }
  return out;
}

function toSeriesData(candles, values) {
  const data = [];
  for (let i = 0; i < candles.length; i++) {
    const v = values[i];
    if (v != null && Number.isFinite(v)) {
      data.push({ time: candles[i].time, value: v });
    }
  }
  return data;
}

/**
 * Computes series descriptors for any registered indicator.
 * Returns array of { key, kind: 'line'|'histogram', color, lineWidth, lineStyle, data }
 */
export function computeIndicator(candles, ind) {
  if (!candles || !candles.length) return [];
  const closes = candles.map((c) => c.close);
  const p = ind.params || {};
  const color = ind.color || INDICATOR_CATALOG[ind.type]?.defaultColor || '#38bdf8';

  switch (ind.type) {
    case 'sma':
      return [{ key: 'main', kind: 'line', color, lineWidth: 2, data: toSeriesData(candles, smaValues(closes, p.length || 20)) }];

    case 'ema':
      return [{ key: 'main', kind: 'line', color, lineWidth: 2, data: toSeriesData(candles, emaValues(closes, p.length || 20)) }];

    case 'wma':
      return [{ key: 'main', kind: 'line', color, lineWidth: 2, data: toSeriesData(candles, wmaValues(closes, p.length || 20)) }];

    case 'hma': {
      const len = Math.max(4, Math.round(p.length || 21));
      const half = wmaValues(closes, Math.max(1, Math.floor(len / 2)));
      const full = wmaValues(closes, len);
      const diff = closes.map((_, i) => (half[i] != null && full[i] != null ? 2 * half[i] - full[i] : null));
      const hma = wmaValues(diff, Math.max(1, Math.round(Math.sqrt(len))));
      return [{ key: 'main', kind: 'line', color, lineWidth: 2, data: toSeriesData(candles, hma) }];
    }

    case 'vwap': {
      const out = [];
      let cumPV = 0;
      let cumV = 0;
      let lastDay = null;
      for (let i = 0; i < candles.length; i++) {
        const c = candles[i];
        const day = Math.floor(c.time / 86400);
        // Reset session daily for intraday bars; anchor cumulative on daily+ bars
        const isIntraday = i > 0 ? c.time - candles[i - 1].time < 86400 : true;
        if (isIntraday && day !== lastDay) {
          cumPV = 0;
          cumV = 0;
          lastDay = day;
        }
        const typical = (c.high + c.low + c.close) / 3;
        const vol = c.volume > 0 ? c.volume : 1;
        cumPV += typical * vol;
        cumV += vol;
        if (cumV > 0) out.push({ time: c.time, value: cumPV / cumV });
      }
      return [{ key: 'main', kind: 'line', color, lineWidth: 2, data: out }];
    }

    case 'bb': {
      const len = Math.max(5, Math.round(p.length || 20));
      const mult = Number(p.mult || 2);
      const basis = smaValues(closes, len);
      const upper = [];
      const lower = [];
      const mid = [];
      for (let i = len - 1; i < candles.length; i++) {
        const mean = basis[i];
        if (mean == null) continue;
        let sq = 0;
        for (let j = 0; j < len; j++) {
          const d = closes[i - j] - mean;
          sq += d * d;
        }
        const sd = Math.sqrt(sq / len);
        const t = candles[i].time;
        upper.push({ time: t, value: mean + mult * sd });
        mid.push({ time: t, value: mean });
        lower.push({ time: t, value: mean - mult * sd });
      }
      return [
        { key: 'upper', kind: 'line', color, lineWidth: 1.5, data: upper },
        { key: 'basis', kind: 'line', color, lineWidth: 1, lineStyle: 2, data: mid },
        { key: 'lower', kind: 'line', color, lineWidth: 1.5, data: lower },
      ];
    }

    case 'kc': {
      const len = Math.max(5, Math.round(p.length || 20));
      const mult = Number(p.mult || 2);
      const midVals = emaValues(closes, len);
      const atrVals = rmaValues(trueRange(candles), len);
      const upper = [];
      const basis = [];
      const lower = [];
      for (let i = 0; i < candles.length; i++) {
        if (midVals[i] == null || atrVals[i] == null) continue;
        const t = candles[i].time;
        upper.push({ time: t, value: midVals[i] + mult * atrVals[i] });
        basis.push({ time: t, value: midVals[i] });
        lower.push({ time: t, value: midVals[i] - mult * atrVals[i] });
      }
      return [
        { key: 'upper', kind: 'line', color, lineWidth: 1.5, data: upper },
        { key: 'basis', kind: 'line', color, lineWidth: 1, lineStyle: 2, data: basis },
        { key: 'lower', kind: 'line', color, lineWidth: 1.5, data: lower },
      ];
    }

    case 'dc': {
      const len = Math.max(5, Math.round(p.length || 20));
      const upper = [];
      const mid = [];
      const lower = [];
      for (let i = len - 1; i < candles.length; i++) {
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = 0; j < len; j++) {
          hi = Math.max(hi, candles[i - j].high);
          lo = Math.min(lo, candles[i - j].low);
        }
        const t = candles[i].time;
        upper.push({ time: t, value: hi });
        mid.push({ time: t, value: (hi + lo) / 2 });
        lower.push({ time: t, value: lo });
      }
      return [
        { key: 'upper', kind: 'line', color, lineWidth: 1.5, data: upper },
        { key: 'basis', kind: 'line', color, lineWidth: 1, lineStyle: 2, data: mid },
        { key: 'lower', kind: 'line', color, lineWidth: 1.5, data: lower },
      ];
    }

    case 'supertrend': {
      const len = Math.max(2, Math.round(p.length || 10));
      const mult = Number(p.mult || 3);
      const atrVals = rmaValues(trueRange(candles), len);
      const data = [];
      let prevUpper = 0;
      let prevLower = 0;
      let prevDir = 1;

      for (let i = 0; i < candles.length; i++) {
        const a = atrVals[i];
        if (a == null) continue;
        const c = candles[i];
        const hl2 = (c.high + c.low) / 2;
        let upper = hl2 + mult * a;
        let lower = hl2 - mult * a;
        const prevClose = i > 0 ? candles[i - 1].close : c.close;

        if (data.length > 0) {
          upper = upper < prevUpper || prevClose > prevUpper ? upper : prevUpper;
          lower = lower > prevLower || prevClose < prevLower ? lower : prevLower;
        }

        let dir = prevDir;
        if (prevDir === -1 && c.close > prevUpper) dir = 1;
        else if (prevDir === 1 && c.close < prevLower) dir = -1;

        const val = dir === 1 ? lower : upper;
        data.push({
          time: c.time,
          value: val,
          color: dir === 1 ? '#26a69a' : '#ef5350',
        });

        prevUpper = upper;
        prevLower = lower;
        prevDir = dir;
      }
      return [{ key: 'main', kind: 'line', color, lineWidth: 2, data }];
    }

    case 'psar': {
      const step = Number(p.step || 0.02);
      const maxStep = Number(p.maxStep || 0.2);
      if (candles.length < 3) return [];
      const data = [];
      let isUp = candles[1].close >= candles[0].close;
      let sar = isUp ? candles[0].low : candles[0].high;
      let ep = isUp ? candles[1].high : candles[1].low;
      let af = step;

      for (let i = 1; i < candles.length; i++) {
        const c = candles[i];
        const prev = candles[i - 1];
        sar = sar + af * (ep - sar);

        if (isUp) {
          sar = Math.min(sar, prev.low, i > 1 ? candles[i - 2].low : prev.low);
          if (c.low < sar) {
            isUp = false;
            sar = ep;
            ep = c.low;
            af = step;
          } else if (c.high > ep) {
            ep = c.high;
            af = Math.min(af + step, maxStep);
          }
        } else {
          sar = Math.max(sar, prev.high, i > 1 ? candles[i - 2].high : prev.high);
          if (c.high > sar) {
            isUp = true;
            sar = ep;
            ep = c.high;
            af = step;
          } else if (c.low < ep) {
            ep = c.low;
            af = Math.min(af + step, maxStep);
          }
        }
        data.push({ time: c.time, value: sar });
      }
      return [{ key: 'main', kind: 'line', color, lineWidth: 1, lineStyle: 3, data }];
    }

    // ---- Oscillator Sub-Panes ----
    case 'rsi': {
      const len = Math.max(2, Math.round(p.length || 14));
      const gains = new Array(candles.length).fill(0);
      const losses = new Array(candles.length).fill(0);
      for (let i = 1; i < candles.length; i++) {
        const delta = closes[i] - closes[i - 1];
        gains[i] = delta > 0 ? delta : 0;
        losses[i] = delta < 0 ? -delta : 0;
      }
      const avgGain = rmaValues(gains, len);
      const avgLoss = rmaValues(losses, len);
      const data = [];
      for (let i = len; i < candles.length; i++) {
        const g = avgGain[i];
        const l = avgLoss[i];
        if (g == null || l == null) continue;
        const rsi = l === 0 ? 100 : 100 - 100 / (1 + g / l);
        data.push({ time: candles[i].time, value: rsi });
      }
      return [{ key: 'rsi', kind: 'line', color, lineWidth: 2, data }];
    }

    case 'macd': {
      const fast = Math.max(2, Math.round(p.fast || 12));
      const slow = Math.max(fast + 1, Math.round(p.slow || 26));
      const sig = Math.max(2, Math.round(p.signal || 9));
      const fastEma = emaValues(closes, fast);
      const slowEma = emaValues(closes, slow);
      const macdVals = closes.map((_, i) =>
        fastEma[i] != null && slowEma[i] != null ? fastEma[i] - slowEma[i] : null
      );
      const sigVals = emaValues(macdVals, sig);
      const macdLine = [];
      const sigLine = [];
      const hist = [];
      for (let i = 0; i < candles.length; i++) {
        const t = candles[i].time;
        if (macdVals[i] != null) macdLine.push({ time: t, value: macdVals[i] });
        if (sigVals[i] != null) {
          sigLine.push({ time: t, value: sigVals[i] });
          const h = macdVals[i] - sigVals[i];
          hist.push({
            time: t,
            value: h,
            color: h >= 0 ? 'rgba(38, 166, 154, 0.7)' : 'rgba(239, 83, 80, 0.7)',
          });
        }
      }
      return [
        { key: 'hist', kind: 'histogram', color: '#26a69a', data: hist },
        { key: 'macd', kind: 'line', color, lineWidth: 1.8, data: macdLine },
        { key: 'signal', kind: 'line', color: '#f59e0b', lineWidth: 1.5, data: sigLine },
      ];
    }

    case 'stoch': {
      const kLen = Math.max(2, Math.round(p.k || 14));
      const smooth = Math.max(1, Math.round(p.smooth || 3));
      const dLen = Math.max(1, Math.round(p.d || 3));
      const rawK = new Array(candles.length).fill(null);
      for (let i = kLen - 1; i < candles.length; i++) {
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = 0; j < kLen; j++) {
          hi = Math.max(hi, candles[i - j].high);
          lo = Math.min(lo, candles[i - j].low);
        }
        rawK[i] = hi === lo ? 50 : ((candles[i].close - lo) / (hi - lo)) * 100;
      }
      const kVals = smaValues(rawK, smooth);
      const dVals = smaValues(kVals, dLen);
      return [
        { key: 'k', kind: 'line', color, lineWidth: 1.8, data: toSeriesData(candles, kVals) },
        { key: 'd', kind: 'line', color: '#f59e0b', lineWidth: 1.5, data: toSeriesData(candles, dVals) },
      ];
    }

    case 'atr': {
      const len = Math.max(2, Math.round(p.length || 14));
      const atrVals = rmaValues(trueRange(candles), len);
      return [{ key: 'atr', kind: 'line', color, lineWidth: 2, data: toSeriesData(candles, atrVals) }];
    }

    case 'obv': {
      const data = [];
      let obv = 0;
      for (let i = 0; i < candles.length; i++) {
        if (i > 0) {
          if (candles[i].close > candles[i - 1].close) obv += candles[i].volume || 0;
          else if (candles[i].close < candles[i - 1].close) obv -= candles[i].volume || 0;
        }
        data.push({ time: candles[i].time, value: obv });
      }
      return [{ key: 'obv', kind: 'line', color, lineWidth: 2, data }];
    }

    case 'cci': {
      const len = Math.max(5, Math.round(p.length || 20));
      const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
      const smaTp = smaValues(tp, len);
      const data = [];
      for (let i = len - 1; i < candles.length; i++) {
        const mean = smaTp[i];
        if (mean == null) continue;
        let mad = 0;
        for (let j = 0; j < len; j++) mad += Math.abs(tp[i - j] - mean);
        mad /= len;
        const cci = mad === 0 ? 0 : (tp[i] - mean) / (0.015 * mad);
        data.push({ time: candles[i].time, value: cci });
      }
      return [{ key: 'cci', kind: 'line', color, lineWidth: 2, data }];
    }

    default:
      return [];
  }
}

export function toHeikinAshi(candles) {
  if (!candles.length) return [];
  const out = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    out.push({ time: c.time, open: haOpen, high: haHigh, low: haLow, close: haClose, volume: c.volume });
  }
  return out;
}
