const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const apiRoutes = require('./routes/api');
const mqttService = require('./mqttService');
const store = require('./deviceStore');

const app = express();
const server = http.createServer(app);

// Enable CORS for development
app.use(cors());
app.use(express.json());

// API Endpoints
app.use('/api', apiRoutes);

// Serve client build if present in production
const clientDist = path.join(__dirname, '../client/dist');
app.use(express.static(clientDist));

// Setup Socket.IO
const io = new Server(server, {
  cors: {
    origin: '*',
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

// Initialize MQTT Service
mqttService.init(io);

// Catch-all for single-page application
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

server.listen(config.port, () => {
  console.log(`====================================================`);
  console.log(`🚀 PCB Express Seismic Dashboard Server Running`);
  console.log(`📡 Port: http://localhost:${config.port}`);
  console.log(`📊 MQTT Host: ${config.mqtt.host}:${config.mqtt.port}`);
  console.log(`🏷️  Subscribed Topic: ${config.mqtt.topic}`);
  console.log(`====================================================`);
});
