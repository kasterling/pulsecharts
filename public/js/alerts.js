import { formatPrice, inferPriceFormat } from './chartEngine.js';

export const ALERT_CONDITIONS = [
  { id: 'cross', label: 'Crossing' },
  { id: 'above', label: 'Greater Than (≥)' },
  { id: 'below', label: 'Less Than (≤)' },
];

export const ALERT_FREQUENCIES = [
  { id: 'once', label: 'Only Once' },
  { id: 'every', label: 'Every Time (30s cooldown)' },
];

const lastPriceBySymbol = new Map();
let audioCtx = null;

export function playAlertChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    const notes = [880, 1174.66]; // Crisp A5 -> D6 chime
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.001, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.28);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.3);
    });
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}

export function sendBrowserNotification(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    new Notification(title, { body, icon: '/icons/icon.svg' });
  } catch {
    // Ignore unsupported notification environments
  }
}

export function conditionLabel(cond) {
  if (cond === 'above') return '≥';
  if (cond === 'below') return '≤';
  return 'crossed';
}

export function createAlertObj({ symbol, condition = 'cross', price, frequency = 'once', note = '' }) {
  return {
    id: `al_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    symbol: String(symbol || '').trim().toUpperCase(),
    condition: ['above', 'below', 'cross'].includes(condition) ? condition : 'cross',
    price: Number(price),
    frequency: frequency === 'every' ? 'every' : 'once',
    active: true,
    note: String(note || '').trim().slice(0, 80),
    createdAt: Date.now(),
    lastTriggeredAt: 0,
  };
}

/**
 * Evaluates all active alerts for `symbol` given a new live price.
 * Returns { alerts, triggered: logEntry[] } if any alerts fired, or null if none fired.
 */
export function evaluateAlertsForPrice(alerts, symbol, price) {
  const sym = String(symbol || '').toUpperCase();
  const current = Number(price);
  if (!sym || !Number.isFinite(current)) return null;

  const prev = lastPriceBySymbol.get(sym);
  lastPriceBySymbol.set(sym, current);

  const now = Date.now();
  let changed = false;
  const triggered = [];

  const nextAlerts = alerts.map((al) => {
    if (!al.active || al.symbol.toUpperCase() !== sym) return al;
    const target = Number(al.price);
    if (!Number.isFinite(target)) return al;

    // Cooldown guard for repeating alerts
    if (al.frequency === 'every' && al.lastTriggeredAt && now - al.lastTriggeredAt < 30_000) {
      return al;
    }

    let hit = false;
    if (al.condition === 'above') {
      hit = current >= target && (prev == null || prev < target || !al.lastTriggeredAt);
    } else if (al.condition === 'below') {
      hit = current <= target && (prev == null || prev > target || !al.lastTriggeredAt);
    } else if (al.condition === 'cross') {
      if (prev != null) {
        hit = (prev < target && current >= target) || (prev > target && current <= target);
      }
    }

    if (!hit) return al;

    changed = true;
    const prec = inferPriceFormat(sym, target).precision;
    const entry = {
      id: `log_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      alertId: al.id,
      symbol: sym,
      condition: al.condition,
      price: target,
      triggeredPrice: current,
      note: al.note || '',
      summary: `${sym} ${conditionLabel(al.condition)} ${formatPrice(target, prec)} (now ${formatPrice(current, prec)})`,
      triggeredAt: now,
    };
    triggered.push(entry);

    return {
      ...al,
      active: al.frequency === 'every',
      lastTriggeredAt: now,
    };
  });

  if (!changed) return null;
  return { alerts: nextAlerts, triggered };
}
