import { TTLCache } from './cache.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const cache = new TTLCache(400);

export const SUPPORTED_INTERVALS = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'];

const BINANCE_IV = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1h': '1h',
  '4h': '4h',
  '1d': '1d',
  '1w': '1w',
  '1M': '1M',
};

const COINBASE_GRANULARITY = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '1d': 86400,
};

const YAHOO_IV = {
  '1m': { interval: '1m', range: '5d' },
  '5m': { interval: '5m', range: '1mo' },
  '15m': { interval: '15m', range: '1mo' },
  '30m': { interval: '30m', range: '1mo' },
  '1h': { interval: '60m', range: '6mo' },
  '4h': { interval: '60m', range: '1y', resampleSec: 4 * 3600 },
  '1d': { interval: '1d', range: '2y' },
  '1w': { interval: '1wk', range: '10y' },
  '1M': { interval: '1mo', range: 'max' },
};

const CACHE_TTL = {
  '1m': 8_000,
  '5m': 15_000,
  '15m': 25_000,
  '30m': 35_000,
  '1h': 45_000,
  '4h': 60_000,
  '1d': 120_000,
  '1w': 300_000,
  '1M': 300_000,
};

export const CURATED_MARKETS = [
  // Crypto
  { symbol: 'BTC-USD', name: 'Bitcoin / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'ETH-USD', name: 'Ethereum / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'SOL-USD', name: 'Solana / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'XRP-USD', name: 'XRP / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'BNB-USD', name: 'BNB / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'DOGE-USD', name: 'Dogecoin / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'ADA-USD', name: 'Cardano / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'AVAX-USD', name: 'Avalanche / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'LINK-USD', name: 'Chainlink / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },
  { symbol: 'SUI-USD', name: 'Sui / USD', category: 'crypto', exchange: 'Binance', currency: 'USD' },

  // US Stocks & ETFs
  { symbol: 'NVDA', name: 'NVIDIA Corporation', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'AAPL', name: 'Apple Inc.', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'MSFT', name: 'Microsoft Corporation', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'META', name: 'Meta Platforms Inc.', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'TSLA', name: 'Tesla Inc.', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'AMD', name: 'Advanced Micro Devices', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF', category: 'us', exchange: 'NYSE Arca', currency: 'USD' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', category: 'us', exchange: 'NASDAQ', currency: 'USD' },
  { symbol: 'IWM', name: 'iShares Russell 2000 ETF', category: 'us', exchange: 'NYSE Arca', currency: 'USD' },
  { symbol: 'GLD', name: 'SPDR Gold Shares ETF', category: 'us', exchange: 'NYSE Arca', currency: 'USD' },

  // Forex
  { symbol: 'EURUSD=X', name: 'EUR / USD', category: 'forex', exchange: 'FX', currency: 'USD' },
  { symbol: 'GBPUSD=X', name: 'GBP / USD', category: 'forex', exchange: 'FX', currency: 'USD' },
  { symbol: 'USDJPY=X', name: 'USD / JPY', category: 'forex', exchange: 'FX', currency: 'JPY' },
  { symbol: 'AUDUSD=X', name: 'AUD / USD', category: 'forex', exchange: 'FX', currency: 'USD' },
  { symbol: 'USDCAD=X', name: 'USD / CAD', category: 'forex', exchange: 'FX', currency: 'CAD' },
  { symbol: 'USDCHF=X', name: 'USD / CHF', category: 'forex', exchange: 'FX', currency: 'CHF' },
  { symbol: 'EURGBP=X', name: 'EUR / GBP', category: 'forex', exchange: 'FX', currency: 'GBP' },
  { symbol: 'DX-Y.NYB', name: 'US Dollar Index (DXY)', category: 'forex', exchange: 'ICE', currency: 'USD' },

  // Commodities
  { symbol: 'GC=F', name: 'Gold Futures', category: 'commodities', exchange: 'COMEX', currency: 'USD' },
  { symbol: 'SI=F', name: 'Silver Futures', category: 'commodities', exchange: 'COMEX', currency: 'USD' },
  { symbol: 'CL=F', name: 'Crude Oil WTI', category: 'commodities', exchange: 'NYMEX', currency: 'USD' },
  { symbol: 'BZ=F', name: 'Brent Crude Oil', category: 'commodities', exchange: 'ICE', currency: 'USD' },
  { symbol: 'NG=F', name: 'Natural Gas', category: 'commodities', exchange: 'NYMEX', currency: 'USD' },
  { symbol: 'HG=F', name: 'Copper Futures', category: 'commodities', exchange: 'COMEX', currency: 'USD' },

  // World Indices
  { symbol: '^GSPC', name: 'S&P 500', category: 'indices', exchange: 'US', currency: 'USD' },
  { symbol: '^IXIC', name: 'Nasdaq Composite', category: 'indices', exchange: 'US', currency: 'USD' },
  { symbol: '^DJI', name: 'Dow Jones Industrial', category: 'indices', exchange: 'US', currency: 'USD' },
  { symbol: '^VIX', name: 'CBOE Volatility Index', category: 'indices', exchange: 'CBOE', currency: 'USD' },
  { symbol: '^FTSE', name: 'FTSE 100', category: 'indices', exchange: 'London', currency: 'GBP' },
  { symbol: '^GDAXI', name: 'DAX Performance', category: 'indices', exchange: 'XETRA', currency: 'EUR' },
  { symbol: '^N225', name: 'Nikkei 225', category: 'indices', exchange: 'Tokyo', currency: 'JPY' },
  { symbol: '^HSI', name: 'Hang Seng Index', category: 'indices', exchange: 'HKEX', currency: 'HKD' },
];

const CURATED_MAP = new Map(CURATED_MARKETS.map((m) => [m.symbol.toUpperCase(), m]));

async function fetchJson(url, timeoutMs = 10_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json',
      },
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`HTTP ${res.status}: non-JSON response`);
    }
    if (!res.ok) {
      const msg = json?.msg || json?.message || json?.chart?.error?.description || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export function toBinancePair(symbol) {
  const upper = String(symbol || '').trim().toUpperCase();
  const match = /^([A-Z0-9]{2,12})-(USD|USDT|EUR|BTC|ETH)$/.exec(upper);
  if (!match) return null;
  return match[1] + (match[2] === 'USD' ? 'USDT' : match[2]);
}

function resampleCandles(candles, bucketSec) {
  if (!bucketSec || !candles.length) return candles;
  const buckets = new Map();
  for (const c of candles) {
    const bucket = Math.floor(c.time / bucketSec) * bucketSec;
    const prev = buckets.get(bucket);
    if (!prev) {
      buckets.set(bucket, {
        time: bucket,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume || 0,
      });
    } else {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
      prev.volume += c.volume || 0;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

function deduplicateSorted(candles) {
  const out = [];
  let lastTime = -Infinity;
  for (const c of candles) {
    if (!c || !Number.isFinite(c.time)) continue;
    if ([c.open, c.high, c.low, c.close].some((v) => !Number.isFinite(v))) continue;
    if (c.time === lastTime && out.length > 0) {
      out[out.length - 1] = c;
    } else if (c.time > lastTime) {
      out.push(c);
      lastTime = c.time;
    }
  }
  return out;
}

async function fetchBinanceCandles(symbol, interval) {
  const pair = toBinancePair(symbol);
  if (!pair) throw new Error('Not a Binance pair');
  const iv = BINANCE_IV[interval] || '1h';

  const [klines, ticker] = await Promise.all([
    fetchJson(`https://data-api.binance.vision/api/v3/klines?symbol=${pair}&interval=${iv}&limit=600`),
    fetchJson(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${pair}`).catch(() => null),
  ]);

  const candles = deduplicateSorted(
    klines.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
    }))
  );

  if (!candles.length) throw new Error('No Binance candles returned');

  const last = candles[candles.length - 1];
  const curated = CURATED_MAP.get(symbol.toUpperCase());
  const prevClose = ticker ? Number(ticker.openPrice) : (candles[candles.length - 2]?.close ?? last.open);
  const price = ticker ? Number(ticker.lastPrice) : last.close;

  return {
    provider: 'Binance',
    live: true,
    stream: {
      url: `wss://data-stream.binance.vision/ws/${pair.toLowerCase()}@kline_${iv}`,
      type: 'binance-kline',
      pair,
      interval: iv,
    },
    meta: {
      symbol: symbol.toUpperCase(),
      name: curated?.name || `${symbol.toUpperCase()}`,
      exchange: 'Binance',
      currency: symbol.toUpperCase().endsWith('-EUR') ? 'EUR' : 'USD',
      category: 'crypto',
      price,
      prevClose,
      change: price - prevClose,
      changePct: prevClose ? ((price - prevClose) / prevClose) * 100 : 0,
      dayHigh: ticker ? Number(ticker.highPrice) : last.high,
      dayLow: ticker ? Number(ticker.lowPrice) : last.low,
      volume: ticker ? Number(ticker.volume) : last.volume,
    },
    candles,
  };
}

async function fetchCoinbaseCandles(symbol, interval) {
  const gran = COINBASE_GRANULARITY[interval];
  if (!gran) throw new Error('Unsupported Coinbase interval');
  const product = symbol.toUpperCase();
  const rows = await fetchJson(
    `https://api.exchange.coinbase.com/products/${encodeURIComponent(product)}/candles?granularity=${gran}`
  );
  if (!Array.isArray(rows) || !rows.length) throw new Error('No Coinbase candles');

  const candles = deduplicateSorted(
    rows
      .map((r) => ({
        time: Number(r[0]),
        low: Number(r[1]),
        high: Number(r[2]),
        open: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
      }))
      .sort((a, b) => a.time - b.time)
  );

  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2] || last;
  const curated = CURATED_MAP.get(product);

  return {
    provider: 'Coinbase',
    live: false,
    stream: null,
    meta: {
      symbol: product,
      name: curated?.name || product,
      exchange: 'Coinbase',
      currency: 'USD',
      category: 'crypto',
      price: last.close,
      prevClose: prev.close,
      change: last.close - prev.close,
      changePct: prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0,
      dayHigh: last.high,
      dayLow: last.low,
      volume: last.volume,
    },
    candles,
  };
}

async function fetchYahooCandles(symbol, interval) {
  const spec = YAHOO_IV[interval] || YAHOO_IV['1d'];
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let json = null;
  let lastErr = null;

  for (const host of hosts) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${spec.interval}&range=${spec.range}&includePrePost=false`;
    try {
      json = await fetchJson(url);
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!json) throw lastErr || new Error('Yahoo Finance unavailable');
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(json?.chart?.error?.description || `No data found for ${symbol}`);

  const q = result.indicators?.quote?.[0] || {};
  const ts = result.timestamp || [];
  let candles = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    if ([o, h, l, c].some((v) => v == null || !Number.isFinite(v))) continue;
    candles.push({
      time: ts[i],
      open: o,
      high: h,
      low: l,
      close: c,
      volume: Number.isFinite(q.volume?.[i]) ? q.volume[i] : 0,
    });
  }

  if (spec.resampleSec) {
    candles = resampleCandles(candles, spec.resampleSec);
  }
  candles = deduplicateSorted(candles);

  if (!candles.length) throw new Error(`No candles available for ${symbol}`);

  const m = result.meta || {};
  const last = candles[candles.length - 1];
  const curated = CURATED_MAP.get(symbol.toUpperCase());
  const price = Number.isFinite(m.regularMarketPrice) ? m.regularMarketPrice : last.close;
  const prevClose = Number.isFinite(m.chartPreviousClose)
    ? m.chartPreviousClose
    : Number.isFinite(m.previousClose)
      ? m.previousClose
      : (candles[candles.length - 2]?.close ?? last.open);

  const change = price - prevClose;
  const changePct = prevClose ? (change / prevClose) * 100 : 0;

  return {
    provider: 'Yahoo Finance',
    live: false,
    stream: null,
    meta: {
      symbol: m.symbol || symbol,
      name: curated?.name || m.longName || m.shortName || m.symbol || symbol,
      exchange: curated?.exchange || m.fullExchangeName || m.exchangeName || 'Global',
      currency: m.currency || curated?.currency || 'USD',
      category: curated?.category || inferCategory(symbol, m.instrumentType),
      price,
      prevClose,
      change,
      changePct,
      dayHigh: m.regularMarketDayHigh ?? last.high,
      dayLow: m.regularMarketDayLow ?? last.low,
      high52: m.fiftyTwoWeekHigh ?? null,
      low52: m.fiftyTwoWeekLow ?? null,
      volume: m.regularMarketVolume ?? last.volume,
    },
    candles,
  };
}

function inferCategory(symbol, instrumentType) {
  const s = String(symbol || '').toUpperCase();
  const t = String(instrumentType || '').toUpperCase();
  if (s.endsWith('=X') || s === 'DX-Y.NYB' || t === 'CURRENCY') return 'forex';
  if (s.endsWith('=F') || t === 'FUTURE') return 'commodities';
  if (s.startsWith('^') || t === 'INDEX') return 'indices';
  if (s.endsWith('-USD') || s.endsWith('-USDT') || t === 'CRYPTOCURRENCY') return 'crypto';
  return 'us';
}

export async function getCandles(rawSymbol, rawInterval = '1h') {
  const symbol = String(rawSymbol || 'BTC-USD').trim().toUpperCase();
  const interval = SUPPORTED_INTERVALS.includes(rawInterval) ? rawInterval : '1h';
  const cacheKey = `candles:${symbol}:${interval}`;
  const ttl = CACHE_TTL[interval] || 30_000;

  return cache.getOrSet(cacheKey, ttl, async () => {
    // Prefer Binance for supported crypto pairs (real-time WebSocket + full 4h support)
    if (toBinancePair(symbol)) {
      try {
        return await fetchBinanceCandles(symbol, interval);
      } catch {
        // Fallback to Coinbase then Yahoo
        try {
          return await fetchCoinbaseCandles(symbol, interval);
        } catch {
          return await fetchYahooCandles(symbol, interval);
        }
      }
    }
    return await fetchYahooCandles(symbol, interval);
  });
}

async function fetchSingleQuote(symbol) {
  const upper = symbol.toUpperCase();
  const pair = toBinancePair(upper);
  if (pair) {
    try {
      const t = await fetchJson(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${pair}`, 6_000);
      const curated = CURATED_MAP.get(upper);
      const price = Number(t.lastPrice);
      const prevClose = Number(t.openPrice);
      return {
        symbol: upper,
        name: curated?.name || upper,
        exchange: 'Binance',
        category: 'crypto',
        currency: 'USD',
        price,
        change: Number(t.priceChange),
        changePct: Number(t.priceChangePercent),
        live: true,
      };
    } catch {
      // fall through to Yahoo
    }
  }

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(upper)}?interval=1d&range=5d&includePrePost=false`;
    const json = await fetchJson(url, 6_000);
    const result = json?.chart?.result?.[0];
    const m = result?.meta;
    if (!m) return null;
    const curated = CURATED_MAP.get(upper);
    const price = m.regularMarketPrice;
    const prevClose = m.chartPreviousClose ?? m.previousClose ?? price;
    const change = price - prevClose;
    const changePct = prevClose ? (change / prevClose) * 100 : 0;
    return {
      symbol: m.symbol || upper,
      name: curated?.name || m.shortName || m.longName || upper,
      exchange: curated?.exchange || m.exchangeName || '',
      category: curated?.category || inferCategory(upper, m.instrumentType),
      currency: m.currency || 'USD',
      price,
      change,
      changePct,
      live: false,
    };
  } catch {
    return null;
  }
}

export async function getQuotes(symbols = []) {
  const unique = [...new Set(symbols.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean))].slice(0, 30);
  if (!unique.length) return [];

  const resolved = new Map();
  const uncachedBinance = [];
  const uncachedOther = [];

  for (const sym of unique) {
    const hit = cache.get(`quote:${sym}`);
    if (hit !== undefined) {
      if (hit) resolved.set(sym, hit);
    } else if (toBinancePair(sym)) {
      uncachedBinance.push(sym);
    } else {
      uncachedOther.push(sym);
    }
  }

  // Batch Binance tickers in a single HTTP request
  if (uncachedBinance.length) {
    try {
      const pairToSym = new Map();
      const pairs = uncachedBinance.map((sym) => {
        const pair = toBinancePair(sym);
        pairToSym.set(pair, sym);
        return pair;
      });
      const url = `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`;
      const rows = await fetchJson(url, 6_000);
      if (Array.isArray(rows)) {
        for (const t of rows) {
          const sym = pairToSym.get(t.symbol);
          if (!sym) continue;
          const curated = CURATED_MAP.get(sym);
          const q = {
            symbol: sym,
            name: curated?.name || sym,
            exchange: 'Binance',
            category: 'crypto',
            currency: 'USD',
            price: Number(t.lastPrice),
            change: Number(t.priceChange),
            changePct: Number(t.priceChangePercent),
            live: true,
          };
          cache.set(`quote:${sym}`, q, 15_000);
          resolved.set(sym, q);
        }
      }
    } catch {
      uncachedOther.push(...uncachedBinance);
    }
  }

  // Fetch non-Binance quotes in small concurrent chunks (max 4 at a time)
  for (let i = 0; i < uncachedOther.length; i += 4) {
    const chunk = uncachedOther.slice(i, i + 4);
    const chunkResults = await Promise.all(
      chunk.map((sym) => cache.getOrSet(`quote:${sym}`, 25_000, () => fetchSingleQuote(sym)))
    );
    chunkResults.forEach((q, idx) => {
      if (q) resolved.set(chunk[idx], q);
    });
  }

  return unique.map((sym) => resolved.get(sym)).filter(Boolean);
}

export async function searchSymbols(rawQuery) {
  const q = String(rawQuery || '').trim();
  if (!q) return CURATED_MARKETS.slice(0, 20);

  const lower = q.toLowerCase();
  const localMatches = CURATED_MARKETS.filter(
    (item) =>
      item.symbol.toLowerCase().includes(lower) ||
      item.name.toLowerCase().includes(lower) ||
      item.category.toLowerCase().includes(lower)
  );

  const cacheKey = `search:${lower}`;
  const remoteMatches = await cache.getOrSet(cacheKey, 180_000, async () => {
    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=14&newsCount=0`;
      const json = await fetchJson(url, 6_000);
      const quotes = Array.isArray(json?.quotes) ? json.quotes : [];
      return quotes
        .filter((item) => item?.symbol && item.quoteType !== 'OPTION')
        .map((item) => ({
          symbol: item.symbol,
          name: item.shortname || item.longname || item.symbol,
          exchange: item.exchDisp || item.exchange || '',
          category: inferCategory(item.symbol, item.quoteType),
          currency: 'USD',
        }));
    } catch {
      return [];
    }
  });

  const seen = new Set();
  const merged = [];
  for (const item of [...localMatches, ...remoteMatches]) {
    const key = item.symbol.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= 24) break;
  }
  return merged;
}
