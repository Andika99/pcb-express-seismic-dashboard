const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const config = require('./config');
const apiRoutes = require('./routes/api');
const mqttService = require('./mqttService');
const store = require('./deviceStore');

const app = express();
const server = http.createServer(app);

// Security headers
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

// CORS – restricted to env allowlist
const corsOrigins = config.corsOrigins;
const corsOptions = {
  origin: corsOrigins === '*' ? '*' : function (origin, cb) {
    // Allow non-browser (curl, health checks) with no origin
    if (!origin) return cb(null, true);
    if (corsOrigins.length === 0) return cb(null, false);
    if (corsOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST'],
  credentials: false
};
app.use(cors(corsOptions));
app.use(express.json({ limit: '100kb' }));

// Global rate limiter for API
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api', apiLimiter);

// Stricter limiter for mutating config endpoints (applied in routes as well)
const configLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many config requests.' }
});
app.use('/api/config', configLimiter);

// API Endpoints
app.use('/api', apiRoutes);

// Serve client build if present in production
const clientDist = path.join(__dirname, '../client/dist');
app.use(express.static(clientDist));

// Setup Socket.IO
const io = new Server(server, {
  cors: {
    origin: corsOrigins === '*' ? '*' : corsOrigins,
    methods: ['GET', 'POST']
  }
});

let connectedSockets = 0;

io.on('connection', (socket) => {
  connectedSockets++;
  store.stats.connectedClients = connectedSockets;
  console.log(`[WS] Client connected (${socket.id}). Total clients: ${connectedSockets}`);

  // Send current state snapshot to newly connected client
  socket.emit('init:state', {
    stats: store.getStats(),
    devices: store.getAllDevices(),
    alerts: store.getAlerts(20),
    rawMessages: store.getRawMessages(30)
  });

  socket.on('disconnect', () => {
    connectedSockets = Math.max(0, connectedSockets - 1);
    store.stats.connectedClients = connectedSockets;
    console.log(`[WS] Client disconnected. Total clients: ${connectedSockets}`);
  });
});

// Initialize InfluxDB (if enabled) then MQTT
let influxService = null;
try {
  influxService = require('./influxService');
  influxService.init();
} catch (e) { console.warn('[Influx] init skip', e.message); }
// Initialize MQTT Service
mqttService.init(io);

// Health check outside rate limit for LB (lightweight)
app.get('/healthz', (req, res) => res.json({ status: 'ok' }));

// Catch-all for single-page application – must be after /api
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) {
      res.status(200).send('PCB Express Seismic Dashboard API Server Running. Start Vite client or build frontend.');
    }
  });
});

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'CORS not allowed' });
  }
  console.error('[Express Error]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

server.listen(config.port, () => {
  console.log(`====================================================`);
  console.log(`🚀 PCB Express Seismic Dashboard Server Running`);
  console.log(`📡 Port: http://localhost:${config.port}`);
  console.log(`📊 MQTT Host: ${config.mqtt.host || '(not configured)'}:${config.mqtt.port}`);
  console.log(`🏷️  Subscribed Topic: ${config.mqtt.topic}`);
  console.log(`🔒 CORS Origins: ${Array.isArray(corsOrigins) ? corsOrigins.join(',') : corsOrigins}`);
  if (influxService) {
    const st = influxService.getStatus();
    console.log(`💾 InfluxDB: ${st.enabled ? `ENABLED → ${st.url} bucket=${st.bucket}` : 'disabled (set INFLUX_ENABLED=true)'}`);
    if (st.initError) console.warn(`   ↳ ${st.initError}`);
  }
  if (!config.mqtt.host || !config.mqtt.username) {
    console.warn('[WARN] MQTT_HOST or MQTT_USERNAME not set – check server/.env (see .env.example)');
  }
  console.log(`====================================================`);
});

// Graceful shutdown
async function shutdown(signal) {
  console.log(`[Shutdown] Received ${signal}, closing...`);
  try { mqttService.disconnect(); } catch (_) {}
  try { if (influxService) await influxService.close(); } catch (_) {}
  try { if (influxService) await influxService.flush(); } catch (_) {}
  server.close(() => {
    console.log('[Shutdown] HTTP server closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
