import React from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { Zap, Activity, Thermometer, Droplets, Gauge, Cpu, Waves, ShieldCheck } from 'lucide-react';

export const MetricCards = () => {
  const { selectedDevice, selectedDeviceId, latestSpectrum } = useTelemetry();

  const data = selectedDevice?.latestData || {};
  const hasDevice = Boolean(selectedDevice);
  const isNoData = !hasDevice || Object.keys(data).length === 0;

  const vinRaw = typeof data.vin === 'number' ? data.vin : (typeof data.vsys === 'number' ? data.vsys : (typeof data.vbat === 'number' ? data.vbat : null));
  const vin = vinRaw;
  const pga = typeof data.pga === 'number' ? data.pga : (typeof latestSpectrum.pga === 'number' ? latestSpectrum.pga : null);
  const rms = typeof data.rms === 'number' ? data.rms : (typeof latestSpectrum.rms === 'number' ? latestSpectrum.rms : null);
  const baseline = typeof data.baseline === 'number' ? data.baseline : (typeof latestSpectrum.baseline === 'number' ? latestSpectrum.baseline : null);
  const tsys = typeof data.tsys === 'number' ? data.tsys : null;
  const tbat = typeof data.tbat === 'number' ? data.tbat : null;
  const hsys = typeof data.hsys === 'number' ? data.hsys : null;
  const wl = typeof data.wl === 'number' ? data.wl : null;
  const samples = data.samples || null;

  const fmt = (v, digits, suffix) => (v === null || v === undefined || isNaN(v) ? '—' : `${v.toFixed(digits)}${suffix ? ` ${suffix}` : ''}`);
  const isLowVoltage = vin !== null && vin < 2.5;
  const isNoDataBadge = 'NO DATA';

  const cards = [
    {
      title: 'Operating Voltage (Vin)',
      value: vin === null ? '—' : `${vin.toFixed(2)} V`,
      icon: Zap,
      badge: vin === null ? isNoDataBadge : (vin >= 4.5 ? '5V MAIN BUS' : (isLowVoltage ? 'LOW VOLTAGE' : 'NOMINAL 3.3V')),
      detail: `Input Power Source (${selectedDeviceId || 'Device'})`,
      progress: vin === null ? 0 : Math.min(100, Math.round((vin / 5.5) * 100)),
      accent: isLowVoltage ? 'from-rose-500 to-amber-600' : 'from-cyan-500 to-blue-600',
      bgColor: isLowVoltage ? 'bg-rose-500/10' : 'bg-cyan-500/10',
      borderColor: vin === null ? 'border-slate-700' : (isLowVoltage ? 'border-rose-500/40' : 'border-cyan-500/30')
    },
    {
      title: 'Peak Ground Accel (PGA)',
      value: pga === null ? '—' : `${pga.toFixed(3)} gal`,
      icon: Activity,
      badge: pga === null ? isNoDataBadge : (pga > 10 ? 'TREMOR DETECTED' : 'QUIET BASELINE'),
      detail: `Peak Vibration Amplitude (cm/s²)`,
      progress: pga === null ? 0 : Math.min(100, Math.round(pga * 10)),
      accent: 'from-amber-500 to-rose-600',
      bgColor: 'bg-amber-500/10',
      borderColor: pga === null ? 'border-slate-700' : 'border-amber-500/30'
    },
    {
      title: 'Seismic RMS Energy',
      value: rms === null ? '—' : `${rms.toFixed(2)} RMS`,
      icon: Waves,
      badge: rms === null ? isNoDataBadge : '10-BIT ADC BURST',
      detail: samples ? `50 Samples / Packet (${samples} S/s)` : 'No samples yet',
      progress: rms === null ? 0 : Math.min(100, Math.round((rms / 20) * 100)),
      accent: 'from-purple-500 to-indigo-600',
      bgColor: 'bg-purple-500/10',
      borderColor: rms === null ? 'border-slate-700' : 'border-purple-500/30'
    },
    {
      title: 'ADC Baseline Offset',
      value: baseline === null ? '—' : `${baseline.toFixed(1)} ADC`,
      icon: Gauge,
      badge: baseline === null ? isNoDataBadge : (Math.abs(baseline - 512) < 10 ? 'CALIBRATED (512)' : 'OFFSET SHIFT'),
      detail: `10-bit Zero Reference Point`,
      progress: baseline === null ? 0 : Math.min(100, Math.round((baseline / 1024) * 100)),
      accent: 'from-emerald-500 to-teal-600',
      bgColor: 'bg-emerald-500/10',
      borderColor: baseline === null ? 'border-slate-700' : 'border-emerald-500/30'
    },
    {
      title: 'System Temp (Tsys)',
      value: tsys === null ? '—' : `${tsys.toFixed(1)} °C`,
      icon: Thermometer,
      badge: tsys === null ? isNoDataBadge : (tsys > 45 ? 'ELEVATED' : 'OPTIMAL'),
      detail: `Station Sensor Core Temp`,
      progress: tsys === null ? 0 : Math.min(100, Math.round((tsys / 60) * 100)),
      accent: 'from-emerald-500 to-cyan-600',
      bgColor: 'bg-emerald-500/10',
      borderColor: tsys === null ? 'border-slate-700' : 'border-emerald-500/30'
    },
    {
      title: 'Signal / Moisture (WL & RH)',
      value: hsys === null ? '—' : `${hsys.toFixed(1)} %RH`,
      icon: Droplets,
      badge: wl === 4095 ? 'FULL SCALE' : (wl === null ? isNoDataBadge : 'ACTIVE'),
      detail: wl === null ? 'Humidity & WL – no data' : `Humidity & ADC Reference (${wl})`,
      progress: hsys === null ? 0 : Math.min(100, Math.round(hsys)),
      accent: 'from-sky-500 to-indigo-600',
      bgColor: 'bg-sky-500/10',
      borderColor: hsys === null ? 'border-slate-700' : 'border-sky-500/30'
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <div
            key={idx}
            className={`glass-panel glass-panel-hover rounded-2xl p-4 sm:p-5 border transition-all duration-300 relative overflow-hidden ${card.borderColor}`}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className={`p-2.5 rounded-xl ${card.bgColor} border border-slate-800`}>
                  <Icon className="w-5 h-5 text-cyan-300" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-300">{card.title}</h3>
                  <p className="text-[11px] text-slate-500">{card.detail}</p>
                </div>
              </div>

              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border bg-slate-800 text-cyan-300 border-slate-700">
                {card.badge}
              </span>
            </div>

            <div className="my-2">
              <span className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-slate-100">
                {card.value}
              </span>
            </div>

            <div className="w-full bg-slate-900/80 rounded-full h-2 mt-3 overflow-hidden p-0.5 border border-slate-800">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${card.accent} transition-all duration-500`}
                style={{ width: `${Math.min(100, Math.max(5, card.progress))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
