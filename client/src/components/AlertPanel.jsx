import React, { useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { ShieldAlert, AlertTriangle, Info, CheckCircle2, Bell, Trash2, Sliders, Volume2 } from 'lucide-react';

export const AlertPanel = () => {
  const { alerts, clearAlerts, soundEnabled, setSoundEnabled } = useTelemetry();
  const [vbatThreshold, setVbatThreshold] = useState(3.0);
  const [tempThreshold, setTempThreshold] = useState(45.0);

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

          <button
            onClick={clearAlerts}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Alerts
          </button>
        </div>

        {/* List items */}
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {alerts.length === 0 ? (
            <div className="text-center py-12 text-slate-500 flex flex-col items-center gap-2 text-xs">
              <CheckCircle2 className="w-8 h-8 text-emerald-400/40" />
              <span>All telemetry channels operating within nominal thresholds. No active alarms.</span>
            </div>
          ) : (
            alerts.map((alert) => {
              const isCritical = alert.level === 'critical';
              return (
                <div
                  key={alert.id}
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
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
                      </div>
                      <p className="text-xs mt-1 text-slate-200">{alert.message}</p>
                    </div>
                  </div>

                  <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
                    {new Date(alert.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              );
            })
          )}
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
                <span>Low Battery Warning (Vbat)</span>
                <span className="text-cyan-400 font-bold">{vbatThreshold} V</span>
              </div>
              <input
                type="range"
                min="1.8"
                max="3.7"
                step="0.1"
                value={vbatThreshold}
                onChange={(e) => setVbatThreshold(parseFloat(e.target.value))}
                className="w-full accent-cyan-400 bg-slate-800 rounded-lg"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1 font-mono">
                <span>High Thermal Alarm (Tsys)</span>
                <span className="text-amber-400 font-bold">{tempThreshold} °C</span>
              </div>
              <input
                type="range"
                min="35"
                max="75"
                step="1"
                value={tempThreshold}
                onChange={(e) => setTempThreshold(parseFloat(e.target.value))}
                className="w-full accent-amber-400 bg-slate-800 rounded-lg"
              />
            </div>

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
