import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURATED_MARKETS, getCandles, getQuotes, searchSymbols } from './server/providers.mjs';
import { WorkspaceStore } from './server/store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const VENDOR_LWC = path.join(
  __dirname,
  'node_modules',
  'lightweight-charts',
  'dist',
  'lightweight-charts.standalone.production.js'
);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const APP_PASSCODE = (process.env.APP_PASSCODE || '').trim();
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update(APP_PASSCODE || 'pulsecharts-local').digest('hex');
const COOKIE_NAME = 'pc_session';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const store = new WorkspaceStore(DATA_DIR);
await store.init();

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function makeAuthToken() {
  return crypto.createHmac('sha256', SESSION_SECRET).update(`pc:${APP_PASSCODE}`).digest('hex');
}

function isAuthenticated(req) {
  if (!APP_PASSCODE) return true;
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  const expected = makeAuthToken();
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function serveFile(res, filePath, cacheControl = 'public, max-age=300') {
  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // Health check endpoint for cloud platforms (Railway, Render, Fly.io)
    if (pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, uptime: process.uptime(), authRequired: Boolean(APP_PASSCODE) });
    }

    // Auth endpoints
    if (pathname === '/api/auth/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        authRequired: Boolean(APP_PASSCODE),
        authenticated: isAuthenticated(req),
      });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      if (!APP_PASSCODE) {
        return sendJson(res, 200, { ok: true });
      }
      const body = await readJsonBody(req);
      const provided = String(body?.passcode || '').trim();
      const valid =
        provided.length === APP_PASSCODE.length &&
        crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(APP_PASSCODE));
      if (!valid) {
        return sendJson(res, 401, { error: 'Incorrect passcode' });
      }
      const secureFlag = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      const cookie = `${COOKIE_NAME}=${makeAuthToken()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secureFlag}`;
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      return sendJson(res, 200, { ok: true }, {
        'Set-Cookie': `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      });
    }

    // Protect all other API endpoints when APP_PASSCODE is configured
    if (pathname.startsWith('/api/')) {
      if (!isAuthenticated(req)) {
        return sendJson(res, 401, { error: 'Authentication required', authRequired: true });
      }

      if (pathname === '/api/markets' && req.method === 'GET') {
        return sendJson(res, 200, { markets: CURATED_MARKETS });
      }

      if (pathname === '/api/candles' && req.method === 'GET') {
        const symbol = url.searchParams.get('symbol') || 'BTC-USD';
        const interval = url.searchParams.get('interval') || '1h';
        try {
          const data = await getCandles(symbol, interval);
          return sendJson(res, 200, data);
        } catch (err) {
          return sendJson(res, 502, { error: err?.message || 'Failed to load candles' });
        }
      }

      if (pathname === '/api/quotes' && req.method === 'GET') {
        const raw = url.searchParams.get('symbols') || '';
        const list = raw.split(',').map((s) => s.trim()).filter(Boolean);
        const quotes = await getQuotes(list);
        return sendJson(res, 200, { quotes });
      }

      if (pathname === '/api/search' && req.method === 'GET') {
        const q = url.searchParams.get('q') || '';
        const results = await searchSymbols(q);
        return sendJson(res, 200, { results });
      }

      if (pathname === '/api/state' && req.method === 'GET') {
        const workspace = url.searchParams.get('workspace') || 'default';
        const state = await store.getState(workspace);
        return sendJson(res, 200, { state });
      }

      if (pathname === '/api/state' && req.method === 'PUT') {
        const workspace = url.searchParams.get('workspace') || 'default';
        const senderId = req.headers['x-client-id'] || null;
        const body = await readJsonBody(req);
        const patch = body?.patch && typeof body.patch === 'object' ? body.patch : body;
        const state = await store.saveState(workspace, patch, senderId);
        return sendJson(res, 200, { state });
      }

      if (pathname === '/api/sync-stream' && req.method === 'GET') {
        const workspace = url.searchParams.get('workspace') || 'default';
        const clientId = url.searchParams.get('clientId') || '';

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ workspace })}\n\n`);

        const unsubscribe = store.subscribe(workspace, res, clientId);
        const heartbeat = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(heartbeat);
            unsubscribe();
          }
        }, 25_000);

        req.on('close', () => {
          clearInterval(heartbeat);
          unsubscribe();
        });
        return;
      }

      return sendJson(res, 404, { error: 'Unknown API route' });
    }

    // Serve vendored TradingView Lightweight Charts locally (zero CDN reliance)
    if (pathname === '/vendor/lightweight-charts.js') {
      return serveFile(res, VENDOR_LWC, 'public, max-age=86400');
    }

    // Serve static files from public/
    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safePath = path.resolve(PUBLIC_DIR, relPath);
    if (!safePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const noCache = relPath === 'index.html' || relPath === 'sw.js' || relPath === 'manifest.json';
    await serveFile(res, safePath, noCache ? 'no-cache' : 'public, max-age=300');
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err?.message || 'Internal server error' });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`PulseCharts running on http://${HOST}:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
  if (APP_PASSCODE) console.log('Passcode protection: ENABLED');
});
