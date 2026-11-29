export const THEMES = {
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Dark',
    description: 'High-contrast charcoal workspace built for long sessions',
    metaColor: '#0b0e14',
    swatches: ['#0b0e14', '#131822', '#26a69a', '#ef5350'],
    chart: {
      bg: '#0b0e14',
      text: '#94a3b8',
      grid: 'rgba(148, 163, 184, 0.07)',
      border: '#1e2636',
      crosshair: 'rgba(148, 163, 184, 0.45)',
      crosshairLabelBg: '#1e293b',
      up: '#26a69a',
      down: '#ef5350',
      volUp: 'rgba(38, 166, 154, 0.30)',
      volDown: 'rgba(239, 83, 80, 0.30)',
      line: '#38bdf8',
      areaTop: 'rgba(56, 189, 248, 0.28)',
      areaBottom: 'rgba(56, 189, 248, 0.01)',
    },
  },
  daylight: {
    id: 'daylight',
    name: 'Daylight Crisp',
    description: 'Clean light canvas for outdoor & bright mobile screens',
    metaColor: '#ffffff',
    swatches: ['#ffffff', '#f1f5f9', '#0d9488', '#dc2626'],
    chart: {
      bg: '#ffffff',
      text: '#475569',
      grid: 'rgba(15, 23, 42, 0.06)',
      border: '#e2e8f0',
      crosshair: 'rgba(71, 85, 105, 0.45)',
      crosshairLabelBg: '#0f172a',
      up: '#0d9488',
      down: '#dc2626',
      volUp: 'rgba(13, 148, 136, 0.25)',
      volDown: 'rgba(220, 38, 38, 0.25)',
      line: '#0284c7',
      areaTop: 'rgba(2, 132, 199, 0.22)',
      areaBottom: 'rgba(2, 132, 199, 0.01)',
    },
  },
  calm: {
    id: 'calm',
    name: 'Calm Mind',
    description: 'Muted grid & slate-blue down candles to reduce emotional noise',
    metaColor: '#0f1419',
    swatches: ['#0f1419', '#171f26', '#3fb998', '#5b8def'],
    chart: {
      bg: '#0f1419',
      text: '#8b9eb0',
      grid: 'rgba(148, 163, 184, 0.025)',
      border: '#1f2a36',
      crosshair: 'rgba(139, 158, 176, 0.38)',
      crosshairLabelBg: '#23303e',
      up: '#3fb998',
      down: '#5b8def',
      volUp: 'rgba(63, 185, 152, 0.26)',
      volDown: 'rgba(91, 141, 239, 0.26)',
      line: '#60a5fa',
      areaTop: 'rgba(96, 165, 250, 0.24)',
      areaBottom: 'rgba(96, 165, 250, 0.01)',
    },
  },
  colorblind: {
    id: 'colorblind',
    name: 'Color-Blind Safe',
    description: 'Blue & amber-orange palette optimized for red-green distinction',
    metaColor: '#0b0e14',
    swatches: ['#0b0e14', '#141a24', '#2f81f7', '#f0883e'],
    chart: {
      bg: '#0b0e14',
      text: '#94a3b8',
      grid: 'rgba(148, 163, 184, 0.07)',
      border: '#1e2636',
      crosshair: 'rgba(148, 163, 184, 0.45)',
      crosshairLabelBg: '#1e293b',
      up: '#2f81f7',
      down: '#f0883e',
      volUp: 'rgba(47, 129, 247, 0.30)',
      volDown: 'rgba(240, 136, 62, 0.30)',
      line: '#38bdf8',
      areaTop: 'rgba(47, 129, 247, 0.26)',
      areaBottom: 'rgba(47, 129, 247, 0.01)',
    },
  },
};

export function getTheme(id) {
  return THEMES[id] || THEMES.obsidian;
}

export function applyDocumentTheme(id) {
  const theme = getTheme(id);
  document.documentElement.setAttribute('data-theme', theme.id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.metaColor);
  return theme;
}
