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
import zoomPlugin from 'chartjs-plugin-zoom';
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
  Clock,
  RotateCcw
} from 'lucide-react';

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

export const StationComparison = () => {
  // Use spectrumsByDevice so BOTH G1 and G2 are always updated
  // independently of the global device toggle (selectedDeviceId)
  const { devices, spectrumsByDevice, deviceHistories, seismoWindow: timeWindow, setSeismoWindow: setTimeWindow, seismoGain: gain, setSeismoGain: setGain } = useTelemetry();
  const canvasG1Ref = useRef(null);
  const canvasG2Ref = useRef(null);
  const canvasFftG1Ref = useRef(null);
  const canvasFftG2Ref = useRef(null);

  const [isRunning, setIsRunning] = useState(() => { try { return localStorage.getItem('compareRunning') !== 'false'; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem('compareRunning', String(isRunning)); } catch {} }, [isRunning]);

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

  const g1Device = devices.find((d) => d.id === 'G1') || null;
  const g2Device = devices.find((d) => d.id === 'G2') || null;
  const g1Data = g1Device?.latestData || {};
  const g2Data = g2Device?.latestData || {};
  const g1HasData = Boolean(g1Device && Object.keys(g1Data).length > 0);
  const g2HasData = Boolean(g2Device && Object.keys(g2Data).length > 0);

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
    // Inject synthetic burst into buffers for visual calibration only – flagged as simulated
    const inject = (bufRef, amp) => {
      const buf = bufRef.current;
      for (let i = MAX_BUFFER - 50; i < MAX_BUFFER; i++) buf[i] = (Math.random() - 0.5) * amp;
    };
    inject(g1Buffer, 8);
    inject(g2Buffer, 6);
    eventDecay.current = 1.0;
  };


  // Stable refs for baseline to avoid effect recreation on every packet
  const g1BaselineRef = useRef(514.2);
  const g2BaselineRef = useRef(511.8);
  useEffect(() => { if (g1Data.baseline) g1BaselineRef.current = g1Data.baseline; }, [g1Data.baseline]);
  useEffect(() => { if (g2Data.baseline) g2BaselineRef.current = g2Data.baseline; }, [g2Data.baseline]);

  useEffect(() => {
    let animId;

    const render = () => {
      // No simulation — buffers only fill from real MQTT data; zero when no signal
      drawStationCanvas(canvasG1Ref.current, g1Buffer.current, '#00f2fe', 'Station G1 (Node 1)', g1BaselineRef.current);
      drawStationCanvas(canvasG2Ref.current, g2Buffer.current, '#f59e0b', 'Station G2 (Node 2)', g2BaselineRef.current);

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
      const displayHalfAdc = maxAdc / 2;
      const displayHalfGal = displayHalfAdc * 0.45;
      const displayMaxGal = maxAdc * 0.45;

      // 5-level Y grid – detailed like Telemetry Overview (max, half, zero, -half, -max) with 3-decimal gal
      const gridYs = [
        { y: topPad, adc: `+${maxAdc.toFixed(1)} ADC`, gal: `+${displayMaxGal.toFixed(3)} gal`, dashed: false },
        { y: topPad + plotH * 0.25, adc: `+${displayHalfAdc.toFixed(1)} ADC`, gal: `+${displayHalfGal.toFixed(3)} gal`, dashed: true },
        { y: midY, adc: '0.0 ADC', gal: '0.000 gal', zero: true },
        { y: topPad + plotH * 0.75, adc: `-${displayHalfAdc.toFixed(1)} ADC`, gal: `-${displayHalfGal.toFixed(3)} gal`, dashed: true },
        { y: topPad + plotH, adc: `-${maxAdc.toFixed(1)} ADC`, gal: `-${displayMaxGal.toFixed(3)} gal`, dashed: false }
      ];

      gridYs.forEach((g) => {
        ctx.strokeStyle = g.zero ? 'rgba(0, 242, 254, 0.25)' : g.dashed ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = g.zero ? 1.2 : 1;
        ctx.setLineDash(g.dashed ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(leftPad, g.y);
        ctx.lineTo(w - rightPad, g.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = g.zero ? color : '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(g.adc, leftPad - 6, g.y + 3);
        ctx.textAlign = 'left';
        ctx.fillText(g.gal, w - rightPad + 6, g.y + 3);
      });

      // X time ticks – detailed like Telemetry Overview SeismicWaveform (5 ticks, window-relative, 50 S/s)
      const getTimeTicks = () => {
        if (timeWindow === '5m') return [{ label: '-5m (15k pts)', pos: 0 }, { label: '-3.75m', pos: 0.25 }, { label: '-2.5m', pos: 0.5 }, { label: '-1.25m', pos: 0.75 }, { label: '0s (Live)', pos: 1 }];
        if (timeWindow === '1m') return [{ label: '-60s (3k pts)', pos: 0 }, { label: '-45s', pos: 0.25 }, { label: '-30s', pos: 0.5 }, { label: '-15s', pos: 0.75 }, { label: '0s (Live)', pos: 1 }];
        if (timeWindow === '30s') return [{ label: '-30s (1.5k pts)', pos: 0 }, { label: '-22s', pos: 0.25 }, { label: '-15s', pos: 0.5 }, { label: '-7s', pos: 0.75 }, { label: '0s (Live)', pos: 1 }];
        return [{ label: '-8s (400 pts)', pos: 0 }, { label: '-6s', pos: 0.25 }, { label: '-4s', pos: 0.5 }, { label: '-2s', pos: 0.75 }, { label: '0s (Live)', pos: 1 }];
      };
      getTimeTicks().forEach(t => {
        const x = leftPad + t.pos * plotW;
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath(); ctx.moveTo(x, topPad); ctx.lineTo(x, topPad + plotH); ctx.stroke();
        ctx.fillStyle = t.pos === 1 ? color : '#64748b';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(t.label, x, h - 6);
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

      // Determine dynamic Y range from actual spectrum (detailed, like Telemetry Overview)
      let maxDev = 4.0;
      for (let i = 0; i < fftArr.length; i++) {
        const d = Math.abs((fftArr[i] || 512) - 512);
        if (d > maxDev) maxDev = d;
      }
      const displayMax = Math.max(3.0, Math.ceil(maxDev * 1.2));
      const scaleY = plotH / displayMax;
      // 3-level Y grid with detailed ADC + gal (3 decimals)
      [0, 0.5, 1.0].forEach(ratio => {
        const y = topPad + plotH * (1 - ratio);
        ctx.strokeStyle = ratio === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)';
        ctx.beginPath(); ctx.moveTo(leftPad, y); ctx.lineTo(w - rightPad, y); ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '9px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${(displayMax * ratio).toFixed(1)} cnt`, leftPad - 4, y + 3);
        ctx.textAlign = 'left';
        ctx.fillText(`${(displayMax * ratio * 0.45).toFixed(3)} gal`, w - rightPad + 4, y + 3);
      });

      const count = 50;
      const barWidth = Math.max(2, (plotW / count) - 2);

      for (let i = 0; i < count; i++) {
        const raw = fftArr[i] || 512;
        const dev = Math.abs(raw - 512);
        const barHeight = Math.min(plotH, Math.max(2, dev * scaleY));
        const x = leftPad + i * (plotW / count);
        const y = topPad + plotH - barHeight;

        const freq = (i / count) * 25.0;
        let barColor = color;
        if (freq < 5.0) barColor = '#10b981';
        else if (freq < 15.0) barColor = '#f59e0b';
        else barColor = '#818cf8';
        ctx.fillStyle = barColor;
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      // Detailed X ticks like Telemetry Overview (0, 5, 10, 15, 20, 25)
      const freqTicks = [
        { label: '0 Hz', pos: 0 },
        { label: '5 Hz', pos: 0.2 },
        { label: '10 Hz', pos: 0.4 },
        { label: '15 Hz', pos: 0.6 },
        { label: '20 Hz', pos: 0.8 },
        { label: '25 Hz', pos: 1.0 }
      ];
      freqTicks.forEach(f => {
        const x = leftPad + f.pos * plotW;
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath(); ctx.moveTo(x, topPad); ctx.lineTo(x, topPad + plotH); ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(f.label, x, h - 4);
      });
    };

    if (isRunning) {
      animId = requestAnimationFrame(render);
    } else {
      // Draw one final frame when paused
      drawStationCanvas(canvasG1Ref.current, g1Buffer.current, '#00f2fe', 'Station G1 (Node 1)', g1BaselineRef.current);
      drawStationCanvas(canvasG2Ref.current, g2Buffer.current, '#f59e0b', 'Station G2 (Node 2)', g2BaselineRef.current);
      drawFftCanvas(canvasFftG1Ref.current, g1Fft.current, '#00f2fe', 'G1 0-25 Hz Frequency Spectrum');
      drawFftCanvas(canvasFftG2Ref.current, g2Fft.current, '#f59e0b', 'G2 0-25 Hz Frequency Spectrum');
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isRunning, gain, timeWindow]);

  // Use real deviceHistories for overlay – no synthetic data
  const g1Hist = deviceHistories['G1'] || [];
  const g2Hist = deviceHistories['G2'] || [];
  const hasOverlayData = g1Hist.length > 0 || g2Hist.length > 0;
  // Build labels from the longest history (up to window)
  const pointCount = Math.max(
    timeWindow === '5m' ? Math.min(300, Math.max(g1Hist.length, g2Hist.length)) : 0,
    timeWindow === '1m' ? Math.min(60, Math.max(g1Hist.length, g2Hist.length)) : 0,
    hasOverlayData ? Math.max(g1Hist.length, g2Hist.length) : 0
  ) || 0;
  const overlaySource = g1Hist.length >= g2Hist.length ? g1Hist.slice(-pointCount) : g2Hist.slice(-pointCount);
  const overlayLabels = overlaySource.length > 0
    ? overlaySource.map(p => {
        const d = new Date(p.timestamp);
        return isNaN(d.getTime()) ? p.timestamp : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      })
    : Array.from({ length: 10 }, (_, i) => `-${10 - i}s`);

  const overlayVoltageData = {
    labels: overlayLabels,
    datasets: [
      {
        label: 'G1 Operating Voltage (Vin)',
        data: hasOverlayData ? g1Hist.slice(-overlayLabels.length).map(p => p.vin ?? p.vbat ?? null) : Array(overlayLabels.length).fill(null),
        borderColor: '#00f2fe',
        backgroundColor: 'rgba(0, 242, 254, 0.1)',
        fill: false,
        borderWidth: 2,
        pointRadius: pointCount > 100 ? 0 : 2,
        tension: 0.25,
        spanGaps: false
      },
      {
        label: 'G2 Operating Voltage (Vin)',
        data: hasOverlayData ? g2Hist.slice(-overlayLabels.length).map(p => p.vin ?? p.vbat ?? null) : Array(overlayLabels.length).fill(null),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        fill: false,
        borderWidth: 2,
        pointRadius: pointCount > 100 ? 0 : 2,
        tension: 0.25,
        spanGaps: false
      }
    ]
  };

  const overlayChartRef = React.useRef(null);
  const handleOverlayReset = () => { try { overlayChartRef.current?.resetZoom(); } catch {} };

  const overlayOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: pointCount > 150 ? 0 : 250
    },
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: {
        title: {
          display: true,
          text: `Time (HH:MM:SS) • Window: ${timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : timeWindow.toUpperCase()} (${pointCount} pts @ 1.0s Interval)`,
          color: '#94a3b8',
          font: { size: 11, weight: '600', family: 'sans-serif' },
          padding: { top: 6 }
        },
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
        ticks: { color: '#94a3b8', font: { size: 10, family: 'monospace' }, maxTicksLimit: timeWindow === '5m' ? 12 : 10, maxRotation: 0 }
      },
      y: {
        title: { display: true, text: 'Operating Voltage (Volts, V - 3 Decimals)', color: '#00f2fe', font: { size: 11, weight: '600', family: 'sans-serif' }, padding: { bottom: 6 } },
        grid: { color: 'rgba(255, 255, 255, 0.06)' },
        ticks: {
          color: '#cbd5e1',
          font: { size: 10, family: 'monospace' },
          callback: (val) => `${Number(val).toFixed(3)} V`
        }
      }
    },
    plugins: {
      legend: { position: 'top', labels: { color: '#f1f5f9', font: { size: 11, weight: '600' }, usePointStyle: true, boxWidth: 8, padding: 12 } },
      zoom: { pan: { enabled: true, mode: 'x' }, zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' } },
      tooltip: {
        backgroundColor: '#0f172a',
        titleColor: '#00f2fe',
        bodyColor: '#f1f5f9',
        borderColor: '#334155',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => ` ${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(3)} V (${Math.round(Number(ctx.parsed.y)*1000)} mV)`
        }
      }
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
              <span className={`w-3 h-3 rounded-full ${g1HasData ? 'bg-cyan-400 animate-pulse' : 'bg-slate-600'}`}></span>
              <h3 className="font-mono font-bold text-base text-cyan-300">Station G1 (Node 1)</h3>
            </div>
            <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${g1HasData ? 'bg-cyan-950 text-cyan-300 border-cyan-500/40' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
              {g1HasData ? `${(g1Data.vin ?? g1Data.vbat ?? 0).toFixed(1)}V • ${g1Device?.online === false ? 'OFFLINE' : 'LIVE'}` : 'NO DATA'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Vin Voltage</span>
              <span className="text-lg font-bold text-cyan-400">
                {typeof g1Data.vin === 'number' ? `${g1Data.vin.toFixed(3)} V` : (typeof g1Data.vbat === 'number' ? `${g1Data.vbat.toFixed(3)} V` : '—')}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">PGA (Accel)</span>
              <span className="text-lg font-bold text-slate-200">
                {typeof g1Data.pga === 'number' ? `${g1Data.pga.toFixed(3)} gal` : '—'}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">RMS Energy</span>
              <span className="text-lg font-bold text-emerald-400">
                {typeof g1Data.rms === 'number' ? g1Data.rms.toFixed(2) : '—'}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Baseline ADC</span>
              <span className="text-sm font-bold text-slate-300">
                {typeof g1Data.baseline === 'number' ? g1Data.baseline.toFixed(1) : '—'}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Sampling Rate</span>
              <span className="text-sm font-bold text-cyan-300">{g1HasData ? '50 S/s' : '—'}</span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Status</span>
              <span className={`text-sm font-bold ${g1HasData ? (g1Device?.online === false ? 'text-amber-400' : 'text-emerald-400') : 'text-slate-500'}`}>{!g1Device ? 'NO DATA' : g1Device.online === false ? 'OFFLINE' : 'LIVE'}</span>
            </div>
          </div>
        </div>

        {/* Station G2 Card */}
        <div className="glass-panel rounded-2xl p-5 border border-amber-500/40 shadow-lg shadow-amber-500/5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className={`w-3 h-3 rounded-full ${g2HasData ? 'bg-amber-400 animate-pulse' : 'bg-slate-600'}`}></span>
              <h3 className="font-mono font-bold text-base text-amber-300">Station G2 (Node 2)</h3>
            </div>
            <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${g2HasData ? 'bg-amber-950 text-amber-300 border-amber-500/40' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
              {g2HasData ? `${(g2Data.vin ?? g2Data.vbat ?? 0).toFixed(1)}V • ${g2Device?.online === false ? 'OFFLINE' : 'LIVE'}` : 'NO DATA'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Vin Voltage</span>
              <span className="text-lg font-bold text-amber-400">
                {typeof g2Data.vin === 'number' ? `${g2Data.vin.toFixed(3)} V` : (typeof g2Data.vbat === 'number' ? `${g2Data.vbat.toFixed(3)} V` : '—')}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">PGA (Accel)</span>
              <span className="text-lg font-bold text-slate-200">
                {typeof g2Data.pga === 'number' ? `${g2Data.pga.toFixed(3)} gal` : '—'}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">RMS Energy</span>
              <span className="text-lg font-bold text-emerald-400">
                {typeof g2Data.rms === 'number' ? g2Data.rms.toFixed(2) : '—'}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Baseline ADC</span>
              <span className="text-sm font-bold text-slate-300">
                {typeof g2Data.baseline === 'number' ? g2Data.baseline.toFixed(1) : '—'}
              </span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Sampling Rate</span>
              <span className="text-sm font-bold text-amber-300">{g2HasData ? '50 S/s' : '—'}</span>
            </div>
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
              <span className="text-slate-500 text-[10px] block">Status</span>
              <span className={`text-sm font-bold ${g2HasData ? (g2Device?.online === false ? 'text-amber-400' : 'text-emerald-400') : 'text-slate-500'}`}>{!g2Device ? 'NO DATA' : g2Device.online === false ? 'OFFLINE' : 'LIVE'}</span>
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
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-cyan-300">
              {timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : timeWindow.toUpperCase()} Range
            </span>
            {hasOverlayData && (
              <button onClick={handleOverlayReset} aria-label="Reset overlay zoom" className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono">
                <RotateCcw className="w-3.5 h-3.5" /> Reset Zoom
              </button>
            )}
          </div>
        </div>

        <div className="h-64 w-full">
          {!hasOverlayData ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-500">
              <Activity className="w-8 h-8 text-slate-600" />
              <p className="text-xs font-mono">No voltage history yet – waiting for G1/G2 telemetry</p>
            </div>
          ) : (
            <Line ref={overlayChartRef} options={overlayOptions} data={overlayVoltageData} />
          )}
        </div>
        {hasOverlayData && <p className="text-[10px] font-mono text-slate-500 mt-1">Wheel to zoom X, drag to pan, Reset to restore</p>}
      </div>
    </div>
  );
};
