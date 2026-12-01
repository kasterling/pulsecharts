import { INDICATOR_CATALOG, computeIndicator, formatIndicatorLabel, toHeikinAshi } from './indicators.js';
import { getTheme } from './themes.js';

export function inferPriceFormat(symbol, price) {
  const s = String(symbol || '').toUpperCase();
  if (s.endsWith('=X')) {
    const isJpy = s.includes('JPY');
    return { type: 'price', precision: isJpy ? 3 : 5, minMove: isJpy ? 0.001 : 0.00001 };
  }
  const p = Math.abs(Number(price) || 0);
  if (p > 0 && p < 0.01) return { type: 'price', precision: 6, minMove: 0.000001 };
  if (p > 0 && p < 1) return { type: 'price', precision: 4, minMove: 0.0001 };
  if (p > 0 && p < 10) return { type: 'price', precision: 3, minMove: 0.001 };
  return { type: 'price', precision: 2, minMove: 0.01 };
}

export function formatPrice(val, precision = 2) {
  if (val == null || !Number.isFinite(val)) return '—';
  return Number(val).toLocaleString(undefined, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

export function formatCompactVolume(val) {
  if (val == null || !Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toFixed(0);
}

export class ChartEngine {
  constructor({
    mainContainer,
    subpanesContainer,
    onCrosshair,
    onLiveTick,
    onStreamState,
    onEditIndicator,
    onToggleIndicator,
    onRemoveIndicator,
    onMainSeriesReady,
    onReplayChange,
  }) {
    this.mainContainer = mainContainer;
    this.subpanesContainer = subpanesContainer;
    this.onCrosshair = onCrosshair;
    this.onLiveTick = onLiveTick;
    this.onStreamState = onStreamState;
    this.onEditIndicator = onEditIndicator;
    this.onToggleIndicator = onToggleIndicator;
    this.onRemoveIndicator = onRemoveIndicator;
    this.onMainSeriesReady = onMainSeriesReady;
    this.onReplayChange = onReplayChange;

    this.LWC = window.LightweightCharts;
    this.themeId = 'obsidian';
    this.chartType = 'candles';
    this.showVolume = true;
    this.priceScaleMode = 'normal';
    this.symbol = 'BTC-USD';
    this.interval = '1h';
    this.precision = 2;

    this.fullCandles = [];
    this.candles = [];
    this.savedStream = null;
    this.replay = null; // null | { index, playing, speed, timer }
    this.indicators = [];
    this.mainChart = null;
    this.mainSeries = null;
    this.volumeSeries = null;

    // Overlay series on main chart: indId -> [{ key, series, dataMap }]
    this.overlayMap = new Map();
    // Subpane charts: indId -> { ind, wrap, chart, valueEl, seriesList: [{ key, series, dataMap }] }
    this.subpanes = new Map();
    // Custom price lines (alerts, paper positions, SL/TP, pending orders)
    this.priceLineSpecs = [];
    this.priceLineRefs = [];

    this.isSyncingRange = false;
    this.ws = null;
    this.wsReconnectTimer = null;
    this.currentStream = null;
    this.lastIndicatorRecalc = 0;

    this.initMainChart();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.mainContainer);
  }

  setInteractive(enabled) {
    if (!this.mainChart) return;
    this.mainChart.applyOptions({
      handleScroll: enabled
        ? { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false }
        : false,
      handleScale: enabled
        ? { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
        : false,
    });
  }

  getChartOptions(theme, showTimeScale = true) {
    const c = theme.chart;
    const isIntraday = ['1m', '5m', '15m', '30m', '1h', '4h'].includes(this.interval);
    return {
      layout: {
        background: { type: this.LWC.ColorType.Solid, color: c.bg },
        textColor: c.text,
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: c.grid },
        horzLines: { color: c.grid },
      },
      crosshair: {
        mode: this.LWC.CrosshairMode.Normal,
        vertLine: {
          color: c.crosshair,
          labelBackgroundColor: c.crosshairLabelBg,
          style: this.LWC.LineStyle.Dashed,
        },
        horzLine: {
          color: c.crosshair,
          labelBackgroundColor: c.crosshairLabelBg,
          style: this.LWC.LineStyle.Dashed,
        },
      },
      rightPriceScale: {
        borderColor: c.border,
        scaleMargins: { top: 0.08, bottom: this.showVolume ? 0.22 : 0.08 },
        mode: this.resolveScaleMode(this.priceScaleMode),
      },
      timeScale: {
        borderColor: c.border,
        visible: showTimeScale,
        timeVisible: isIntraday,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: window.innerWidth < 768 ? 7 : 9,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    };
  }

  resolveScaleMode(mode) {
    const M = this.LWC.PriceScaleMode;
    if (mode === 'log') return M.Logarithmic;
    if (mode === 'percentage') return M.Percentage;
    return M.Normal;
  }

  initMainChart() {
    const theme = getTheme(this.themeId);
    this.mainChart = this.LWC.createChart(this.mainContainer, {
      ...this.getChartOptions(theme, true),
      width: this.mainContainer.clientWidth || 600,
      height: this.mainContainer.clientHeight || 400,
    });

    this.mainChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (this.isSyncingRange || !range) return;
      this.isSyncingRange = true;
      for (const pane of this.subpanes.values()) {
        try {
          pane.chart.timeScale().setVisibleLogicalRange(range);
        } catch {
          // ignore before data loaded
        }
      }
      this.isSyncingRange = false;
    });

    this.mainChart.subscribeCrosshairMove((param) => {
      if (this.isSyncingCrosshair) return;
      this.emitCrosshair(param?.time ?? null, true, param?.time ?? null);
    });
  }

  handleResize() {
    if (!this.mainChart) return;
    const w = this.mainContainer.clientWidth;
    const h = this.mainContainer.clientHeight;
    if (w > 0 && h > 0) {
      this.mainChart.applyOptions({ width: w, height: h });
    }
    for (const pane of this.subpanes.values()) {
      const pw = pane.chartEl.clientWidth;
      const ph = pane.chartEl.clientHeight;
      if (pw > 0 && ph > 0) {
        pane.chart.applyOptions({ width: pw, height: ph });
      }
    }
  }

  setTheme(themeId) {
    this.themeId = themeId;
    const theme = getTheme(themeId);
    const hasSubpanes = this.subpanes.size > 0;
    this.mainChart.applyOptions(this.getChartOptions(theme, !hasSubpanes));
    this.rebuildMainSeries();
    this.rebuildVolumeSeries();
    this.renderSubpanesTheme(theme);
  }

  renderSubpanesTheme(theme) {
    const entries = Array.from(this.subpanes.values());
    entries.forEach((pane, idx) => {
      const isLast = idx === entries.length - 1;
      pane.chart.applyOptions({
        ...this.getChartOptions(theme, isLast),
        rightPriceScale: {
          borderColor: theme.chart.border,
          scaleMargins: { top: 0.14, bottom: 0.12 },
        },
      });
    });
  }

  setChartType(chartType) {
    this.chartType = chartType;
    this.rebuildMainSeries();
  }

  setShowVolume(show) {
    this.showVolume = Boolean(show);
    const theme = getTheme(this.themeId);
    this.mainChart.applyOptions({
      rightPriceScale: {
        borderColor: theme.chart.border,
        scaleMargins: { top: 0.08, bottom: this.showVolume ? 0.22 : 0.08 },
      },
    });
    this.rebuildVolumeSeries();
  }

  setPriceScaleMode(mode) {
    this.priceScaleMode = mode;
    this.mainChart.priceScale('right').applyOptions({
      mode: this.resolveScaleMode(mode),
    });
  }

  fitContent() {
    this.mainChart.timeScale().fitContent();
  }

  setMarketData({ symbol, interval, candles, stream }) {
    this.stopReplayTimer();
    this.replay = null;
    this.onReplayChange?.(null);

    this.symbol = symbol;
    this.interval = interval;
    this.fullCandles = Array.isArray(candles) ? candles.slice() : [];
    this.candles = this.fullCandles.slice();
    this.savedStream = stream || null;

    const lastPrice = this.candles[this.candles.length - 1]?.close ?? 100;
    const pf = inferPriceFormat(symbol, lastPrice);
    this.precision = pf.precision;

    const theme = getTheme(this.themeId);
    this.mainChart.applyOptions(this.getChartOptions(theme, this.subpanes.size === 0));

    this.rebuildMainSeries();
    this.rebuildVolumeSeries();
    this.renderAllIndicators();
    this.mainChart.timeScale().fitContent();

    // Zoom to a comfortable recent window on large histories (like TradingView)
    if (this.candles.length > 120) {
      const visibleBars = window.innerWidth < 768 ? 65 : 130;
      this.mainChart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, this.candles.length - visibleBars),
        to: this.candles.length + 5,
      });
    }

    this.emitCrosshair(null);
    this.connectStream(stream);
  }

  setIndicators(indicators) {
    this.indicators = Array.isArray(indicators) ? indicators : [];
    this.renderAllIndicators();
    this.emitCrosshair(null);
  }

  rebuildMainSeries() {
    if (this.mainSeries) {
      try {
        this.mainChart.removeSeries(this.mainSeries);
      } catch {
        // ignore
      }
      this.mainSeries = null;
    }

    const theme = getTheme(this.themeId).chart;
    const lastPrice = this.candles[this.candles.length - 1]?.close ?? 100;
    const priceFormat = inferPriceFormat(this.symbol, lastPrice);

    if (this.chartType === 'line') {
      this.mainSeries = this.mainChart.addLineSeries({
        color: theme.line,
        lineWidth: 2,
        priceFormat,
      });
      this.mainSeries.setData(this.candles.map((c) => ({ time: c.time, value: c.close })));
    } else if (this.chartType === 'area') {
      this.mainSeries = this.mainChart.addAreaSeries({
        lineColor: theme.line,
        topColor: theme.areaTop,
        bottomColor: theme.areaBottom,
        lineWidth: 2,
        priceFormat,
      });
      this.mainSeries.setData(this.candles.map((c) => ({ time: c.time, value: c.close })));
    } else if (this.chartType === 'bars') {
      this.mainSeries = this.mainChart.addBarSeries({
        upColor: theme.up,
        downColor: theme.down,
        priceFormat,
      });
      this.mainSeries.setData(this.candles);
    } else {
      const isHollow = this.chartType === 'hollow';
      const data = this.chartType === 'heikin' ? toHeikinAshi(this.candles) : this.candles;
      this.mainSeries = this.mainChart.addCandlestickSeries({
        upColor: isHollow ? 'transparent' : theme.up,
        downColor: theme.down,
        borderUpColor: theme.up,
        borderDownColor: theme.down,
        wickUpColor: theme.up,
        wickDownColor: theme.down,
        priceFormat,
      });
      this.mainSeries.setData(data);
    }

    this.priceLineRefs = [];
    this.applyPriceLines();
    this.onMainSeriesReady?.(this.mainSeries);
  }

  setPriceLines(specs = []) {
    this.priceLineSpecs = Array.isArray(specs) ? specs : [];
    this.applyPriceLines();
  }

  applyPriceLines() {
    if (!this.mainSeries) return;
    for (const ref of this.priceLineRefs) {
      try {
        this.mainSeries.removePriceLine(ref);
      } catch {
        // ignore removed series
      }
    }
    this.priceLineRefs = [];

    for (const spec of this.priceLineSpecs) {
      if (!Number.isFinite(Number(spec.price))) continue;
      const styleMap = {
        solid: this.LWC.LineStyle.Solid,
        dashed: this.LWC.LineStyle.Dashed,
        dotted: this.LWC.LineStyle.Dotted,
      };
      const ref = this.mainSeries.createPriceLine({
        price: Number(spec.price),
        color: spec.color || '#f59e0b',
        lineWidth: spec.lineWidth || 1,
        lineStyle: styleMap[spec.lineStyle] ?? this.LWC.LineStyle.Dashed,
        axisLabelVisible: true,
        title: spec.title || '',
      });
      this.priceLineRefs.push(ref);
    }
  }

  rebuildVolumeSeries() {
    if (this.volumeSeries) {
      try {
        this.mainChart.removeSeries(this.volumeSeries);
      } catch {
        // ignore
      }
      this.volumeSeries = null;
    }
    if (!this.showVolume) return;

    const theme = getTheme(this.themeId).chart;
    this.volumeSeries = this.mainChart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    this.mainChart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    this.volumeSeries.setData(
      this.candles.map((c) => ({
        time: c.time,
        value: c.volume || 0,
        color: c.close >= c.open ? theme.volUp : theme.volDown,
      }))
    );
  }

  clearOverlays() {
    for (const list of this.overlayMap.values()) {
      for (const item of list) {
        try {
          this.mainChart.removeSeries(item.series);
        } catch {
          // ignore
        }
      }
    }
    this.overlayMap.clear();
  }

  clearSubpanes() {
    for (const pane of this.subpanes.values()) {
      try {
        pane.chart.remove();
      } catch {
        // ignore
      }
      pane.wrap.remove();
    }
    this.subpanes.clear();
  }

  renderAllIndicators() {
    this.clearOverlays();
    this.clearSubpanes();

    const theme = getTheme(this.themeId);
    const activePanes = this.indicators.filter(
      (ind) => ind.visible !== false && INDICATOR_CATALOG[ind.type]?.category === 'pane'
    );
    const activeOverlays = this.indicators.filter(
      (ind) => ind.visible !== false && INDICATOR_CATALOG[ind.type]?.category === 'overlay'
    );

    // 1. Overlays on main chart
    for (const ind of activeOverlays) {
      const computed = computeIndicator(this.candles, ind);
      const seriesList = [];
      for (const spec of computed) {
        const s = this.mainChart.addLineSeries({
          color: spec.color,
          lineWidth: spec.lineWidth || 1.5,
          lineStyle: spec.lineStyle || 0,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(spec.data);
        const dataMap = new Map(spec.data.map((pt) => [pt.time, pt.value]));
        seriesList.push({ key: spec.key, series: s, dataMap, color: spec.color });
      }
      this.overlayMap.set(ind.id, seriesList);
    }

    // 2. Oscillator sub-panes
    this.subpanesContainer.innerHTML = '';
    const hasSubpanes = activePanes.length > 0;
    this.subpanesContainer.classList.toggle('has-panes', hasSubpanes);

    // Main chart shows time axis only if there are no subpanes
    this.mainChart.applyOptions({
      timeScale: { visible: !hasSubpanes },
    });

    activePanes.forEach((ind, idx) => {
      const isLast = idx === activePanes.length - 1;
      const meta = INDICATOR_CATALOG[ind.type];
      const wrap = document.createElement('div');
      wrap.className = 'subpane';

      const header = document.createElement('div');
      header.className = 'subpane-header';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'subpane-title-group';
      titleGroup.innerHTML = `
        <span class="ind-dot" style="background:${ind.color || meta.defaultColor}"></span>
        <span class="subpane-name">${formatIndicatorLabel(ind)}</span>
        <span class="subpane-val">—</span>
      `;

      const actions = document.createElement('div');
      actions.className = 'subpane-actions';
      actions.innerHTML = `
        <button class="chip-btn" data-action="edit" title="Settings" aria-label="Indicator settings">⚙</button>
        <button class="chip-btn" data-action="remove" title="Remove" aria-label="Remove indicator">✕</button>
      `;
      actions.querySelector('[data-action="edit"]').addEventListener('click', () => this.onEditIndicator?.(ind.id));
      actions.querySelector('[data-action="remove"]').addEventListener('click', () => this.onRemoveIndicator?.(ind.id));

      header.append(titleGroup, actions);

      const chartEl = document.createElement('div');
      chartEl.className = 'subpane-chart';

      wrap.append(header, chartEl);
      this.subpanesContainer.appendChild(wrap);

      const chart = this.LWC.createChart(chartEl, {
        ...this.getChartOptions(theme, isLast),
        width: chartEl.clientWidth || this.mainContainer.clientWidth || 600,
        height: chartEl.clientHeight || 110,
        rightPriceScale: {
          borderColor: theme.chart.border,
          scaleMargins: { top: 0.14, bottom: 0.12 },
        },
      });

      const computed = computeIndicator(this.candles, ind);
      const seriesList = [];
      let guideTarget = null;

      for (const spec of computed) {
        let s;
        if (spec.kind === 'histogram') {
          s = chart.addHistogramSeries({
            color: spec.color,
            priceLineVisible: false,
            lastValueVisible: false,
          });
        } else {
          s = chart.addLineSeries({
            color: spec.color,
            lineWidth: spec.lineWidth || 1.8,
            priceLineVisible: false,
            lastValueVisible: true,
            crosshairMarkerVisible: false,
          });
          if (!guideTarget) guideTarget = s;
        }
        s.setData(this.padToCandles(spec.data));
        const dataMap = new Map(spec.data.map((pt) => [pt.time, pt.value]));
        seriesList.push({ key: spec.key, series: s, dataMap, color: spec.color });
      }

      if (guideTarget && Array.isArray(meta.guides)) {
        for (const g of meta.guides) {
          guideTarget.createPriceLine({
            price: g.value,
            color: g.color,
            lineWidth: 1,
            lineStyle: this.LWC.LineStyle.Dashed,
            axisLabelVisible: false,
          });
        }
      }

      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (this.isSyncingRange || !range) return;
        this.isSyncingRange = true;
        try {
          this.mainChart.timeScale().setVisibleLogicalRange(range);
          for (const [otherId, otherPane] of this.subpanes.entries()) {
            if (otherId !== ind.id) otherPane.chart.timeScale().setVisibleLogicalRange(range);
          }
        } catch {
          // ignore
        }
        this.isSyncingRange = false;
      });

      chart.subscribeCrosshairMove((param) => {
        this.emitCrosshair(param?.time ?? null);
      });

      this.subpanes.set(ind.id, {
        ind,
        wrap,
        chartEl,
        chart,
        valueEl: titleGroup.querySelector('.subpane-val'),
        seriesList,
      });
    });

    // Align subpane ranges with current main chart range
    requestAnimationFrame(() => {
      this.handleResize();
      const currentRange = this.mainChart.timeScale().getVisibleLogicalRange();
      if (currentRange) {
        this.isSyncingRange = true;
        for (const pane of this.subpanes.values()) {
          try {
            pane.chart.timeScale().setVisibleLogicalRange(currentRange);
          } catch {
            // ignore
          }
        }
        this.isSyncingRange = false;
      }
    });
  }

  padToCandles(seriesData) {
    if (!this.candles.length) return seriesData;
    const byTime = new Map(seriesData.map((pt) => [pt.time, pt]));
    return this.candles.map((c) => byTime.get(c.time) || { time: c.time });
  }

  refreshIndicatorsDataOnly() {
    if (!this.candles.length) return;
    // Update overlays in place without destroying series
    for (const ind of this.indicators) {
      if (ind.visible === false) continue;
      const meta = INDICATOR_CATALOG[ind.type];
      if (!meta) continue;
      const computed = computeIndicator(this.candles, ind);

      if (meta.category === 'overlay') {
        const list = this.overlayMap.get(ind.id);
        if (!list) continue;
        computed.forEach((spec, idx) => {
          if (!list[idx]) return;
          list[idx].series.setData(spec.data);
          list[idx].dataMap = new Map(spec.data.map((pt) => [pt.time, pt.value]));
        });
      } else {
        const pane = this.subpanes.get(ind.id);
        if (!pane) continue;
        computed.forEach((spec, idx) => {
          if (!pane.seriesList[idx]) return;
          pane.seriesList[idx].series.setData(this.padToCandles(spec.data));
          pane.seriesList[idx].dataMap = new Map(spec.data.map((pt) => [pt.time, pt.value]));
        });
      }
    }
  }

  emitCrosshair(time, fromPointer = false, rawTime = null) {
    if (!this.candles.length) return;
    let candle = this.candles[this.candles.length - 1];
    if (time != null) {
      // Binary search for exact time
      let lo = 0;
      let hi = this.candles.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (this.candles[mid].time === time) {
          candle = this.candles[mid];
          break;
        } else if (this.candles[mid].time < time) {
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
    }

    const t = candle.time;
    const overlayValues = {};
    for (const [indId, list] of this.overlayMap.entries()) {
      const vals = list.map((item) => item.dataMap.get(t)).filter((v) => v != null && Number.isFinite(v));
      if (vals.length) overlayValues[indId] = vals;
    }

    for (const pane of this.subpanes.values()) {
      const vals = pane.seriesList
        .map((item) => item.dataMap.get(t))
        .filter((v) => v != null && Number.isFinite(v));
      if (vals.length) {
        const formatted = vals
          .map((v) => (Math.abs(v) >= 1000 ? formatCompactVolume(v) : v.toFixed(2)))
          .join(' / ');
        pane.valueEl.textContent = formatted;
      } else {
        pane.valueEl.textContent = '—';
      }
    }

    this.onCrosshair?.({
      candle,
      precision: this.precision,
      overlayValues,
      fromPointer,
      rawTime,
    });
  }

  disconnectStream() {
    clearTimeout(this.wsReconnectTimer);
    this.wsReconnectTimer = null;
    this.currentStream = null;
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  connectStream(stream) {
    this.disconnectStream();
    if (!stream || !stream.url) {
      this.onStreamState?.('polling');
      return;
    }

    this.currentStream = stream;
    this.onStreamState?.('connecting');

    try {
      const ws = new WebSocket(stream.url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.onStreamState?.('live');
      };

      ws.onmessage = (evt) => {
        if (this.ws !== ws) return;
        try {
          const msg = JSON.parse(evt.data);
          const k = msg?.k;
          if (!k) return;
          const bar = {
            time: Math.floor(k.t / 1000),
            open: Number(k.o),
            high: Number(k.h),
            low: Number(k.l),
            close: Number(k.c),
            volume: Number(k.v),
          };
          this.applyLiveBar(bar);
        } catch {
          // ignore malformed tick
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.onStreamState?.('polling');
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        const target = this.currentStream;
        if (!target) return;
        this.onStreamState?.('reconnecting');
        this.wsReconnectTimer = setTimeout(() => {
          if (this.currentStream === target) this.connectStream(target);
        }, 4000);
      };
    } catch {
      this.onStreamState?.('polling');
    }
  }

  applyLiveBar(bar) {
    if (!this.fullCandles.length) return;
    const lastFull = this.fullCandles[this.fullCandles.length - 1];
    if (bar.time < lastFull.time) return;

    if (bar.time === lastFull.time) {
      this.fullCandles[this.fullCandles.length - 1] = bar;
    } else {
      this.fullCandles.push(bar);
    }

    // Do not disrupt active Bar Replay playback with live ticks
    if (this.replay) return;

    const last = this.candles[this.candles.length - 1];
    if (last && bar.time === last.time) {
      this.candles[this.candles.length - 1] = bar;
    } else {
      this.candles.push(bar);
    }

    const theme = getTheme(this.themeId).chart;

    if (this.mainSeries) {
      if (this.chartType === 'line' || this.chartType === 'area') {
        this.mainSeries.update({ time: bar.time, value: bar.close });
      } else if (this.chartType === 'heikin') {
        const ha = toHeikinAshi(this.candles);
        this.mainSeries.update(ha[ha.length - 1]);
      } else {
        this.mainSeries.update(bar);
      }
    }

    if (this.volumeSeries && this.showVolume) {
      this.volumeSeries.update({
        time: bar.time,
        value: bar.volume || 0,
        color: bar.close >= bar.open ? theme.volUp : theme.volDown,
      });
    }

    // Throttle full indicator recalculation on rapid ticks to keep mobile silky smooth
    const now = Date.now();
    if (now - this.lastIndicatorRecalc > 450) {
      this.lastIndicatorRecalc = now;
      this.refreshIndicatorsDataOnly();
      this.emitCrosshair(null);
    }

    this.onLiveTick?.(bar);
  }

  // ---- Bar Replay Engine ----

  stopReplayTimer() {
    if (this.replay?.timer) {
      clearInterval(this.replay.timer);
      this.replay.timer = null;
    }
  }

  getReplayState() {
    if (!this.replay) return null;
    const current = this.fullCandles[this.replay.index];
    return {
      index: this.replay.index,
      total: this.fullCandles.length,
      playing: this.replay.playing,
      speed: this.replay.speed,
      time: current?.time ?? null,
      close: current?.close ?? null,
    };
  }

  startReplayByTime(time) {
    if (!this.fullCandles.length) return;
    let idx = this.fullCandles.findIndex((c) => c.time >= time);
    if (idx === -1) idx = this.fullCandles.length - 1;
    idx = Math.max(5, Math.min(this.fullCandles.length - 2, idx));
    this.startReplayAt(idx);
  }

  startReplayAt(index) {
    if (this.fullCandles.length < 10) return;
    const clamped = Math.max(5, Math.min(this.fullCandles.length - 1, Math.round(index)));
    this.stopReplayTimer();
    this.disconnectStream();

    this.replay = {
      index: clamped,
      playing: false,
      speed: this.replay?.speed || 2,
      timer: null,
    };

    this.applyReplaySlice();
    this.onStreamState?.('replay');
    this.onReplayChange?.(this.getReplayState());
  }

  applyReplaySlice() {
    if (!this.replay) return;
    this.candles = this.fullCandles.slice(0, this.replay.index + 1);
    const theme = getTheme(this.themeId).chart;

    if (this.mainSeries) {
      if (this.chartType === 'line' || this.chartType === 'area') {
        this.mainSeries.setData(this.candles.map((c) => ({ time: c.time, value: c.close })));
      } else if (this.chartType === 'heikin') {
        this.mainSeries.setData(toHeikinAshi(this.candles));
      } else {
        this.mainSeries.setData(this.candles);
      }
    }

    if (this.volumeSeries && this.showVolume) {
      this.volumeSeries.setData(
        this.candles.map((c) => ({
          time: c.time,
          value: c.volume || 0,
          color: c.close >= c.open ? theme.volUp : theme.volDown,
        }))
      );
    }

    this.refreshIndicatorsDataOnly();
    const last = this.candles[this.candles.length - 1];
    if (last) this.onLiveTick?.(last);
    this.emitCrosshair(null);
  }

  stepReplay(delta = 1) {
    if (!this.replay) return false;
    const nextIdx = Math.max(5, Math.min(this.fullCandles.length - 1, this.replay.index + delta));
    if (nextIdx === this.replay.index) {
      if (this.replay.playing) {
        this.replay.playing = false;
        this.stopReplayTimer();
        this.onReplayChange?.(this.getReplayState());
      }
      return false;
    }

    if (delta === 1 && nextIdx === this.replay.index + 1) {
      this.replay.index = nextIdx;
      const bar = this.fullCandles[nextIdx];
      this.candles.push(bar);
      const theme = getTheme(this.themeId).chart;

      if (this.mainSeries) {
        if (this.chartType === 'line' || this.chartType === 'area') {
          this.mainSeries.update({ time: bar.time, value: bar.close });
        } else if (this.chartType === 'heikin') {
          const ha = toHeikinAshi(this.candles);
          this.mainSeries.update(ha[ha.length - 1]);
        } else {
          this.mainSeries.update(bar);
        }
      }
      if (this.volumeSeries && this.showVolume) {
        this.volumeSeries.update({
          time: bar.time,
          value: bar.volume || 0,
          color: bar.close >= bar.open ? theme.volUp : theme.volDown,
        });
      }
      this.refreshIndicatorsDataOnly();
      this.onLiveTick?.(bar);
      this.emitCrosshair(null);
    } else {
      this.replay.index = nextIdx;
      this.applyReplaySlice();
    }

    if (this.replay.index >= this.fullCandles.length - 1 && this.replay.playing) {
      this.replay.playing = false;
      this.stopReplayTimer();
    }
    this.onReplayChange?.(this.getReplayState());
    return true;
  }

  toggleReplayPlay() {
    if (!this.replay) return;
    if (this.replay.playing) {
      this.replay.playing = false;
      this.stopReplayTimer();
    } else {
      if (this.replay.index >= this.fullCandles.length - 1) {
        this.replay.index = Math.max(5, this.fullCandles.length - 50);
        this.applyReplaySlice();
      }
      this.replay.playing = true;
      this.startReplayInterval();
    }
    this.onReplayChange?.(this.getReplayState());
  }

  setReplaySpeed(speed) {
    if (!this.replay) return;
    this.replay.speed = Number(speed) || 2;
    if (this.replay.playing) {
      this.stopReplayTimer();
      this.startReplayInterval();
    }
    this.onReplayChange?.(this.getReplayState());
  }

  startReplayInterval() {
    this.stopReplayTimer();
    const intervalMs = Math.max(40, Math.round(1000 / (this.replay.speed || 2)));
    this.replay.timer = setInterval(() => this.stepReplay(1), intervalMs);
  }

  exitReplay() {
    if (!this.replay) return;
    this.stopReplayTimer();
    this.replay = null;
    this.candles = this.fullCandles.slice();
    this.rebuildMainSeries();
    this.rebuildVolumeSeries();
    this.renderAllIndicators();
    const last = this.candles[this.candles.length - 1];
    if (last) this.onLiveTick?.(last);
    this.emitCrosshair(null);
    this.onReplayChange?.(null);
    this.connectStream(this.savedStream);
  }

  // ---- Multi-Chart Crosshair Sync ----

  syncCrosshairAtTime(time) {
    if (!this.mainChart || !this.mainSeries || !this.candles.length) return;
    this.isSyncingCrosshair = true;
    try {
      if (time == null) {
        try {
          this.mainChart.clearCrosshairPosition();
        } catch {
          // ignore
        }
        this.emitCrosshair(null, false, null);
        return;
      }

      // Find closest candle <= time
      let lo = 0;
      let hi = this.candles.length - 1;
      let bestIdx = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (this.candles[mid].time <= time) {
          bestIdx = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      const target = this.candles[bestIdx];
      if (!target) return;
      try {
        this.mainChart.setCrosshairPosition(target.close, target.time, this.mainSeries);
      } catch {
        // ignore if outside visible range
      }
      this.emitCrosshair(target.time, false, target.time);
    } finally {
      this.isSyncingCrosshair = false;
    }
  }

  dispose() {
    this.stopReplayTimer();
    this.disconnectStream();
    this.resizeObserver?.disconnect();
    this.clearSubpanes();
    try {
      this.mainChart?.remove();
    } catch {
      // ignore
    }
    this.mainChart = null;
    this.mainSeries = null;
    this.volumeSeries = null;
  }
}
