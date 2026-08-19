import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const TelemetryContext = createContext(null);

export const TelemetryProvider = ({ children }) => {
  const [mqttStatus, setMqttStatus] = useState('connecting');
  const [brokerInfo, setBrokerInfo] = useState({
    host: 'mqtt.loggerindonesia.com',
    port: 1883,
    topic: '#'
  });
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('G1');
  const [rawMessages, setRawMessages] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [stats, setStats] = useState({
    totalMessagesReceived: 0,
    connectedClients: 1,
    uptimeSeconds: 0
  });
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return localStorage.getItem('soundEnabled') === 'true'; } catch { return false; }
  });
  const [isPaused, setIsPaused] = useState(false);

  // Store histories and spectrums per device: { [deviceId]: Array<TelemetryPoint> }
  const [deviceHistories, setDeviceHistories] = useState({});
  const [spectrumsByDevice, setSpectrumsByDevice] = useState({});

  // Unified time windows – persisted + URL-synced (facility: single source)
  const readInitialWindow = (key, def) => {
    try {
      const url = new URL(window.location.href);
      const qp = url.searchParams.get(key);
      if (qp) return qp;
      const ls = localStorage.getItem(key);
      if (ls) return ls;
    } catch {}
    return def;
  };
  const [chartWindow, setChartWindow] = useState(() => readInitialWindow('chartWindow', '5m'));
  const [seismoWindow, setSeismoWindow] = useState(() => readInitialWindow('seismoWindow', '1m'));

  // Persist + URL sync
  useEffect(() => { try { localStorage.setItem('chartWindow', chartWindow); const u=new URL(window.location.href); u.searchParams.set('chartWindow', chartWindow); window.history.replaceState({},'',u); } catch {} }, [chartWindow]);
  useEffect(() => { try { localStorage.setItem('seismoWindow', seismoWindow); const u=new URL(window.location.href); u.searchParams.set('seismoWindow', seismoWindow); window.history.replaceState({},'',u); } catch {} }, [seismoWindow]);
  useEffect(() => { try { localStorage.setItem('soundEnabled', String(soundEnabled)); } catch {} }, [soundEnabled]);

  // Waveform prefs persisted
  const [seismoGain, setSeismoGain] = useState(() => { try { return localStorage.getItem('seismoGain') || 'auto'; } catch { return 'auto'; } });
  const [seismoUnit, setSeismoUnit] = useState(() => { try { return localStorage.getItem('seismoUnit') || 'gal'; } catch { return 'gal'; } });
  useEffect(() => { try { localStorage.setItem('seismoGain', String(seismoGain)); } catch {} }, [seismoGain]);
  useEffect(() => { try { localStorage.setItem('seismoUnit', seismoUnit); } catch {} }, [seismoUnit]);

  // Thresholds mirrored from backend (facility: single source)
  const [thresholds, setThresholds] = useState({ vbatLow: 3.3, vbatCritical: 3.0, tsysHigh: 45, tsysCritical: 60, hsysHigh: 85, pgaCritical: 15 });
  const fetchThresholds = async () => {
    try {
      const r = await fetch('/api/config/thresholds');
      if (r.ok) setThresholds(await r.json());
    } catch {}
  };
  useEffect(() => { fetchThresholds(); }, []);
  const updateThresholds = async (patch) => {
    try {
      const r = await fetch('/api/config/thresholds', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
      if (r.ok) { const j = await r.json(); setThresholds(j.thresholds || j); return j; }
    } catch (e) { console.error(e); }
  };

  // Alerts helpers
  const [alertFilter, setAlertFilter] = useState('all'); // all | critical | warning
  const [ackedIds, setAckedIds] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem('ackedIds')||'[]')); } catch { return new Set(); } });
  const ackAlert = (id) => { setAckedIds(prev => { const n=new Set(prev); n.add(id); try{localStorage.setItem('ackedIds', JSON.stringify([...n]));}catch{} return n; }); };
  const isAcked = (id) => ackedIds.has(id);
  // Browser notification on critical
  useEffect(() => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') { try{ Notification.requestPermission(); } catch{} }
  }, []);
  const notifyCritical = (alert) => {
    try {
      if (alert.level !== 'critical') return;
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (document.visibilityState === 'visible') return;
      new Notification(`Critical: ${alert.deviceId}`, { body: alert.message });
    } catch {}
  };

  const socketRef = useRef(null);
  const audioCtxRef = useRef(null);
  const selectedDeviceIdRef = useRef(selectedDeviceId);
  const soundEnabledRef = useRef(soundEnabled);
  const isPausedRef = useRef(isPaused);

  useEffect(() => {
    selectedDeviceIdRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  const playAlertSound = (type = 'warning') => {
    if (!soundEnabledRef.current) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'critical' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(type === 'critical' ? 880 : 587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      console.warn('Audio playback error:', e);
    }
  };

  // Connect WebSocket ONCE on mount
  useEffect(() => {
    const socket = io({
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[WS] Connected to backend server');
    });

    socket.on('init:state', (data) => {
      if (data.devices && data.devices.length > 0) {
        setDevices(data.devices);
      }
      if (data.stats) {
        setStats(data.stats);
        if (data.stats.mqttStatus) setMqttStatus(data.stats.mqttStatus);
      }
      if (data.alerts) setAlerts(data.alerts);
      if (data.rawMessages) setRawMessages(data.rawMessages);
    });

    socket.on('mqtt:status', (data) => {
      setMqttStatus(data.status);
      if (data.host) {
        setBrokerInfo({
          host: data.host,
          port: data.port,
          topic: data.topic
        });
      }
    });

    // Handle telemetry update for any device
    socket.on('telemetry:update', (data) => {
      const devId = data.deviceId;

      setDevices((prev) => {
        const idx = prev.findIndex((d) => d.id === devId);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = data.device;
          return copy;
        } else {
          return [...prev, data.device];
        }
      });

      // Update per-device history ring buffer
      const point = {
        timestamp: data.timestamp,
        ...data.packet.metrics,
        code: data.packet.code,
        error: data.packet.error
      };

      setDeviceHistories((prev) => {
        const currentHist = prev[devId] || [];
        const next = [...currentHist, point];
        return {
          ...prev,
          [devId]: next.slice(-1000)
        };
      });
    });

    // Handle live seismic spectrum array per device
    socket.on('seismic:spectrum', (data) => {
      const devId = data.deviceId;
      setSpectrumsByDevice((prev) => ({
        ...prev,
        [devId]: data
      }));
    });

    socket.on('mqtt:raw', (item) => {
      if (!isPausedRef.current) {
        setRawMessages((prev) => [item, ...prev.slice(0, 199)]);
      }
      setStats((prev) => ({
        ...prev,
        totalMessagesReceived: prev.totalMessagesReceived + 1
      }));
    });

    socket.on('alert:new', (alert) => {
      setAlerts((prev) => [alert, ...prev.slice(0, 49)]);
      playAlertSound(alert.level);
      notifyCritical(alert);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Fetch initial history from server when selected device changes if not yet populated
  useEffect(() => {
    if (!selectedDeviceId) return;

    fetch(`/api/history/${selectedDeviceId}?limit=600`)
      .then((res) => res.json())
      .then((data) => {
        if (data.history && data.history.length > 0) {
          setDeviceHistories((prev) => ({
            ...prev,
            [selectedDeviceId]: data.history
          }));
        }
      })
      .catch((err) => console.error('Failed to fetch history:', err));
  }, [selectedDeviceId]);

  // Derived state for the currently active device
  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) || null;
  const deviceHistory = deviceHistories[selectedDeviceId] || [];
  const hasLiveSpectrum = Boolean(spectrumsByDevice[selectedDeviceId]);
  const latestSpectrum = spectrumsByDevice[selectedDeviceId] || {
    deviceId: selectedDeviceId,
    spectrum: [],
    pga: null,
    rms: null,
    baseline: null,
    timestamp: null,
    _noData: true
  };

  const subscribeTopic = async (topic) => {
    try {
      const res = await fetch('/api/config/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic })
      });
      return await res.json();
    } catch (e) {
      console.error(e);
    }
  };

  const reconnectMqtt = async () => {
    try {
      await fetch('/api/config/reconnect', { method: 'POST' });
    } catch (e) {
      console.error(e);
    }
  };

  const clearAlerts = () => setAlerts([]);
  const clearRawMessages = () => setRawMessages([]);
  const dismissAlert = (id) => setAlerts(prev => prev.filter(a => a.id !== id));

  return (
    <TelemetryContext.Provider
      value={{
        mqttStatus,
        brokerInfo,
        devices,
        selectedDeviceId,
        setSelectedDeviceId,
        selectedDevice,
        deviceHistory,
        deviceHistories,
        latestSpectrum,
        spectrumsByDevice,
        rawMessages,
        alerts,
        stats,
        soundEnabled,
        setSoundEnabled,
        isPaused,
        setIsPaused,
        chartWindow,
        setChartWindow,
        seismoWindow,
        setSeismoWindow,
        seismoGain,
        setSeismoGain,
        seismoUnit,
        setSeismoUnit,
        thresholds,
        fetchThresholds,
        updateThresholds,
        alertFilter,
        setAlertFilter,
        ackedIds,
        ackAlert,
        isAcked,
        dismissAlert,
        clearAlerts,
        clearRawMessages,
        subscribeTopic,
        reconnectMqtt
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
};

export const useTelemetry = () => useContext(TelemetryContext);
