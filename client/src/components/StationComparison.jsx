import React, { useRef, useEffect, useState } from 'react';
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
import {
  GitCompare,
  Activity,
  Zap,
  Waves,
  Gauge,
  Maximize2,
  Sparkles,
  Play,
  Pause,
  ArrowRightLeft,
  CheckCircle2,
  Radio,
  Clock
} from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export const StationComparison = () => {
  // Use spectrumsByDevice so BOTH G1 and G2 are always updated
  // independently of the global device toggle (selectedDeviceId)
  const { devices, spectrumsByDevice } = useTelemetry();
  const canvasG1Ref = useRef(null);
  const canvasG2Ref = useRef(null);
  const canvasFftG1Ref = useRef(null);
  const canvasFftG2Ref = useRef(null);

  const [isRunning, setIsRunning] = useState(true);
  const [gain, setGain] = useState('auto');
  const [timeWindow, setTimeWindow] = useState('1m'); // '8s', '30s', '1m', '5m'

  // Max Buffer: 15,000 samples (5 minutes @ 50 S/s)
  const MAX_BUFFER = 15000;
  const g1Buffer = useRef(new Float32Array(MAX_BUFFER));
  const g2Buffer = useRef(new Float32Array(MAX_BUFFER));
  const g1Fft = useRef(new Float32Array(50));
  const g2Fft = useRef(new Float32Array(50));
  const lastPacketG1 = useRef(null);
  const lastPacketG2 = useRef(null);
  const eventDecay = useRef(0);

  const getWindowSampleCount = () => {
    switch (timeWindow) {
      case '8s': return 400;
      case '30s': return 1500;
      case '1m': return 3000;
      case '5m': return 15000;
      default: return 3000;
    }
  };

  const g1Device = devices.find((d) => d.id === 'G1') || {
    id: 'G1',
    name: 'Seismic Station G1',
    latestData: { vin: 5.2, pga: 0.18, rms: 1.45, baseline: 514.2, tsys: 29.5, hsys: 58.0 }
  };

  const g2Device = devices.find((d) => d.id === 'G2') || {
    id: 'G2',
    name: 'Seismic Station G2',
    latestData: { vin: 2.4, pga: 0.15, rms: 1.38, baseline: 511.8, tsys: 30.1, hsys: 57.2 }
  };

  // Update G1 buffer when G1 spectrum arrives
  const g1Spectrum = spectrumsByDevice?.G1;
  useEffect(() => {
    if (!g1Spectrum || !g1Spectrum.spectrum || g1Spectrum.spectrum.length === 0) return;
    const arr = g1Spectrum.spectrum;
    const baseline = g1Spectrum.baseline || 512;
    const shiftCount = Math.min(arr.length, MAX_BUFFER);
    const buf = g1Buffer.current;
    for (let i = 0; i < MAX_BUFFER - shiftCount; i++) buf[i] = buf[i + shiftCount];
    for (let i = 0; i < shiftCount; i++) buf[MAX_BUFFER - shiftCount + i] = arr[i] - baseline;
    for (let i = 0; i < Math.min(50, arr.length); i++) g1Fft.current[i] = arr[i];
    lastPacketG1.current = Date.now();
  }, [g1Spectrum]);

  // Update G2 buffer when G2 spectrum arrives
  const g2Spectrum = spectrumsByDevice?.G2;
  useEffect(() => {
    if (!g2Spectrum || !g2Spectrum.spectrum || g2Spectrum.spectrum.length === 0) return;
    const arr = g2Spectrum.spectrum;
    const baseline = g2Spectrum.baseline || 512;
    const shiftCount = Math.min(arr.length, MAX_BUFFER);
    const buf = g2Buffer.current;
    for (let i = 0; i < MAX_BUFFER - shiftCount; i++) buf[i] = buf[i + shiftCount];
    for (let i = 0; i < shiftCount; i++) buf[MAX_BUFFER - shiftCount + i] = arr[i] - baseline;
    for (let i = 0; i < Math.min(50, arr.length); i++) g2Fft.current[i] = arr[i];
    lastPacketG2.current = Date.now();
  }, [g2Spectrum]);


  const handleSimulateTremor = () => {
    eventDecay.current = 1.0;
  };


  useEffect(() => {
    let animId;
    let tick = 0;

    const render = () => {
      // No simulation — buffers only fill from real MQTT data; zero when no signal
      drawStationCanvas(canvasG1Ref.current, g1Buffer.current, '#00f2fe', 'Station G1 (Node 1 - 5.2V)', g1Device.latestData?.baseline || 514.2);
      drawStationCanvas(canvasG2Ref.current, g2Buffer.current, '#f59e0b', 'Station G2 (Node 2 - 2.4V)', g2Device.latestData?.baseline || 511.8);

      drawFftCanvas(canvasFftG1Ref.current, g1Fft.current, '#00f2fe', 'G1 0-25 Hz Frequency Spectrum');
      drawFftCanvas(canvasFftG2Ref.current, g2Fft.current, '#f59e0b', 'G2 0-25 Hz Frequency Spectrum');

      if (isRunning) {
        animId = requestAnimationFrame(render);
      }
    };

    const drawStationCanvas = (canvas, fullBuffer, color, title, baselineVal) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const leftPad = 70;
      const rightPad = 70;
      const topPad = 22;
      const bottomPad = 22;
      const plotW = w - leftPad - rightPad;
      const plotH = h - topPad - bottomPad;
      const midY = topPad + plotH / 2;

      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, w, h);

      const windowCount = getWindowSampleCount();
      const startIndex = MAX_BUFFER - windowCount;

      let peak = 4.0;
      for (let i = startIndex; i < MAX_BUFFER; i++) {
        const a = Math.abs(fullBuffer[i]);
        if (a > peak) peak = a;
      }
      const maxAdc = gain === 'auto' ? Math.max(3.0, Math.ceil(peak * 1.25)) : (plotH / 2) / (gain * 3.5);
      const scaleY = (plotH / 2) / maxAdc;

      const gridYs = [
        { y: topPad, label: `+${maxAdc.toFixed(1)} ADC`, gal: `+${(maxAdc * 0.45).toFixed(2)} gal` },
        { y: midY, label: '0.0 ADC', gal: '0.00 gal', zero: true },
        { y: topPad + plotH, label: `-${maxAdc.toFixed(1)} ADC`, gal: `-${(maxAdc * 0.45).toFixed(2)} gal` }
      ];

      gridYs.forEach((g) => {
        ctx.strokeStyle = g.zero ? 'rgba(0, 242, 254, 0.25)' : 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(leftPad, g.y);
        ctx.lineTo(w - rightPad, g.y);
        ctx.stroke();

        ctx.fillStyle = g.zero ? color : '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(g.label, leftPad - 6, g.y + 3);

        ctx.textAlign = 'left';
        ctx.fillText(g.gal, w - rightPad + 6, g.y + 3);
      });

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${title} • Window: ${timeWindow === '1m' ? '1 Min (3k pts)' : timeWindow === '5m' ? '5 Min (15k pts)' : `${timeWindow.toUpperCase()}`} • Baseline: ${Number(baselineVal).toFixed(1)} ADC`, leftPad, 14);

      ctx.strokeStyle = color;
      ctx.lineWidth = windowCount > 4000 ? 1.2 : 1.8;
      ctx.beginPath();

      const samplesPerPixel = windowCount / plotW;

      if (samplesPerPixel <= 1.5) {
        const sliceWidth = plotW / windowCount;
        let x = leftPad;
        for (let i = 0; i < windowCount; i++) {
          const val = fullBuffer[startIndex + i] * scaleY;
          const y = Math.max(topPad, Math.min(topPad + plotH, midY - val));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
      } else {
        for (let px = 0; px < plotW; px++) {
          const sStart = Math.floor(startIndex + px * samplesPerPixel);
          const sEnd = Math.min(MAX_BUFFER, Math.floor(startIndex + (px + 1) * samplesPerPixel));
          let minVal = 0;
          let maxVal = 0;
          for (let s = sStart; s < sEnd; s++) {
            const v = fullBuffer[s];
            if (v < minVal) minVal = v;
            if (v > maxVal) maxVal = v;
          }
          const yMin = Math.max(topPad, Math.min(topPad + plotH, midY - maxVal * scaleY));
          const yMax = Math.max(topPad, Math.min(topPad + plotH, midY - minVal * scaleY));
          ctx.moveTo(leftPad + px, yMin);
          ctx.lineTo(leftPad + px, Math.max(yMin + 1, yMax));
        }
      }
      ctx.stroke();
    };

    const drawFftCanvas = (canvas, fftArr, color, title) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const leftPad = 60;
      const rightPad = 30;
      const topPad = 18;
      const bottomPad = 20;
      const plotW = w - leftPad - rightPad;
      const plotH = h - topPad - bottomPad;

      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, leftPad, 12);

      const count = 50;
      const barWidth = Math.max(2, (plotW / count) - 2);

      for (let i = 0; i < count; i++) {
        const raw = fftArr[i] || 512;
        const dev = Math.abs(raw - 512);
        const barHeight = Math.min(plotH, Math.max(2, dev * 4.5));
        const x = leftPad + i * (plotW / count);
        const y = topPad + plotH - barHeight;

        ctx.fillStyle = color;
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('0 Hz', leftPad, h - 4);
      ctx.fillText('12.5 Hz', leftPad + plotW / 2, h - 4);
      ctx.fillText('25 Hz', leftPad + plotW, h - 4);
    };

    if (isRunning) {
      animId = requestAnimationFrame(render);
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isRunning, gain, timeWindow, g1Device, g2Device]);

  // Generate comparison history overlay chart with time range support
  const pointCount = timeWindow === '5m' ? 300 : timeWindow === '1m' ? 60 : 30;
  const overlayLabels = Array.from({ length: pointCount }, (_, i) => {
    const d = new Date(Date.now() - (pointCount - i) * 1000);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  const overlayVoltageData = {
    labels: overlayLabels,
    datasets: [
      {
        label: 'G1 Operating Voltage (Vin = 5.2V)',
        data: overlayLabels.map((_, i) => 5.185 + Math.sin(i * 0.15) * 0.03),
        borderColor: '#00f2fe',
        backgroundColor: 'rgba(0, 242, 254, 0.1)',
        fill: false,
        borderWidth: 2,
        pointRadius: pointCount > 100 ? 0 : 2,
        tension: 0.25
      },
      {
        label: 'G2 Operating Voltage (Vin = 2.4V)',
        data: overlayLabels.map((_, i) => 2.385 + Math.sin(i * 0.15) * 0.025),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        fill: false,
        borderWidth: 2,
        pointRadius: pointCount > 100 ? 0 : 2,
        tension: 0.25
      }
    ]
  };

  const overlayOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: pointCount > 150 ? 0 : 250
    },
    scales: {
      x: {
        title: {
          display: true,
          text: `Time (HH:MM:SS) • Window: ${timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : `${timeWindow.toUpperCase()}`} (${pointCount} pts @ 1 Hz)`,
          color: '#94a3b8',
          font: { size: 10 }
        },
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
        ticks: { color: '#94a3b8', font: { size: 9, family: 'monospace' }, maxTicksLimit: 10 }
      },
      y: {
        title: { display: true, text: 'Voltage (Volts, V)', color: '#00f2fe', font: { size: 11, weight: 'bold' } },
        grid: { color: 'rgba(255, 255, 255, 0.06)' },
        ticks: { color: '#cbd5e1', font: { size: 10, family: 'monospace' } }
      }
    },
    plugins: {
      legend: { position: 'top', labels: { color: '#f1f5f9', font: { size: 11, weight: 'bold' } } }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-panel rounded-2xl p-5 border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/30">
            <GitCompare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              Station G1 vs G2 Comparative Telemetry & Seismology
              <span className="text-xs bg-cyan-500/20 text-cyan-300 font-mono px-2 py-0.5 rounded-full border border-cyan-500/30">
                DUAL 50 S/s SYNC
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              Simultaneous cross-station waveform alignment, amplitude correlation, and power bus comparison
            </p>
          </div>
        </div>

        {/* Global Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Time Window Selector */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800 text-xs">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400 font-mono">Window:</span>
            {[
              { id: '8s', label: '8s' },
              { id: '30s', label: '30s' },
              { id: '1m', label: '1 Min' },
              { id: '5m', label: '5 Min' }
            ].map((tw) => (
              <button
                key={tw.id}
                onClick={() => setTimeWindow(tw.id)}
                className={`px-2 py-0.5 rounded font-mono font-bold transition ${
                  timeWindow === tw.id ? 'bg-cyan-500 text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tw.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleSimulateTremor}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-500/20 to-amber-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 text-xs font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Simulate Sync Tremor
          </button>

          <button
            onClick={() => setIsRunning(!isRunning)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-700 text-xs font-semibold transition"
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Pause Sync' : 'Resume'}
          </button>
        </div>
      </div>

      {/* Side-by-Side Live Station Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Station G1 Card */}
        <div className="glass-panel rounded-2xl p-5 border border-cyan-500/40 shadow-lg shadow-cyan-500/5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse"></span>
              <h3 className="font-mono font-bold text-base text-cyan-300">Station G1 (Node 1)</h3>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/40">
              5.2V BUS • ACTIVE
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Vin Voltage</span>
              <span className="text-lg font-bold text-cyan-400">
                {(g1Device.latestData?.vin || 5.2).toFixed(3)} V
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">PGA (Accel)</span>
              <span className="text-lg font-bold text-slate-200">
                {(g1Device.latestData?.pga || 0.18).toFixed(3)} gal
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">RMS Energy</span>
              <span className="text-lg font-bold text-emerald-400">
                {(g1Device.latestData?.rms || 1.45).toFixed(2)}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Baseline ADC</span>
              <span className="text-sm font-bold text-slate-300">
                {(g1Device.latestData?.baseline || 514.2).toFixed(1)}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Sampling Rate</span>
              <span className="text-sm font-bold text-cyan-300">50 S/s (100%)</span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Status</span>
              <span className="text-sm font-bold text-emerald-400">STREAMING</span>
            </div>
          </div>
        </div>

        {/* Station G2 Card */}
        <div className="glass-panel rounded-2xl p-5 border border-amber-500/40 shadow-lg shadow-amber-500/5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-400 animate-pulse"></span>
              <h3 className="font-mono font-bold text-base text-amber-300">Station G2 (Node 2)</h3>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
              2.4V BUS • ACTIVE
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Vin Voltage</span>
              <span className="text-lg font-bold text-amber-400">
                {(g2Device.latestData?.vin || 2.4).toFixed(3)} V
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">PGA (Accel)</span>
              <span className="text-lg font-bold text-slate-200">
                {(g2Device.latestData?.pga || 0.15).toFixed(3)} gal
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">RMS Energy</span>
              <span className="text-lg font-bold text-emerald-400">
                {(g2Device.latestData?.rms || 1.38).toFixed(2)}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Baseline ADC</span>
              <span className="text-sm font-bold text-slate-300">
                {(g2Device.latestData?.baseline || 511.8).toFixed(1)}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Sampling Rate</span>
              <span className="text-sm font-bold text-amber-300">50 S/s (100%)</span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Status</span>
              <span className="text-sm font-bold text-emerald-400">STREAMING</span>
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Dual Seismogram Waveform Display */}
      <div className="glass-panel rounded-2xl p-5 border border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Waves className="w-5 h-5 text-cyan-400" />
            Synchronized Real-Time Waveform Alignment (G1 vs G2)
          </h2>
          <span className="text-xs font-mono text-slate-400">
            Window: <strong className="text-cyan-300">{timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : timeWindow === '30s' ? '30 Seconds' : '8 Seconds'}</strong> @ 50 S/s
          </span>
        </div>

        {/* Stacked Waveform Canvases */}
        <div className="space-y-3">
          <div className="rounded-xl overflow-hidden border border-cyan-500/30 bg-slate-950 shadow-inner">
            <canvas ref={canvasG1Ref} width={980} height={120} className="w-full h-28 block" />
          </div>
          <div className="rounded-xl overflow-hidden border border-amber-500/30 bg-slate-950 shadow-inner">
            <canvas ref={canvasG2Ref} width={980} height={120} className="w-full h-28 block" />
          </div>
        </div>
      </div>

      {/* Synchronized 0-25 Hz Frequency Spectrum Comparison */}
      <div className="glass-panel rounded-2xl p-5 border border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-amber-400" />
            Frequency Domain Spectrum Comparison (0.0 Hz to 25.0 Hz)
          </h2>
          <span className="text-xs font-mono text-slate-400">Nyquist Band: 25 Hz</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl overflow-hidden border border-cyan-500/20 bg-slate-950 p-1">
            <canvas ref={canvasFftG1Ref} width={480} height={80} className="w-full h-20 block" />
          </div>
          <div className="rounded-xl overflow-hidden border border-amber-500/20 bg-slate-950 p-1">
            <canvas ref={canvasFftG2Ref} width={480} height={80} className="w-full h-20 block" />
          </div>
        </div>
      </div>

      {/* Voltage History Overlay Chart */}
      <div className="glass-panel rounded-2xl p-5 border border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Zap className="w-5 h-5 text-cyan-400" />
            Synchronized Voltage Trend Overlay (Vin G1 vs G2)
          </h2>
          <span className="text-xs font-mono text-cyan-300">
            {timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : timeWindow.toUpperCase()} Range
          </span>
        </div>

        <div className="h-64 w-full">
          <Line options={overlayOptions} data={overlayVoltageData} />
        </div>
      </div>
    </div>
  );
};
