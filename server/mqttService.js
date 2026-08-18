const mqtt = require('mqtt');
const config = require('./config');
const store = require('./deviceStore');

class MqttService {
  constructor() {
    this.client = null;
    this.io = null;
    this.subscribedTopics = new Set();
  }

  init(io) {
    this.io = io;
    this.connect();
  }

  connect() {
    const brokerUrl = `${config.mqtt.protocol}://${config.mqtt.host}:${config.mqtt.port}`;
    const options = {
      username: config.mqtt.username,
      password: config.mqtt.password,
      reconnectPeriod: config.mqtt.reconnectPeriod,
      connectTimeout: config.mqtt.connectTimeout,
      clientId: `seismic_dash_${Math.random().toString(16).substring(2, 8)}`,
      clean: true
    };

    console.log(`[MQTT] Connecting to ${brokerUrl} as ${options.username}...`);
    store.setMqttStatus('connecting');
    this.broadcastStatus('connecting');

    try {
      this.client = mqtt.connect(brokerUrl, options);

      this.client.on('connect', () => {
        console.log(`[MQTT] Successfully connected to broker ${config.mqtt.host}`);
        store.setMqttStatus('connected');
        this.broadcastStatus('connected');

        // Subscribe to all topics (#)
        this.subscribe(config.mqtt.topic || '#');
      });

      this.client.on('message', (topic, messageBuffer) => {
        this.handleMessage(topic, messageBuffer);
      });

      this.client.on('reconnect', () => {
        console.log('[MQTT] Attempting to reconnect...');
        store.setMqttStatus('reconnecting');
        this.broadcastStatus('reconnecting');
      });

      this.client.on('close', () => {
        console.log('[MQTT] Connection closed');
        store.setMqttStatus('disconnected');
        this.broadcastStatus('disconnected');
      });

      this.client.on('offline', () => {
        console.log('[MQTT] Client offline');
        store.setMqttStatus('offline');
        this.broadcastStatus('offline');
      });

      this.client.on('error', (err) => {
        console.error('[MQTT Error]', err.message);
        store.setMqttStatus('error');
        this.broadcastStatus('error', err.message);
      });
    } catch (err) {
      console.error('[MQTT Init Error]', err.message);
      store.setMqttStatus('error');
      this.broadcastStatus('error', err.message);
    }
  }

  subscribe(topicPattern) {
    if (!this.client || !this.client.connected) return;
    this.client.subscribe(topicPattern, (err) => {
      if (err) {
        console.error(`[MQTT] Subscription failed for ${topicPattern}:`, err.message);
      } else {
        this.subscribedTopics.add(topicPattern);
        console.log(`[MQTT] Subscribed to topic: ${topicPattern}`);
      }
    });
  }

  handleMessage(topic, messageBuffer) {
    const rawString = messageBuffer.toString();
    const rawItem = store.addRawMessage(topic, rawString, messageBuffer.length);

    // Broadcast raw message immediately to MQTT console listeners
    if (this.io) {
      this.io.emit('mqtt:raw', rawItem);
    }

    // Parse and normalize telemetry
    try {
      const parsed = this.parsePayload(topic, rawString);
      if (parsed && parsed.deviceId) {
        const updatedDevice = store.updateDevice(parsed.deviceId, parsed);

        // Check for threshold alerts
        this.checkThresholds(parsed.deviceId, parsed.metrics, parsed.error);

        // Broadcast live telemetry update
        if (this.io) {
          this.io.emit('telemetry:update', {
            deviceId: parsed.deviceId,
            device: updatedDevice,
            packet: parsed,
            rawTopic: topic,
            timestamp: parsed.timestamp || new Date().toISOString()
          });

          // If packet contains waveform spectrum array, broadcast waveform event
          if (parsed.spectrum && parsed.spectrum.length > 0) {
            this.io.emit('seismic:spectrum', {
              deviceId: parsed.deviceId,
              timestamp: parsed.timestamp,
              vin: parsed.metrics.vin || parsed.metrics.vbat || parsed.metrics.vsys,
              spectrum: parsed.spectrum,
              pga: parsed.metrics.pga,
              rms: parsed.metrics.rms,
              baseline: parsed.metrics.baseline
            });
          }
        }
      }
    } catch (err) {
      console.warn(`[Parser Warning] Failed to parse message on ${topic}:`, err.message);
    }
  }

  parsePayload(topic, rawString) {
    let json = null;
    try {
      json = JSON.parse(rawString);
    } catch (e) {
      // Plain text or CSV parsing fallback
      json = this.parsePlainPayload(rawString);
    }

    if (!json) return null;

    // 1. Determine Device ID
    // Check JSON payload id first (e.g. "id": "G1" or "id": "G2"), then topic hierarchy
    const parts = topic.split('/').filter(Boolean);
    let deviceId = json.id || json.deviceId || json.device_id || json.station;

    if (!deviceId) {
      if (topic.includes('loragate') || topic.includes('2N5V0UADWG')) {
        const idx = parts.indexOf('loragate');
        if (idx !== -1 && parts[idx + 1]) {
          deviceId = parts[idx + 1];
        } else {
          deviceId = '2N5V0UADWG';
        }
      } else if (parts.includes('G1') || topic.toLowerCase().includes('g1')) {
        deviceId = 'G1';
      } else if (parts.includes('G2') || topic.toLowerCase().includes('g2')) {
        deviceId = 'G2';
      } else if (parts.length >= 2) {
        deviceId = parts[parts.length - 2] || parts[0];
      } else {
        deviceId = parts[0] || 'device-main';
      }
    }

    const timestamp = json.timestart || json.timestamp || new Date().toISOString();
    const code = json.code || (json.spectrum ? '01-streaming' : 'standby');
    const version = json.version || 'V2.5-brilian';
    const error = json.error || '00000';
    const type = deviceId === 'G1' || deviceId === 'G2' ? 'seismic-station' : (json.type || 'loragate');

    // 2. Parse Spectrum (Seismic Waveform Samples)
    let spectrumArray = [];
    let pgaValue = 0;
    let rmsValue = 0;
    let baselineValue = 512;

    if (json.spectrum) {
      if (typeof json.spectrum === 'string') {
        spectrumArray = json.spectrum
          .split(',')
          .map((s) => parseFloat(s.trim()))
          .filter((n) => !isNaN(n));
      } else if (Array.isArray(json.spectrum)) {
        spectrumArray = json.spectrum.map((n) => parseFloat(n)).filter((n) => !isNaN(n));
      }

      if (spectrumArray.length > 0) {
        // Calculate baseline mean
        const sum = spectrumArray.reduce((a, b) => a + b, 0);
        baselineValue = Number((sum / spectrumArray.length).toFixed(2));

        // Calculate peak ground deviation from baseline (PGA proxy in gal)
        let maxDev = 0;
        let sumSq = 0;
        for (const val of spectrumArray) {
          const dev = Math.abs(val - baselineValue);
          if (dev > maxDev) maxDev = dev;
          sumSq += dev * dev;
        }
        // Conversion factor from 10-bit ADC deviation (0-1024, 3.3V/5V) to gal (cm/s^2)
        pgaValue = Number((maxDev * 0.45).toFixed(3));
        rmsValue = Number(Math.sqrt(sumSq / spectrumArray.length).toFixed(3));
      }
    }

    // 3. Extract metrics
    const dataObj = json.data || json;
    const vin = this.toNumber(dataObj.vin, dataObj.v_in, dataObj.vsys, dataObj.vbat);

    const metrics = {
      vin: vin,
      vbat: this.toNumber(dataObj.vbat, dataObj.battery_voltage, vin < 4.0 ? vin : undefined),
      vsys: this.toNumber(dataObj.vsys, dataObj.system_voltage, vin >= 4.0 ? vin : undefined),
      tsys: this.toNumber(dataObj.tsys, dataObj.system_temp, dataObj.t_sys, dataObj.temperature),
      tbat: this.toNumber(dataObj.tbat, dataObj.battery_temp, dataObj.t_bat),
      hsys: this.toNumber(dataObj.hsys, dataObj.system_humidity, dataObj.humidity),
      wl: this.toNumber(dataObj.wl, dataObj.water_level, dataObj.level),
      pga: pgaValue || this.toNumber(dataObj.pga, dataObj.peak_accel),
      rms: rmsValue,
      baseline: baselineValue,
      samples: spectrumArray.length
    };

    // Filter out undefined keys
    const cleanMetrics = {};
    for (const [k, v] of Object.entries(metrics)) {
      if (v !== undefined && v !== null && !isNaN(v)) {
        cleanMetrics[k] = typeof v === 'number' ? Number(v.toFixed ? v.toFixed(4) : v) : v;
      }
    }

    return {
      deviceId,
      deviceType: type,
      timestamp,
      code,
      version,
      error,
      type,
      metrics: cleanMetrics,
      spectrum: spectrumArray,
      raw: json
    };
  }

  parsePlainPayload(str) {
    if (typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (trimmed.includes(',')) {
      const parts = trimmed.split(',').map((p) => parseFloat(p.trim()));
      if (parts.length >= 3) {
        return {
          spectrum: parts
        };
      }
    }
    const num = parseFloat(trimmed);
    if (!isNaN(num)) {
      return { value: num };
    }
    return { rawText: trimmed };
  }

  toNumber(...args) {
    for (const val of args) {
      if (val !== undefined && val !== null) {
        const num = parseFloat(val);
        if (!isNaN(num)) return num;
      }
    }
    return undefined;
  }

  checkThresholds(deviceId, metrics, errorCode) {
    if (!metrics) return;

    // Voltage alerts
    const volt = metrics.vin || metrics.vbat;
    if (volt !== undefined && volt <= 2.2) {
      const alert = store.addAlert({
        level: 'warning',
        deviceId,
        metric: 'vin',
        value: `${volt.toFixed(2)} V`,
        message: `Low input voltage on ${deviceId} (${volt.toFixed(2)} V)`
      });
      if (this.io) this.io.emit('alert:new', alert);
    }

    // Seismic vibration / PGA alert (> 15 gal)
    if (metrics.pga !== undefined && metrics.pga >= 15.0) {
      const alert = store.addAlert({
        level: 'critical',
        deviceId,
        metric: 'pga',
        value: `${metrics.pga.toFixed(2)} gal`,
        message: `High seismic tremor detected on ${deviceId}: PGA ${metrics.pga.toFixed(2)} gal`
      });
      if (this.io) this.io.emit('alert:new', alert);
    }

    // Error code alert
    if (errorCode && errorCode !== '00000' && errorCode !== '0' && errorCode !== 'ok') {
      const alert = store.addAlert({
        level: 'warning',
        deviceId,
        metric: 'error',
        value: errorCode,
        message: `Device reported error code: ${errorCode}`
      });
      if (this.io) this.io.emit('alert:new', alert);
    }
  }

  broadcastStatus(status, errorMsg = null) {
    if (this.io) {
      this.io.emit('mqtt:status', {
        status,
        host: config.mqtt.host,
        port: config.mqtt.port,
        topic: config.mqtt.topic,
        error: errorMsg,
        timestamp: new Date().toISOString()
      });
    }
  }
}

module.exports = new MqttService();
