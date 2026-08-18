import React from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { Radio, Server, CheckCircle2, AlertTriangle, Clock, Battery, Zap } from 'lucide-react';

export const DeviceSelector = ({ onExportClick }) => {
  const { devices, selectedDeviceId, setSelectedDeviceId, selectedDevice } = useTelemetry();

  // Only seismic stations — gateway is shown in the Navbar status badge instead
  const seismicPresets = [
    {
      id: 'G1',
      name: 'Seismic Station G1',
      type: 'seismic-station',
      code: '01-active',
      version: 'V2.5-brilian',
      error: '00000',
      lastSeen: new Date().toISOString(),
      latestData: { vin: 5.2, pga: 0.18, rms: 1.45, baseline: 514.2, tsys: 29.5, hsys: 58.0 }
    },
    {
      id: 'G2',
      name: 'Seismic Station G2',
      type: 'seismic-station',
      code: '01-active',
      version: 'V2.5-brilian',
      error: '00000',
      lastSeen: new Date().toISOString(),
      latestData: { vin: 2.4, pga: 0.15, rms: 1.38, baseline: 511.8, tsys: 30.1, hsys: 57.2 }
    }
  ];

  // Merge live MQTT data into presets; only keep seismic-type devices
  const stationsMap = new Map();
  seismicPresets.forEach(d => stationsMap.set(d.id, d));
  devices
    .filter(d => d.type === 'seismic-station' || d.id === 'G1' || d.id === 'G2')
    .forEach(d => {
      const existing = stationsMap.get(d.id) || {};
      stationsMap.set(d.id, { ...existing, ...d });
    });

  const stations = Array.from(stationsMap.values());
  const current = stations.find(d => d.id === selectedDeviceId) || stations[0];

  // Keep selectedDeviceId valid (in case it was previously set to gateway)
  React.useEffect(() => {
    if (!stations.find(d => d.id === selectedDeviceId)) {
      setSelectedDeviceId(stations[0]?.id || 'G1');
    }
  }, [selectedDeviceId, setSelectedDeviceId]);

  return (
    <div className="glass-panel rounded-2xl p-4 mb-6 shadow-xl border border-slate-800">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        {/* Seismic station selection pills */}
        <div className="flex flex-col gap-2 w-full lg:w-auto">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-cyan-400" />
            Seismic Stations
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {stations.map((dev) => {
              const isSelected = selectedDeviceId === dev.id;
              const isStandby = dev.code?.includes('standby');
              const hasError = dev.error && dev.error !== '00000';

              return (
                <button
                  key={dev.id}
                  onClick={() => setSelectedDeviceId(dev.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                    isSelected
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 shadow-md shadow-cyan-500/10'
                      : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${
                    hasError ? 'bg-rose-500 animate-ping' :
                    isStandby ? 'bg-blue-400' : 'bg-emerald-400 animate-pulse'
                  }`} />
                  <span className="font-mono text-sm">{dev.id}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                    isStandby ? 'bg-slate-800 text-slate-400' : 'bg-emerald-950 text-emerald-300'
                  }`}>
                    {dev.code || 'STANDBY'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected device status strip */}
        {current && (
          <div className="flex flex-wrap items-center gap-3 bg-slate-900/90 px-4 py-2.5 rounded-xl border border-slate-800/80 text-xs w-full lg:w-auto justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              <div>
                <span className="text-slate-400 text-[11px] block">Active Station:</span>
                <span className="font-bold text-slate-100 font-mono">{current.id} — {current.name}</span>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-800 hidden sm:block"></div>

            <div>
              <span className="text-slate-400 text-[11px] block">Firmware Version:</span>
              <span className="font-mono text-cyan-300 font-medium">{current.version || 'V2.5-brilian'}</span>
            </div>

            <div className="h-6 w-px bg-slate-800 hidden sm:block"></div>

            <div>
              <span className="text-slate-400 text-[11px] block">System Error Code:</span>
              <span className={`font-mono font-bold ${
                current.error && current.error !== '00000' ? 'text-rose-400' : 'text-emerald-400'
              }`}>
                {current.error || '00000'}
              </span>
            </div>

            <div className="h-6 w-px bg-slate-800 hidden sm:block"></div>

            <div className="flex items-center gap-1.5 text-slate-400">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-[11px]">
                {current.lastSeen ? new Date(current.lastSeen).toLocaleTimeString() : 'Live'}
              </span>
            </div>

            {onExportClick && (
              <button
                onClick={onExportClick}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 rounded-lg text-xs font-medium transition"
              >
                Export CSV
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
