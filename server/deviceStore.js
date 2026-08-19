/**
 * Device and Telemetry In-Memory Store
 * Manages device registry, telemetry time-series ring buffers, alert history, and raw MQTT feeds.
 */

const MAX_HISTORY_PER_DEVICE = 2000;
const MAX_RAW_MESSAGES = 500;
const MAX_ALERTS = 100;
const OFFLINE_THRESHOLD_MS = 30000; // mark offline after 30s without packet

class DeviceStore {
  constructor() {
    this.devices = new Map(); // id -> DeviceState
    this.history = new Map(); // id -> Array<TelemetryPoint>
    this.rawMessages = [];    // Array<RawMqttMessage>
    this.alerts = [];         // Array<AlertEvent>
    this.stats = {
      totalMessagesReceived: 0,
      connectedClients: 0,
      mqttStatus: 'disconnected',
      lastPacketTime: null,
      startTime: Date.now()
    };
  }

  setMqttStatus(status) {
    this.stats.mqttStatus = status;
  }

  // Device registration / update
  updateDevice(deviceId, data) {
    const now = new Date().toISOString();
    const existing = this.devices.get(deviceId) || {
      id: deviceId,
      name: deviceId,
      firstSeen: now,
      lastSeen: now,
      online: true,
      type: data.type || 'station',
      version: data.version || 'unknown',
      code: data.code || 'standby',
      error: data.error || '00000',
      latestData: {},
      location: this.getDefaultLocation(deviceId)
    };

    const updated = {
      ...existing,
      lastSeen: now,
      online: true,
      version: data.version || existing.version,
      code: data.code || existing.code,
      error: data.error || existing.error,
      type: data.type !== undefined ? data.type : existing.type,
      latestData: {
        ...existing.latestData,
        ...data.metrics,
        timestamp: data.timestamp || now
      }
    };

    this.devices.set(deviceId, updated);

    // Append to time-series history
    if (data.metrics && Object.keys(data.metrics).length > 0) {
      if (!this.history.has(deviceId)) {
        this.history.set(deviceId, []);
      }
      const deviceHistory = this.history.get(deviceId);
      const point = {
        timestamp: data.timestamp || now,
        ...data.metrics,
        code: data.code,
        error: data.error
      };
      deviceHistory.push(point);
      if (deviceHistory.length > MAX_HISTORY_PER_DEVICE) {
        deviceHistory.shift();
      }
    }

    return updated;
  }

  getDefaultLocation(deviceId) {
    // Default GPS coordinates in Indonesia region for common seismic stations
    const defaults = {
      'G1': { lat: -6.9175, lng: 107.6191, name: 'Seismic Station G1 (Bandung)' },
      'G2': { lat: -7.2575, lng: 112.7521, name: 'Seismic Station G2 (Surabaya)' },
      '2N5V0UADWG': { lat: -6.2088, lng: 106.8456, name: 'LoRa Gate 2N5V0UADWG (Jakarta)' }
    };
    if (defaults[deviceId]) return defaults[deviceId];
    // Deterministic pseudo-random so pin is stable across restarts
    let hash = 0;
    for (let i = 0; i < deviceId.length; i++) hash = ((hash << 5) - hash) + deviceId.charCodeAt(i);
    hash = Math.abs(hash);
    const latJitter = ((hash % 1000) / 1000 - 0.5) * 4;
    const lngJitter = (((hash >> 10) % 1000) / 1000 - 0.5) * 6;
    return {
      lat: -6.2 + latJitter,
      lng: 106.8 + lngJitter,
      name: `Station ${deviceId}`
    };
  }

  addRawMessage(topic, payload, size) {
    this.stats.totalMessagesReceived++;
    this.stats.lastPacketTime = new Date().toISOString();

    // Truncate very large payloads to avoid memory/DOM blow-up (keep first 8KB)
    const MAX_PAYLOAD_STORE = 8192;
    const storedPayload = typeof payload === 'string' && payload.length > MAX_PAYLOAD_STORE
      ? payload.slice(0, MAX_PAYLOAD_STORE) + `…[${payload.length - MAX_PAYLOAD_STORE} bytes truncated]`
      : payload;

    const rawItem = {
      id: Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      topic,
      payload: storedPayload,
      size: size || (typeof payload === 'string' ? Buffer.byteLength(payload) : payload.length)
    };

    this.rawMessages.unshift(rawItem);
    if (this.rawMessages.length > MAX_RAW_MESSAGES) {
      this.rawMessages.pop();
    }

    return rawItem;
  }

  addAlert(alert) {
    const alertItem = {
      id: Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      level: alert.level || 'warning', // 'info', 'warning', 'critical'
      deviceId: alert.deviceId,
      message: alert.message,
      metric: alert.metric,
      value: alert.value
    };

    this.alerts.unshift(alertItem);
    if (this.alerts.length > MAX_ALERTS) {
      this.alerts.pop();
    }

    return alertItem;
  }

  _isOnline(device) {
    if (!device.lastSeen) return false;
    return (Date.now() - new Date(device.lastSeen).getTime()) < OFFLINE_THRESHOLD_MS;
  }

  getAllDevices() {
    return Array.from(this.devices.values()).map(d => ({
      ...d,
      online: this._isOnline(d)
    }));
  }

  getDevice(deviceId) {
    const d = this.devices.get(deviceId);
    if (!d) return null;
    return { ...d, online: this._isOnline(d) };
  }

  getDeviceHistory(deviceId, limit = 100) {
    const hist = this.history.get(deviceId) || [];
    return hist.slice(-limit);
  }

  getRawMessages(limit = 100) {
    return this.rawMessages.slice(0, limit);
  }

  getAlerts(limit = 50) {
    return this.alerts.slice(0, limit);
  }

  getStats() {
    return {
      ...this.stats,
      deviceCount: this.devices.size,
      alertCount: this.alerts.length,
      uptimeSeconds: Math.floor((Date.now() - this.stats.startTime) / 1000)
    };
  }
}

module.exports = new DeviceStore();
