const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config(); // also load from cwd/root if present (does not override)

function parseCorsOrigins() {
  const raw = process.env.CORS_ORIGINS;
  if (!raw || raw.trim() === '') {
    // In production, require explicit origins; in dev allow Vite default
    if (process.env.NODE_ENV === 'production') return [];
    return ['http://localhost:5173', 'http://localhost:3000'];
  }
  if (raw.trim() === '*') return '*';
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 5000,
  corsOrigins: parseCorsOrigins(),
  mqtt: {
    host: process.env.MQTT_HOST || '',
    port: parseInt(process.env.MQTT_PORT, 10) || 1883,
    protocol: process.env.MQTT_PROTOCOL || 'mqtt',
    username: process.env.MQTT_USERNAME || '',
    password: process.env.MQTT_PASSWORD || '',
    topic: process.env.MQTT_TOPIC || '#',
    reconnectPeriod: 3000,
    connectTimeout: 10000,
  },
  thresholds: {
    vbatLow: parseFloat(process.env.VBAT_LOW) || 3.3,
    vbatCritical: parseFloat(process.env.VBAT_CRITICAL) || 3.0,
    tsysHigh: parseFloat(process.env.TSYS_HIGH) || 45.0,
    tsysCritical: parseFloat(process.env.TSYS_CRITICAL) || 60.0,
    hsysHigh: parseFloat(process.env.HSYS_HIGH) || 85.0,
    pgaCritical: parseFloat(process.env.PGA_CRITICAL) || 15.0,
    alertCooldownMs: parseInt(process.env.ALERT_COOLDOWN_MS, 10) || 30000,
  },
  influx: {
    enabled: (process.env.INFLUX_ENABLED || 'false').toLowerCase() === 'true',
    url: process.env.INFLUX_URL || 'http://localhost:8181',
    token: process.env.INFLUX_TOKEN || '',
    org: process.env.INFLUX_ORG || 'seismic-org',
    bucket: process.env.INFLUX_BUCKET || 'seismic',
    // retention for queries, e.g. 5m/1h
  }
};
