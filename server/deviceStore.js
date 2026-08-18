/**
 * Device and Telemetry In-Memory Store
 * Manages device registry, telemetry time-series ring buffers, alert history, and raw MQTT feeds.
 */

const MAX_HISTORY_PER_DEVICE = 2000;
const MAX_RAW_MESSAGES = 500;
const MAX_ALERTS = 100;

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
    return defaults[deviceId] || {
      lat: -6.2 + (Math.random() - 0.5) * 4,
      lng: 106.8 + (Math.random() - 0.5) * 6,
      name: `Station ${deviceId}`
    };
  }

  addRawMessage(topic, payload, size) {
    this.stats.totalMessagesReceived++;
    this.stats.lastPacketTime = new Date().toISOString();

    const rawItem = {
      id: Date.now().toString() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      topic,
      payload,
      size: size || payload.length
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

  getAllDevices() {
    return Array.from(this.devices.values());
  }

  getDevice(deviceId) {
    return this.devices.get(deviceId) || null;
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
