const express = require('express');
const router = express.Router();
const store = require('../deviceStore');
const mqttService = require('../mqttService');
const config = require('../config');

// Health and broker status – never expose credentials
router.get('/health', async (req, res) => {
  let influx = null;
  try {
    const influxService = require('../influxService');
    influx = { ...influxService.getStatus(), reachable: await influxService.healthCheck().catch(()=>false) };
    // hide token
    delete influx.initError;
  } catch {}
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    stats: store.getStats(),
    config: {
      broker: config.mqtt.host ? `${config.mqtt.host}:${config.mqtt.port}` : 'not-configured',
      topic: config.mqtt.topic,
      protocol: config.mqtt.protocol
      // username intentionally omitted
    },
    influx
  });
});

// List all devices
router.get('/devices', (req, res) => {
  const devices = store.getAllDevices();
  res.json({
    count: devices.length,
    devices
  });
});

// Get specific device details
router.get('/devices/:id', (req, res) => {
  const device = store.getDevice(req.params.id);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }
  res.json(device);
});

// Helpers
function clampLimit(val, def, min, max) {
  const n = parseInt(val, 10);
  if (isNaN(n)) return def;
  return Math.min(max, Math.max(min, n));
}
function isValidTopic(topic) {
  if (typeof topic !== 'string') return false;
  const t = topic.trim();
  if (t.length === 0 || t.length > 256) return false;
  // Allow alphanumeric, /, +, #, -, _, ., $, : and wildcards per MQTT spec; reject control chars
  if (/[\x00-\x1F\x7F]/.test(t)) return false;
  // '#' must be alone or at end after '/'
  if (t.includes('#') && t !== '#' && !t.endsWith('/#')) return false;
  return true;
}

// Get time-series history for a device – prefers InfluxDB if enabled, fallback to memory
router.get('/history/:id', async (req, res) => {
  const limit = clampLimit(req.query.limit, 100, 1, 2000);
  const source = (req.query.source || 'auto').toLowerCase(); // auto|influx|memory
  const from = req.query.from;
  const to = req.query.to;
  const range = req.query.range; // e.g. 5m, 1h, 24h

  // try influx if enabled and source != memory
  if (source !== 'memory') {
    try {
      const influxService = require('../influxService');
      if (influxService.isEnabled()) {
        const rows = await influxService.queryHistory(req.params.id, { limit, from, to, range });
        if (Array.isArray(rows)) {
          return res.json({
            deviceId: req.params.id,
            count: rows.length,
            history: rows,
            source: 'influxdb',
            bucket: require('../config').influx.bucket
          });
        }
      }
    } catch (e) {
      console.warn('[API history influx]', e.message);
    }
    if (source === 'influx') {
      return res.status(503).json({ error: 'InfluxDB not available or query failed' });
    }
  }
  // fallback memory
  const history = store.getDeviceHistory(req.params.id, limit);
  res.json({
    deviceId: req.params.id,
    count: history.length,
    history,
    source: 'memory'
  });
});

// Get raw MQTT packets log
router.get('/raw', (req, res) => {
  const limit = clampLimit(req.query.limit, 100, 1, 500);
  res.json({
    messages: store.getRawMessages(limit)
  });
});

// Get alert log
router.get('/alerts', (req, res) => {
  const limit = clampLimit(req.query.limit, 50, 1, 100);
  res.json({
    alerts: store.getAlerts(limit)
  });
});

// Subscribe to new topic dynamically
router.post('/config/subscribe', (req, res) => {
  const { topic } = req.body;
  if (!topic || !isValidTopic(topic)) {
    return res.status(400).json({ error: 'Valid topic is required (1-256 chars, MQTT wildcards #/+ allowed)' });
  }
  const ok = mqttService.subscribe(topic.trim());
  if (!ok) return res.status(503).json({ error: 'MQTT not connected, try again later' });
  res.json({ status: 'subscribed', topic: topic.trim() });
});

// Thresholds – get / update (single source)
router.get('/config/thresholds', (req, res) => {
  res.json(config.thresholds);
});
router.post('/config/thresholds', (req, res) => {
  const allowed = ['vbatLow', 'vbatCritical', 'tsysHigh', 'tsysCritical', 'hsysHigh', 'pgaCritical', 'alertCooldownMs'];
  const patch = {};
  for (const k of allowed) {
    if (req.body[k] !== undefined) {
      const v = Number(req.body[k]);
      if (isNaN(v)) return res.status(400).json({ error: `Invalid ${k}` });
      patch[k] = v;
    }
  }
  if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'No thresholds provided' });
  Object.assign(config.thresholds, patch);
  res.json({ status: 'updated', thresholds: config.thresholds });
});

// InfluxDB health + proxy query
router.get('/influx/health', async (req, res) => {
  try {
    const influxService = require('../influxService');
    const st = influxService.getStatus();
    const ok = await influxService.healthCheck();
    res.json({ ...st, reachable: ok, timestamp: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
router.get('/influx/query', async (req, res) => {
  // simple passthrough for debugging: ?deviceId=G1&limit=10&range=1h
  const deviceId = req.query.deviceId || req.query.id;
  if (!deviceId) return res.status(400).json({ error: 'deviceId required' });
  try {
    const influxService = require('../influxService');
    if (!influxService.isEnabled()) return res.status(503).json({ error: 'InfluxDB disabled' });
    const rows = await influxService.queryHistory(deviceId, { limit: req.query.limit, from: req.query.from, to: req.query.to, range: req.query.range });
    res.json({ deviceId, count: rows ? rows.length : 0, rows, source: 'influxdb' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Reconnect MQTT broker – protected by global configLimiter (10/min)
router.post('/config/reconnect', (req, res) => {
  mqttService.connect();
  res.json({ status: 'reconnecting' });
});

module.exports = router;
