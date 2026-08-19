import React, { useState, useEffect } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import {
  Activity, Radio, Wifi, WifiOff, Volume2, VolumeX,
  RefreshCw, Layers, ShieldAlert, Cpu, GitCompare,
  Router, BatteryMedium, Thermometer, Menu, X, MoreHorizontal, History, Clock
} from 'lucide-react';

export const Navbar = ({ activeTab, setActiveTab }) => {
  const { mqttStatus, brokerInfo, devices, alerts, soundEnabled, setSoundEnabled, reconnectMqtt } = useTelemetry();
  const [time, setTime] = useState(new Date().toLocaleTimeString());
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Gateway device — displayed as a status badge, not a selectable station
  const gateway = devices.find(d => d.id === '2N5V0UADWG') || null;
  const gwData = gateway?.latestData || null;
  const gwOnline = gateway && gateway.lastSeen && (Date.now() - new Date(gateway.lastSeen).getTime() < 30000);

  const getStatusBadge = () => {
    switch (mqttStatus) {
      case 'connected':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            CONNECTED
          </span>
        );
      case 'connecting':
      case 'reconnecting':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-spin"></span>
            {mqttStatus.toUpperCase()}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <span className="w-2 h-2 rounded-full bg-rose-400"></span>
            OFFLINE
          </span>
        );
    }
  };

  const criticalAlertsCount = alerts.filter(a => a.level === 'critical').length;

  return (
    <header className="glass-panel sticky top-0 z-40 border-b border-slate-800/80 backdrop-blur-md px-4 lg:px-8 py-3">
      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Activity className="w-6 h-6 text-slate-900 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-wider text-base lg:text-lg bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-300 bg-clip-text text-transparent">
                  PCB EXPRESS
                </span>
                <span className="text-[10px] font-mono uppercase bg-slate-800 text-cyan-400 px-1.5 py-0.5 rounded border border-cyan-500/30">
                  SEISMIC IoT
                </span>
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-1">
                <Radio className="w-3 h-3 text-cyan-400" />
                <span>Broker: <strong className="text-slate-300">{brokerInfo.host}</strong> (Topic: <code className="text-cyan-300 font-mono">#</code>)</span>
              </p>
            </div>
          </div>

          {/* Mobile status indicator */}
          <div className="md:hidden flex items-center gap-2">
            {getStatusBadge()}
          </div>
        </div>

        {/* Navigation Tabs – desktop */}
        <nav className="hidden md:flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 overflow-x-auto max-w-full" aria-label="Main navigation">
          {[
            { id: 'overview', label: 'Telemetry Overview', icon: Cpu },
            { id: 'compare', label: 'G1 vs G2 Compare', icon: GitCompare },
            { id: 'seismic', label: 'Seismogram Stream', icon: Activity },
            { id: 'charts', label: 'Trends & Charts', icon: Layers },
            { id: 'history', label: 'History', icon: History },
            { id: 'mqtt', label: 'Raw MQTT Feed', icon: Wifi },
            { id: 'alerts', label: `Alerts ${alerts.length > 0 ? `(${alerts.length})` : ''}`, icon: ShieldAlert, badge: criticalAlertsCount },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={tab.label}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap relative ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm shadow-cyan-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping-slow" aria-hidden="true"></span>
                )}
              </button>
            );
          })}
        </nav>
        {/* Mobile – collapsible */}
        <div className="md:hidden relative">
          <button onClick={() => setMoreOpen(v=>!v)} aria-expanded={moreOpen} aria-label="Open navigation menu" className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300">
            <Menu className="w-4 h-4" /> Menu
          </button>
          {moreOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-slate-900 border border-slate-800 rounded-xl shadow-xl p-1 z-50">
              {[
                { id: 'overview', label: 'Telemetry Overview', icon: Cpu },
                { id: 'compare', label: 'G1 vs G2 Compare', icon: GitCompare },
                { id: 'seismic', label: 'Seismogram Stream', icon: Activity },
                { id: 'charts', label: 'Trends & Charts', icon: Layers },
                { id: 'history', label: 'History', icon: History },
                { id: 'mqtt', label: 'Raw MQTT Feed', icon: Wifi },
                { id: 'alerts', label: `Alerts ${alerts.length > 0 ? `(${alerts.length})` : ''}`, icon: ShieldAlert },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button key={tab.id} onClick={() => { setActiveTab(tab.id); setMoreOpen(false); }} aria-current={isActive?'page':undefined} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left ${isActive ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`}>
                    <Icon className="w-4 h-4" /> {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right controls */}
        <div className="hidden lg:flex items-center gap-3">
          {/* LoRa Gateway Status Badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono transition ${
            gwOnline
              ? 'bg-violet-500/10 border-violet-500/30 text-violet-300'
              : 'bg-slate-800/60 border-slate-700 text-slate-500'
          }`} title="LoRa Gateway 2N5V0UADWG">
            <Router className="w-3.5 h-3.5" />
            <span className="font-semibold">GW</span>
            {gwData ? (
              <span className="flex items-center gap-2 text-[10px] text-slate-400">
                <span className="flex items-center gap-0.5">
                  <BatteryMedium className="w-3 h-3 text-emerald-400" />
                  {Number(gwData.vbat || 0).toFixed(2)}V
                </span>
                <span className="flex items-center gap-0.5">
                  <Thermometer className="w-3 h-3 text-amber-400" />
                  {Number(gwData.tsys || 0).toFixed(1)}°C
                </span>
              </span>
            ) : (
              <span className="text-[10px] text-slate-500">no data</span>
            )}
            <span className={`w-2 h-2 rounded-full ${gwOnline ? 'bg-violet-400 animate-pulse' : 'bg-slate-600'}`}></span>
          </div>

          {getStatusBadge()}

          {/* Reconnect button */}
          <button
            onClick={reconnectMqtt}
            title="Reconnect to MQTT Broker"
            aria-label="Reconnect to MQTT Broker"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-cyan-400 border border-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* Sound Alert Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? 'Disable Alarm Audio' : 'Enable Alarm Audio'}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Disable alarm audio' : 'Enable alarm audio'}
            className={`p-1.5 rounded-lg border transition flex items-center gap-1.5 text-xs ${
              soundEnabled
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Clock */}
          <div className="font-mono text-xs text-slate-300 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800">
            {time}
          </div>
        </div>
      </div>
    </header>
  );
};
