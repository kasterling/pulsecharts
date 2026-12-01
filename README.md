# PulseCharts

A cloud-deployable, mobile-first & desktop TradingView-style charting PWA inspired by [LinkCharts](https://github.com/Mehal45/LinkCharts).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/kasterling/pulsecharts)
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new/github?repo=https://github.com/kasterling/pulsecharts)

## Features

- **Phone & Desktop Ready (PWA)**: Installable on iOS/Android via *Add to Home Screen* with bottom-sheet ergonomics, an inline mobile drawing strip, and a full desktop drawing rail, multi-chart toolbar, and 3-mode side panel (*Markets / Alerts / Paper Trade*).
- **Price Alerts (Synced Across Devices)**:
  - Crossing, Greater Than (`≥`), and Less Than (`≤`) triggers — *Only Once* or *Every Time* (with cooldown).
  - Rendered directly on the chart as labeled dashed price lines.
  - Convert any selected Horizontal Line drawing into a price alert in 1 tap (`🔔 Alert`).
  - Synthesized audio chime, clickable toast notifications, optional browser notifications, and persistent trigger log.
- **Paper Trading Simulator (Live & Bar Replay)**:
  - Virtual `$100,000` portfolio with **Market**, **Limit**, and **Stop** orders (Long & Short) plus 1-tap sizing (`$1k`, `$5k`, `$10k`, `25% Cash`) and **Auto SL/TP**.
  - Open positions (entry, TP, SL) and pending orders draw directly on the chart.
  - Automatic Limit/Stop order fills and Stop-Loss / Take-Profit execution against both live prices and Bar Replay candles, with live Equity, Open P&L, Realized P&L, Win Rate, and Trade History.
- **Touch-Friendly Drawing Tools (Synced per Symbol)**:
  - Trend Line, Trend Ray, Horizontal Support/Resistance Level, Horizontal Ray, Vertical Line, Price Zone Rectangle, and Fibonacci Retracement (`0`–`1` with golden zone shading).
  - **OHLC Magnet Snap**, tap-to-place or drag-to-draw on touchscreens, drag handles, recolor, resize line width, clone, or delete.
- **Multi-Chart Layouts & Crosshair Sync**:
  - Switch between **Single Chart**, **2 Side-by-Side**, **2 Stacked** (ideal for phone portrait & multi-timeframe views), and **2 × 2 Grid**.
  - Optional sync toggles for **Crosshair**, **Symbol**, and **Timeframe** across charts.
- **Bar Replay Mode**:
  - Click or tap any historical bar (or tap *50 Bars Back*) to hide future candles, then **Play / Pause** (`1×`–`25×`) or step forward/backward bar-by-bar with live indicator updates and paper trading execution.
- **Global Markets (Zero API Keys Required)**:
  - **Crypto (Real-Time)**: Historical candles via Binance public API + live WebSocket streaming (`data-stream.binance.vision`) with Coinbase & Yahoo fallback.
  - **US Stocks & ETFs**: NASDAQ & NYSE stocks and ETFs via Yahoo Finance with global ticker search.
  - **Forex, Commodities & World Indices**: Major FX pairs, Gold/Silver/Oil/NatGas futures, S&P 500, Nasdaq, Dow, VIX, FTSE, DAX, Nikkei, Hang Seng.
- **16 Technical Indicators + 1-Tap Presets**:
  - **Overlays**: SMA, EMA, WMA, Hull MA (HMA), VWAP, Bollinger Bands, Keltner Channels, Donchian Channels, Supertrend, Parabolic SAR.
  - **Synchronized Sub-Panes**: RSI, MACD, Stochastic Oscillator, ATR, OBV, CCI.
- **6 Chart Styles**: Candles, Hollow Candles, Heikin Ashi, Line, Area, OHLC Bars + Volume + Linear / Log / `%` scales.
- **Live Phone ↔ Desktop Sync & Optional Privacy Lock**: Real-time SSE workspace sync + optional `APP_PASSCODE` HttpOnly session lock.
- **4 Curated Themes**: *Obsidian Dark*, *Daylight Crisp*, *Calm Mind*, and *Color-Blind Safe*.

## Desktop Shortcuts

| Keys | Action |
|---|---|
| `/` | Symbol search |
| `I` · `L` · `Alt+A` | Indicators · Toggle Log scale · Price Alerts |
| `Alt+T` / `Alt+H` / `Alt+J` / `Alt+V` / `Alt+F` / `Alt+Shift+R` | Trend / H-Line / H-Ray / V-Line / Fib / Price Zone |
| `Alt+R` · `Shift+Space` · `Shift+→` / `Shift+←` | Bar Replay toggle · Play/Pause · Step bar |
| `Alt+1` … `Alt+4` | Select active chart pane |
| `Del` · `Esc` | Delete selected drawing · Cancel tool / Close modal |

## Quick Start

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Cloud Deployment (Phone + Desktop Access)

### Option 1: Railway (Recommended — supports persistent volumes)
1. Click the **Deploy on Railway** button above (or create a project from `kasterling/pulsecharts` in [Railway](https://railway.com)).
2. *(Optional)* Attach a Volume mounted at `/app/data` so your watchlists, drawings, alerts, and paper portfolio persist across redeploys.
3. *(Optional)* Set `APP_PASSCODE` in Variables to lock your hosted instance behind a passcode.
4. Generate a public domain in Railway Networking → open your HTTPS URL on desktop and phone!

### Option 2: Render (Free tier)
1. Click the **Deploy to Render** button above (auto-configures via `render.yaml`).
2. *(Optional)* Set `APP_PASSCODE` during setup to keep your instance private.
3. For persistent disk storage across restarts on paid plans, mount a Disk at `/var/data` and set `DATA_DIR=/var/data`.

### Option 3: Docker / Any VPS
```bash
docker build -t pulsecharts .
docker run -d -p 3000:3000 -v pulsecharts_data:/app/data -e APP_PASSCODE=your-secret pulsecharts
```

## Installing on Your Phone
- **iPhone (Safari)**: Open your deployed URL → tap **Share** → **Add to Home Screen**.
- **Android (Chrome)**: Open your deployed URL → tap **Install App** (or Menu → **Add to Home screen**).
- To pair devices, open **Settings → Themes & Cloud Sync** and use the same **Workspace Key** (or tap **Copy Pairing Link**).
