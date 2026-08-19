# PCB Express - IoT Seismic & LoRa Gateway Dashboard

A real-time, full-stack IoT Seismic Monitoring Dashboard with live MQTT ingestion, continuous 3-axis waveform seismogram streaming, interactive telemetry analytics, and automated threshold alerts.

---

## 🌟 Key Features

- 📡 **Live MQTT Streaming**: Direct real-time connection to `mqtt.loggerindonesia.com:1883` with authenticated subscription to `#` (capturing `2N5V0UADWG`, `G1`, `G2`, and other telemetry feeds).
- 📈 **High-Visibility Telemetry Gauges**: Real-time monitoring of Battery Voltage (`vbat`), System Voltage (`vsys`), System Temperature (`tsys`), Battery Temp (`tbat`), Relative Humidity (`hsys`), Water/Signal Level (`wl`), and hardware status/error codes.
- ⚡ **Continuous 3-Axis Seismogram**: 60 FPS HTML5 canvas waveform stream (Vertical Z, North-South N, East-West E) with live **Peak Ground Acceleration (PGA)** in \(gal / cm/s^2\) and **MMI / BMKG Seismic Intensity Scale**. Includes tremor simulation tools for calibration.
- 📊 **Rolling Telemetry Charts**: Multi-channel time-series charts for voltage discharge curves, thermal ambient trends, and humidity.
- 💻 **Live MQTT Terminal / Packet Inspector**: Real-time raw MQTT message stream inspector with topic search, JSON formatting, message size tracking, copy-to-clipboard, and dynamic topic subscription.
- 🚨 **Visual & Audible Alarms**: Automated threshold alerts for low battery (`≤3.3V` warn / `≤3.0V` critical), elevated temperature (`≥45°C` warn / `≥60°C` critical), PGA (`≥15 gal`), and hardware error codes with 30s cooldown + optional sound beeps.
- 💾 **Data Export**: One-click download of captured time-series records to **CSV** or **JSON** for offline analysis.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js**: v18+ (tested with Node.js v26)
- **npm**: v9+

### 1. Start Both Backend & Frontend Concurrently

From the root project directory (`C:\Users\User\project\pcb-express-seismic-dashboard`):

```bash
npm run dev
```

This will concurrently launch:
- **Backend API & WebSocket Server**: `http://localhost:5000`
- **Frontend Dashboard (Vite)**: `http://localhost:5173`

Open your browser and navigate to:
👉 **[http://localhost:5173](http://localhost:5173)**

---

### 2. Or Run Separately

#### Run Backend Server:
```bash
cd server
npm start
```

#### Run Frontend Client:
```bash
cd client
npm run dev
```

---

## ⚙️ Configuration

MQTT and server settings are configured in `server/.env` (see `server/.env.example` – **never commit real credentials**):

```env
PORT=5000
MQTT_HOST=mqtt.loggerindonesia.com
MQTT_PORT=1883
MQTT_PROTOCOL=mqtt          # use mqtts + 8883 for TLS in production
MQTT_USERNAME=your_username
MQTT_PASSWORD=your_password
MQTT_TOPIC=#
CORS_ORIGINS=http://localhost:5173
# thresholds (optional, defaults in config.js)
# VBAT_LOW=3.3
# VBAT_CRITICAL=3.0
# TSYS_HIGH=45
# PGA_CRITICAL=15
```

Copy and edit:

```bash
cp server/.env.example server/.env
# then fill MQTT_USERNAME / MQTT_PASSWORD
```

> **Security:** `server/.env` is gitignored. `GET /api/health` no longer exposes `username`. MQTT over `mqtts` (8883) is recommended for prod. CORS is allowlisted via `CORS_ORIGINS` and rate-limited (`/api` 120/min, `/api/config` 10/min) with `helmet` headers.

### InfluxDB 3 persistence (localhost:8181)

`server/influxService.js` auto-detects InfluxDB 3 Core on `http://localhost:8181` (you run `influxdb3 serve --without-auth` – currently PID 10412). When `INFLUX_ENABLED=true` every MQTT packet is written as `seismic_telemetry` (+ `seismic_waveform`) and history falls back to memory if Influx is down.

```env
INFLUX_ENABLED=true
INFLUX_URL=http://localhost:8181
INFLUX_TOKEN=apiv3_X1JvgznG7GbFCv8IFtQUtBS1rvDGYeHOGMFClLfZhhYX5ldLS0a7dp8YKVmt3q3zRcIu0d0gP8Nm_ekgR5L9OQ
INFLUX_ORG=seismic-org
INFLUX_BUCKET=seismic
```

- DB `seismic` auto-created (`CREATE DATABASE IF NOT EXISTS`).
- Health: `GET /api/influx/health` + `GET /api/health` now shows `influx:{enabled,url,bucket,mode,reachable}`.
- History transparent: `GET /api/history/G1?limit=600` (or `?source=influx&range=1h&from=...&to=...`) prefers Influx, falls back to memory.
- Direct: `GET /api/influx/query?deviceId=G1&limit=10&range=5m`.
- Token (apiv3_…) is Bearer for v3; with `--without-auth` it’s ignored but kept for future auth. Keep `server/.env` gitignored.

Restart: `influxdb3 serve --node-id PCB-node --object-store file --data-dir C:\Users\User\.influxdb --without-auth` then `npm run dev` – check `💾 InfluxDB: ENABLED → … health OK`.

---

## 📡 REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend status, MQTT connection state, and uptime |
| `GET` | `/api/devices` | List all discovered devices and latest telemetry |
| `GET` | `/api/devices/:id` | Get telemetry details for a specific device |
| `GET` | `/api/history/:id` | Get time-series buffer points for charts |
| `GET` | `/api/raw?limit=100` | Get recent raw MQTT packet logs (limit 1-500) |
| `GET` | `/api/alerts?limit=50` | Get recent triggered alarm events (limit 1-100) |
| `GET` | `/api/history/:id?limit=600&from=&to=&range=&source=` | History (influx preferred, `source=memory|influx|auto`) |
| `GET` | `/api/influx/health` | InfluxDB status (`enabled, mode, reachable`) |
| `GET` | `/api/influx/query?deviceId=G1&limit=10` | Direct Influx SQL query |
| `GET` | `/api/config/thresholds` | Get live thresholds |
| `POST` | `/api/config/thresholds` | Update thresholds `{vbatLow:3.1}` |
| `GET` | `/healthz` | Liveness probe (no auth) |
| `POST` | `/api/config/subscribe` | Dynamically subscribe to a new MQTT topic (validated, 50 topic cap) |
| `POST` | `/api/config/reconnect` | Trigger MQTT reconnection (rate-limited) |

---

## 📁 Project Architecture

```
pcb-express-seismic-dashboard/
├── package.json                   # Monorepo runner with 'npm run dev'
├── README.md                      # Documentation
├── server/
│   ├── index.js                   # Express + Socket.IO server + Influx init
│   ├── config.js                  # Configuration & threshold + influx defaults
│   ├── influxService.js           # InfluxDB 3/2 writer + SQL/Flux query
│   ├── mqttService.js             # MQTT client, parser, WebSocket + Influx write
│   ├── deviceStore.js             # In-memory circular buffer & device registry
│   └── routes/
│       └── api.js                 # REST API + influx proxy endpoints
└── client/
    ├── vite.config.js             # Vite config with backend proxy
    ├── tailwind.config.js         # Custom dark seismic UI theme
    ├── src/
    │   ├── App.jsx                # Main layout and tab router
    │   ├── context/
    │   │   └── TelemetryContext.jsx # Live WebSocket state & telemetry provider
    │   └── components/
    │       ├── Navbar.jsx          # Header with broker status LED & clock
    │       ├── DeviceSelector.jsx  # Multi-station selector (G1, G2)
    │       ├── MetricCards.jsx     # Gauge cards for Vbat, Vsys, Tsys, Tbat, Hsys, WL
    │       ├── TelemetryCharts.jsx # Rolling time-series charts
    │       ├── SeismicWaveform.jsx # 3-axis continuous seismogram & PGA gauge
    │       ├── RawMqttFeed.jsx     # Live MQTT terminal console
    │       ├── AlertPanel.jsx      # Configurable threshold alarms
    │       └── ExportModal.jsx     # CSV/JSON data exporter
```
