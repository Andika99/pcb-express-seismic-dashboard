require('dotenv').config();

module.exports = {
  port: process.env.PORT || 5000,
  mqtt: {
    host: process.env.MQTT_HOST || 'mqtt.loggerindonesia.com',
    port: parseInt(process.env.MQTT_PORT, 10) || 1883,
    protocol: process.env.MQTT_PROTOCOL || 'mqtt',
    username: process.env.MQTT_USERNAME || 'seismic',
    password: process.env.MQTT_PASSWORD || 'seislogger',
    topic: process.env.MQTT_TOPIC || '#',
    reconnectPeriod: 3000,
    connectTimeout: 10000,
  },
  thresholds: {
    vbatLow: 3.3,
    vbatCritical: 3.0,
    tsysHigh: 45.0,
    tsysCritical: 60.0,
    hsysHigh: 85.0
  }
};
