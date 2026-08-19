import React, { useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { ShieldAlert, AlertTriangle, Info, CheckCircle2, Bell, Trash2, Sliders, Volume2 } from 'lucide-react';

export const AlertPanel = () => {
  const { alerts, clearAlerts, dismissAlert, soundEnabled, setSoundEnabled, thresholds, updateThresholds, alertFilter, setAlertFilter, ackAlert, isAcked } = useTelemetry();
  const [updating, setUpdating] = useState(false);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
      {/* Alert List */}
      <div className="lg:col-span-2 glass-panel rounded-2xl p-4 sm:p-6 shadow-xl border border-slate-800">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
              Active System Alarms & Event Log
            </h2>
            <p className="text-xs text-slate-400">
              Triggered thresholds and hardware error notifications
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
              {['all','critical','warning'].map(v => (
                <button key={v} onClick={()=>setAlertFilter(v)} aria-pressed={alertFilter===v} aria-label={`Filter ${v}`} className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${alertFilter===v ? 'bg-cyan-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'}`}>{v}</button>
              ))}
            </div>
            <button
              onClick={clearAlerts}
              aria-label="Clear all alerts"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* List items */}
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="Alert log">
          {(() => {
            const filtered = alerts.filter(a => alertFilter==='all' ? true : a.level===alertFilter);
            if (filtered.length === 0) {
              return (
                <div className="text-center py-12 text-slate-500 flex flex-col items-center gap-2 text-xs">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400/40" />
                  <span>All telemetry channels operating within nominal thresholds. No active alarms.</span>
                </div>
              );
            }
            return filtered.map((alert) => {
              const isCritical = alert.level === 'critical';
              const acked = isAcked(alert.id);
              return (
                <div
                  key={alert.id}
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${acked ? 'opacity-50' : ''} ${
                    isCritical
                      ? 'bg-rose-950/40 border-rose-500/50 text-rose-200'
                      : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {isCritical ? (
                      <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs font-mono">{alert.deviceId}</span>
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-black/40 border border-current">
                          {alert.level}
                        </span>
                        {acked && <span className="text-[10px] font-mono text-slate-400">ACKED</span>}
                      </div>
                      <p className="text-xs mt-1 text-slate-200">{alert.message}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
                      {new Date(alert.timestamp).toLocaleTimeString()}
                    </span>
                    <div className="flex gap-1">
                      {!acked && <button onClick={()=>ackAlert(alert.id)} aria-label="Acknowledge alert" className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 hover:text-white">Ack</button>}
                      <button onClick={()=>dismissAlert(alert.id)} aria-label="Dismiss alert" className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 hover:text-rose-300">Dismiss</button>
                    </div>
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </div>

      {/* Threshold Config */}
      <div className="glass-panel rounded-2xl p-4 sm:p-6 shadow-xl border border-slate-800 flex flex-col justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2 mb-1">
            <Sliders className="w-5 h-5 text-cyan-400" />
            Alarm Thresholds
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Custom trigger points for automated alerts
          </p>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between text-slate-300 mb-1 font-mono">
                <span>Low Battery Warning (VbatLow)</span>
                <span className="text-cyan-400 font-bold">{thresholds.vbatLow?.toFixed(1)} V</span>
              </div>
              <input
                type="range"
                min="1.8"
                max="3.7"
                step="0.1"
                value={thresholds.vbatLow}
                aria-label="Low battery threshold"
                onChange={async (e) => { const v=parseFloat(e.target.value); setUpdating(true); await updateThresholds({ vbatLow: v }); setUpdating(false); }}
                className="w-full accent-cyan-400 bg-slate-800 rounded-lg"
              />
              <div className="flex justify-between text-slate-500 text-[10px] font-mono">
                <span>Critical: {thresholds.vbatCritical?.toFixed(1)} V</span>
                <span>warn ≤ {thresholds.vbatLow?.toFixed(1)} V</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1 font-mono">
                <span>High Thermal Alarm (TsysHigh)</span>
                <span className="text-amber-400 font-bold">{thresholds.tsysHigh?.toFixed(0)} °C</span>
              </div>
              <input
                type="range"
                min="35"
                max="75"
                step="1"
                value={thresholds.tsysHigh}
                aria-label="High thermal threshold"
                onChange={async (e) => { const v=parseFloat(e.target.value); setUpdating(true); await updateThresholds({ tsysHigh: v }); setUpdating(false); }}
                className="w-full accent-amber-400 bg-slate-800 rounded-lg"
              />
              <div className="flex justify-between text-slate-500 text-[10px] font-mono">
                <span>Critical: {thresholds.tsysCritical}°C</span>
                <span>PGA: {thresholds.pgaCritical} gal</span>
              </div>
            </div>
            {updating && <span className="text-[10px] font-mono text-slate-500">Saving…</span>}

            <div className="pt-2 border-t border-slate-800">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-300 font-medium flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-cyan-400" />
                  Audible Alarm Beep
                </span>
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 bg-slate-900/80 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400 font-mono">
          Broker: mqtt.loggerindonesia.com<br />
          Topic Pattern: #<br />
          Telemetry Rate: Real-time event driven
        </div>
      </div>
    </div>
  );
};
