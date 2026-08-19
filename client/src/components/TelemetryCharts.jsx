import React, { useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import zoomPlugin from 'chartjs-plugin-zoom';
import { Activity, Thermometer, Zap, Layers, RefreshCw, Maximize2, Clock, ZoomIn, RotateCcw } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  zoomPlugin
);

export const TelemetryCharts = () => {
  const { deviceHistory, selectedDeviceId, chartWindow: timeWindow, setChartWindow: setTimeWindow } = useTelemetry();
  const [chartType, setChartType] = useState('voltage'); // 'voltage', 'temperature', 'environment'
  const [autoScale, setAutoScale] = useState(() => {
    try { return localStorage.getItem('chartAutoScale') !== 'false'; } catch { return true; }
  });

  // Determine point limit based on time window
  const getPointLimit = () => {
    switch (timeWindow) {
      case '1m': return 60;   // 1 minute @ 1 Hz
      case '5m': return 300;  // 5 minutes @ 1 Hz
      case '10m': return 600; // 10 minutes @ 1 Hz
      case 'all': return 1500;
      default: return 300;
    }
  };

  const limit = getPointLimit();

  const hasData = deviceHistory.length > 0;
  const historyData = hasData ? deviceHistory.slice(-limit) : [];

  const labels = historyData.map((pt) => {
    const date = new Date(pt.timestamp);
    return isNaN(date.getTime())
      ? pt.timestamp
      : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  const getYAxisTitle = () => {
    switch (chartType) {
      case 'voltage':
        return 'Operating Voltage (Volts, V - 3 Decimals)';
      case 'temperature':
        return 'Temperature (Celsius, °C)';
      case 'environment':
        return 'Relative Humidity (% RH)';
      default:
        return 'Value';
    }
  };

  // persist autoScale
  React.useEffect(() => { try { localStorage.setItem('chartAutoScale', String(autoScale)); } catch {} }, [autoScale]);

  const chartRef = React.useRef(null);
  const handleResetZoom = () => { try { chartRef.current?.resetZoom(); } catch {} };

  const getDynamicScaleOptions = () => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: historyData.length > 200 ? 0 : 250 // Disable heavy anims on large datasets
      },
      interaction: {
        mode: 'index',
        intersect: false
      },
      scales: {
        x: {
          title: {
            display: true,
            text: `Time (HH:MM:SS) • Window: ${timeWindow.toUpperCase()} (${historyData.length} records @ 1.0s Interval)`,
            color: '#94a3b8',
            font: { size: 11, weight: '600', family: 'sans-serif' },
            padding: { top: 6 }
          },
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: {
            color: '#94a3b8',
            font: { size: 10, family: 'monospace' },
            maxTicksLimit: timeWindow === '5m' ? 12 : 8
          }
        },
        y: {
          title: {
            display: true,
            text: getYAxisTitle(),
            color: '#00f2fe',
            font: { size: 11, weight: '600', family: 'sans-serif' },
            padding: { bottom: 6 }
          },
          beginAtZero: !autoScale,
          grace: autoScale ? '10%' : undefined,
          grid: {
            color: 'rgba(255, 255, 255, 0.08)'
          },
          ticks: {
            color: '#cbd5e1',
            font: { size: 10, family: 'monospace' },
            callback: (val) => {
              if (chartType === 'voltage') {
                return `${Number(val).toFixed(3)} V`;
              }
              return `${Number(val).toFixed(1)}`;
            }
          }
        }
      },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            color: '#f1f5f9',
            font: { size: 11, weight: '600' },
            usePointStyle: true,
            boxWidth: 8,
            padding: 12
          }
        },
        tooltip: {
          backgroundColor: '#0f172a',
          titleColor: '#00f2fe',
          bodyColor: '#f1f5f9',
          borderColor: '#334155',
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const label = ctx.dataset.label || '';
              const val = ctx.parsed.y;
              if (chartType === 'voltage') {
                return ` ${label}: ${Number(val).toFixed(3)} V (${Math.round(val * 1000)} mV)`;
              }
              if (chartType === 'temperature') {
                return ` ${label}: ${Number(val).toFixed(2)} °C`;
              }
              return ` ${label}: ${Number(val).toFixed(1)} %RH`;
            }
          }
        },
        zoom: {
          pan: { enabled: true, mode: 'x', modifierKey: null },
          zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x', scaleMode: 'x' }
        }
      }
    };
  };

  const voltageChartData = {
    labels,
    datasets: [
      {
        label: 'Vin / Operating Voltage (V)',
        data: historyData.map((d) => d.vin ?? d.vbat ?? null),
        borderColor: '#00f2fe',
        backgroundColor: 'rgba(0, 242, 254, 0.12)',
        fill: true,
        tension: 0.2,
        borderWidth: 1.8,
        pointRadius: historyData.length > 150 ? 0 : 2,
        pointHoverRadius: 5,
        spanGaps: false
      },
      {
        label: 'Vsys / Bus Voltage (V)',
        data: historyData.map((d) => d.vsys ?? null),
        borderColor: '#818cf8',
        backgroundColor: 'rgba(129, 140, 248, 0.05)',
        fill: false,
        tension: 0.2,
        borderWidth: 1.5,
        pointRadius: historyData.length > 150 ? 0 : 1.5,
        pointHoverRadius: 4,
        spanGaps: false
      }
    ]
  };

  const tempChartData = {
    labels,
    datasets: [
      {
        label: 'Tsys (System Core Temp, °C)',
        data: historyData.map((d) => d.tsys ?? null),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        fill: true,
        tension: 0.2,
        borderWidth: 1.8,
        pointRadius: historyData.length > 150 ? 0 : 2,
        spanGaps: false
      },
      {
        label: 'Tbat (Battery Probe Temp, °C)',
        data: historyData.map((d) => d.tbat ?? null),
        borderColor: '#a855f7',
        backgroundColor: 'rgba(168, 85, 247, 0.05)',
        fill: false,
        tension: 0.2,
        borderWidth: 1.5,
        pointRadius: historyData.length > 150 ? 0 : 1.5,
        spanGaps: false
      }
    ]
  };

  const envChartData = {
    labels,
    datasets: [
      {
        label: 'Hsys (Relative Humidity, %RH)',
        data: historyData.map((d) => d.hsys ?? null),
        borderColor: '#38bdf8',
        backgroundColor: 'rgba(56, 189, 248, 0.12)',
        fill: true,
        tension: 0.2,
        borderWidth: 1.8,
        pointRadius: historyData.length > 150 ? 0 : 2,
        spanGaps: false
      }
    ]
  };

  return (
    <div className="glass-panel rounded-2xl p-4 sm:p-6 mb-6 shadow-xl border border-slate-800">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-cyan-400" />
            Telemetry Trends & Multi-Minute History
          </h2>
          <p className="text-xs text-slate-400">
            Station: <strong className="text-cyan-300 font-mono">{selectedDeviceId || 'G1'}</strong> • Showing <strong className="text-slate-200 font-mono">{historyData.length} records</strong> (Window: {timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : '10 Minutes'})
          </p>
        </div>

        {/* Time Window & Auto-Scale controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Time Window Selector (1m, 5m, 10m, All) */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800 text-xs">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400 font-mono">Range:</span>
            {[
              { id: '1m', label: '1 Min' },
              { id: '5m', label: '5 Min' },
              { id: '10m', label: '10 Min' },
              { id: 'all', label: 'All' }
            ].map((tw) => (
              <button
                key={tw.id}
                onClick={() => setTimeWindow(tw.id)}
                className={`px-2.5 py-0.5 rounded font-mono font-bold transition ${
                  timeWindow === tw.id
                    ? 'bg-cyan-500 text-slate-900 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tw.label}
              </button>
            ))}
          </div>

          {/* Auto Scale Toggle */}
          <button
            onClick={() => setAutoScale(!autoScale)}
            title={autoScale ? 'Auto Scale Enabled (Fit Min/Max)' : 'Fixed Zero Baseline'}
            aria-pressed={autoScale}
            aria-label="Toggle auto scale"
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-mono font-bold border transition ${
              autoScale
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Auto-Scale: {autoScale ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={handleResetZoom}
            title="Reset zoom (wheel to zoom, drag to pan)"
            aria-label="Reset chart zoom"
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-mono font-bold border bg-slate-800 text-slate-400 border-slate-700 hover:text-cyan-300 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Zoom
          </button>

          {/* Metric Selector */}
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setChartType('voltage')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                chartType === 'voltage' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Voltage (V/mV)
            </button>
            <button
              onClick={() => setChartType('temperature')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                chartType === 'temperature' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Temperature (°C)
            </button>
            <button
              onClick={() => setChartType('environment')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                chartType === 'environment' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Humidity (%RH)
            </button>
          </div>
        </div>
      </div>

      {/* Chart Canvas Container */}
      <div className="h-72 w-full pt-1 pb-1">
        {!hasData ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-500">
            <Activity className="w-8 h-8 text-slate-600" />
            <p className="text-xs font-mono">No telemetry yet for <span className="text-cyan-300 font-bold">{selectedDeviceId}</span></p>
            <p className="text-[11px] text-slate-600">Waiting for MQTT packets… history will appear here (max {limit} points)</p>
          </div>
        ) : (
          <>
            {chartType === 'voltage' && <Line ref={chartRef} options={getDynamicScaleOptions()} data={voltageChartData} />}
            {chartType === 'temperature' && <Line ref={chartRef} options={getDynamicScaleOptions()} data={tempChartData} />}
            {chartType === 'environment' && <Line ref={chartRef} options={getDynamicScaleOptions()} data={envChartData} />}
          </>
        )}
      </div>
      <p className="text-[10px] font-mono text-slate-500 mt-1 flex items-center gap-1"><ZoomIn className="w-3 h-3" /> Wheel to zoom X, drag to pan, double-click or Reset to restore</p>
    </div>
  );
};
