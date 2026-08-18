# PCB Express - IoT Seismic & LoRa Gateway Dashboard

A real-time, full-stack IoT Seismic Monitoring Dashboard with live MQTT ingestion, continuous 3-axis waveform seismogram streaming, interactive telemetry analytics, station mapping, and automated threshold alerts.

---

## 🌟 Key Features

- 📡 **Live MQTT Streaming**: Direct real-time connection to `mqtt.loggerindonesia.com:1883` with authenticated subscription to `#` (capturing `2N5V0UADWG`, `G1`, `G2`, and other telemetry feeds).
- 📈 **High-Visibility Telemetry Gauges**: Real-time monitoring of Battery Voltage (`vbat`), System Voltage (`vsys`), System Temperature (`tsys`), Battery Temp (`tbat`), Relative Humidity (`hsys`), Water/Signal Level (`wl`), and hardware status/error codes.
- ⚡ **Continuous 3-Axis Seismogram**: 60 FPS HTML5 canvas waveform stream (Vertical Z, North-South N, East-West E) with live **Peak Ground Acceleration (PGA)** in \(gal / cm/s^2\) and **MMI / BMKG Seismic Intensity Scale**. Includes tremor simulation tools for calibration.
- 📊 **Rolling Telemetry Charts**: Multi-channel time-series charts for voltage discharge curves, thermal ambient trends, and humidity.
- 💻 **Live MQTT Terminal / Packet Inspector**: Real-time raw MQTT message stream inspector with topic search, JSON formatting, message size tracking, copy-to-clipboard, and dynamic topic subscription.
- 🚨 **Visual & Audible Alarms**: Automated threshold alerts for low battery voltage (\(< 3.0V\)), elevated temperature (\(> 45^\circ C\)), and hardware error codes with optional sound beeps.
- 🗺️ **Geospatial Station Map**: Interactive station locator displaying deployed seismic nodes and LoRa gateways.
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

MQTT and server settings are configured in `server/.env`:

```env
PORT=5000
MQTT_HOST=mqtt.loggerindonesia.com
MQTT_PORT=1883
MQTT_USERNAME=seismic
MQTT_PASSWORD=seislogger
MQTT_TOPIC=#
```

---

## 📡 REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend status, MQTT connection state, and uptime |
| `GET` | `/api/devices` | List all discovered devices and latest telemetry |
| `GET` | `/api/devices/:id` | Get telemetry details for a specific device |
| `GET` | `/api/history/:id` | Get time-series buffer points for charts |
| `GET` | `/api/raw` | Get recent raw MQTT packet logs |
| `GET` | `/api/alerts` | Get recent triggered alarm events |
| `POST` | `/api/config/subscribe` | Dynamically subscribe to a new MQTT topic |
| `POST` | `/api/config/reconnect` | Trigger MQTT reconnection |

---

## 📁 Project Architecture

```
pcb-express-seismic-dashboard/
├── package.json                   # Monorepo runner with 'npm run dev'
├── README.md                      # Documentation
├── server/
│   ├── index.js                   # Express + Socket.IO server
│   ├── config.js                  # Configuration & threshold defaults
│   ├── mqttService.js             # MQTT client, parser, and WebSocket broadcaster
│   ├── deviceStore.js             # In-memory circular buffer & device registry
│   └── routes/
│       └── api.js                 # REST API endpoints
└── client/
    ├── vite.config.js             # Vite config with backend proxy
    ├── tailwind.config.js         # Custom dark seismic UI theme
    ├── src/
    │   ├── App.jsx                # Main layout and tab router
    │   ├── context/
    │   │   └── TelemetryContext.jsx # Live WebSocket state & telemetry provider
    │   └── components/
    │       ├── Navbar.jsx          # Header with broker status LED & clock
    │       ├── DeviceSelector.jsx  # Multi-station selector (G1, G2, 2N5V0UADWG)
    │       ├── MetricCards.jsx     # Gauge cards for Vbat, Vsys, Tsys, Tbat, Hsys, WL
    │       ├── TelemetryCharts.jsx # Rolling time-series charts
    │       ├── SeismicWaveform.jsx # 3-axis continuous seismogram & PGA gauge
    │       ├── StationMap.jsx      # Geospatial station locator
    │       ├── RawMqttFeed.jsx     # Live MQTT terminal console
    │       ├── AlertPanel.jsx      # Configurable threshold alarms
    │       └── ExportModal.jsx     # CSV/JSON data exporter
```
