const express = require('express');
const router = express.Router();
const store = require('../deviceStore');
const mqttService = require('../mqttService');
const config = require('../config');

// Health and broker status
router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    stats: store.getStats(),
    config: {
      broker: config.mqtt.host,
      port: config.mqtt.port,
      topic: config.mqtt.topic,
      username: config.mqtt.username
    }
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

// Get time-series history for a device
router.get('/history/:id', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 100;
  const history = store.getDeviceHistory(req.params.id, limit);
  res.json({
    deviceId: req.params.id,
    count: history.length,
    history
  });
});

// Get raw MQTT packets log
router.get('/raw', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 100;
  res.json({
    messages: store.getRawMessages(limit)
  });
});

// Get alert log
router.get('/alerts', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;
  res.json({
    alerts: store.getAlerts(limit)
  });
});

// Subscribe to new topic dynamically
router.post('/config/subscribe', (req, res) => {
  const { topic } = req.body;
  if (!topic) {
    return res.status(400).json({ error: 'Topic is required' });
  }
  mqttService.subscribe(topic);
  res.json({ status: 'subscribed', topic });
});

// Reconnect MQTT broker
router.post('/config/reconnect', (req, res) => {
  mqttService.connect();
  res.json({ status: 'reconnecting' });
});

module.exports = router;
