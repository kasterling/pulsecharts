# PulseCharts

A cloud-deployable, mobile-first & desktop TradingView-style charting PWA inspired by [LinkCharts](https://github.com/Mehal45/LinkCharts).

## Features

- **Phone & Desktop Ready (PWA)**: Installable on iOS/Android via *Add to Home Screen* with bottom-sheet ergonomics and an inline mobile drawing strip, plus a full desktop drawing rail, multi-chart toolbar, and collapsible watchlist.
- **Touch-Friendly Drawing Tools (Synced per Symbol)**:
  - Trend Line, Trend Ray, Horizontal Support/Resistance Level, Horizontal Ray, Vertical Line, Price Zone Rectangle, and Fibonacci Retracement (`0`–`1` with golden zone shading).
  - **OHLC Magnet Snap**, tap-to-place or drag-to-draw on touchscreens, drag handles to adjust, recolor, resize line width, clone, or delete — synced per symbol across devices.
- **Multi-Chart Layouts & Crosshair Sync**:
  - Switch between **Single Chart**, **2 Side-by-Side**, **2 Stacked** (ideal for phone portrait or multi-timeframe views), and **2 × 2 Grid**.
  - Optional sync toggles for **Crosshair**, **Symbol**, and **Timeframe** across charts.
- **Bar Replay Mode**:
  - Click or tap any historical bar (or tap *50 Bars Back*) to hide future candles, then **Play / Pause** (`1×`–`25×`) or step forward/backward bar-by-bar with live indicator updates.
- **Global Markets (Zero API Keys Required)**:
  - **Crypto (Real-Time)**: Historical candles via Binance public API + live WebSocket streaming (`data-stream.binance.vision`) with Coinbase & Yahoo fallback.
  - **US Stocks & ETFs**: NASDAQ & NYSE stocks and ETFs via Yahoo Finance with global ticker search.
  - **Forex, Commodities & World Indices**: Major FX pairs, Gold/Silver/Oil/NatGas futures, S&P 500, Nasdaq, Dow, VIX, FTSE, DAX, Nikkei, Hang Seng.
- **16 Technical Indicators + 1-Tap Presets**:
  - **Overlays**: SMA, EMA, WMA, Hull MA (HMA), VWAP, Bollinger Bands, Keltner Channels, Donchian Channels, Supertrend, Parabolic SAR.
  - **Synchronized Sub-Panes**: RSI, MACD, Stochastic Oscillator, ATR, OBV, CCI.
  - Stack multiple instances, edit parameters/colors live, toggle visibility, or apply 1-tap presets (*Swing Trader*, *Intraday Momentum*, *Volatility Breakout*).
- **6 Chart Styles**: Candles, Hollow Candles, Heikin Ashi, Line, Area, OHLC Bars + toggleable Volume + Linear / Log / `%` scales.
- **Live Phone ↔ Desktop Sync & Optional Privacy Lock**: Real-time SSE workspace sync + optional `APP_PASSCODE` HttpOnly session lock.
- **4 Curated Themes**: *Obsidian Dark*, *Daylight Crisp*, *Calm Mind*, and *Color-Blind Safe*.

## Desktop Shortcuts

| Keys | Action |
|---|---|
| `/` | Symbol search |
| `I` · `L` | Indicators · Toggle Log scale |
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
1. Push this folder to a GitHub repository.
2. Create a new project in [Railway](https://railway.app) from your repo (auto-detects `Dockerfile` & `railway.json`).
3. *(Optional)* Attach a Volume mounted at `/app/data` so your synced watchlists & indicators persist across redeploys.
4. *(Optional)* Set `APP_PASSCODE` in Variables to keep your instance private.
5. Open the generated `https://...up.railway.app` URL on both desktop and phone!

### Option 2: Render
1. Push to GitHub and create a new **Blueprint** or **Web Service** in [Render](https://render.com) (`render.yaml` is included).
2. *(Optional)* Add a persistent disk mounted at `/var/data` and set `DATA_DIR=/var/data`.
3. *(Optional)* Set `APP_PASSCODE`.

### Option 3: Docker / Any VPS
```bash
docker build -t pulsecharts .
docker run -d -p 3000:3000 -v pulsecharts_data:/app/data -e APP_PASSCODE=your-secret pulsecharts
```

## Installing on Your Phone
- **iPhone (Safari)**: Open your deployed URL → tap **Share** → **Add to Home Screen**.
- **Android (Chrome)**: Open your deployed URL → tap **Install App** (or Menu → **Add to Home screen**).
- To pair multiple devices, open **Settings → Themes & Cloud Sync** and use the same **Workspace Key** (or tap **Copy Pairing Link**).
