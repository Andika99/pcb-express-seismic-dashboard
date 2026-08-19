import React, { useRef, useEffect, useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { Activity, Play, Pause, Zap, ShieldAlert, Sparkles, Radio, BarChart3, Maximize2, Gauge, Info, Clock } from 'lucide-react';

export const SeismicWaveform = () => {
  const { selectedDeviceId, spectrumsByDevice, seismoWindow: timeWindow, setSeismoWindow: setTimeWindow, seismoGain: gain, setSeismoGain: setGain, seismoUnit: unitMode, setSeismoUnit: setUnitMode } = useTelemetry();
  const canvasWaveRef = useRef(null);
  const canvasFftRef = useRef(null);

  const [isRunning, setIsRunning] = useState(() => {
    try { return localStorage.getItem('seismoRunning') !== 'false'; } catch { return true; }
  });
  const [triggerEvent, setTriggerEvent] = useState(false);
  useEffect(() => { try { localStorage.setItem('seismoRunning', String(isRunning)); } catch {} }, [isRunning]);

  // Maximum buffer capacity: 15,000 samples (5 minutes @ 50 S/s)
  const MAX_BUFFER = 15000;

  // Keep one persistent buffer per device ID — toggling never clears anything
  const waveBuffers = useRef({});
  const lastPacketRefs = useRef({});
  const eventDecay = useRef(0);

  const getOrCreateBuffer = (devId) => {
    if (!waveBuffers.current[devId]) {
      waveBuffers.current[devId] = new Float32Array(MAX_BUFFER);
      lastPacketRefs.current[devId] = null;
    }
    return waveBuffers.current[devId];
  };

  // Active buffer for the selected device (never reset on toggle)
  const waveBuffer = { current: getOrCreateBuffer(selectedDeviceId) };
  const lastPacketRef = {
    get current() { return lastPacketRefs.current[selectedDeviceId]; },
    set current(v) { lastPacketRefs.current[selectedDeviceId] = v; }
  };

  const GAL_PER_ADC = 0.45;
  const MG_PER_ADC = 0.4589;

  // Active sample count based on time window
  const getWindowSampleCount = () => {
    switch (timeWindow) {
      case '8s': return 400;     // 8 seconds @ 50 S/s
      case '30s': return 1500;   // 30 seconds @ 50 S/s
      case '1m': return 3000;    // 60 seconds (1 minute) @ 50 S/s
      case '5m': return 15000;   // 300 seconds (5 minutes) @ 50 S/s
      default: return 3000;
    }
  };

  // Always push ALL incoming device spectrums into the correct per-device buffer
  const g1Spectrum = spectrumsByDevice?.G1;
  const g2Spectrum = spectrumsByDevice?.G2;

  const pushSpectrum = (spectrum, devId) => {
    if (!spectrum || !spectrum.spectrum || spectrum.spectrum.length === 0) return;
    const arr = spectrum.spectrum;
    const baseline = spectrum.baseline || 512;
    const buf = getOrCreateBuffer(devId);
    const shiftCount = Math.min(arr.length, MAX_BUFFER);
    for (let i = 0; i < MAX_BUFFER - shiftCount; i++) buf[i] = buf[i + shiftCount];
    for (let i = 0; i < shiftCount; i++) buf[MAX_BUFFER - shiftCount + i] = arr[i] - baseline;
    lastPacketRefs.current[devId] = Date.now();
  };

  useEffect(() => { pushSpectrum(g1Spectrum, 'G1'); }, [g1Spectrum]);
  useEffect(() => { pushSpectrum(g2Spectrum, 'G2'); }, [g2Spectrum]);

  // Derive the active device's latest spectrum for metric display
  const latestSpectrum = spectrumsByDevice?.[selectedDeviceId] || {};

  const handleSimulateQuake = () => {
    // Inject synthetic tremor burst for calibration (clearly flagged, does not mask no-data)
    const buf = waveBuffers.current[selectedDeviceId] || getOrCreateBuffer(selectedDeviceId);
    for (let i = MAX_BUFFER - 200; i < MAX_BUFFER; i++) {
      buf[i] = (Math.random() - 0.5) * 12 + Math.sin((i / 20) * Math.PI) * 6;
    }
    eventDecay.current = 1.0;
    setTriggerEvent(true);
    setTimeout(() => setTriggerEvent(false), 4000);
  };

  const hasPga = typeof latestSpectrum.pga === 'number';
  const hasRms = typeof latestSpectrum.rms === 'number';
  const hasBaseline = typeof latestSpectrum.baseline === 'number';
  const rawPga = hasPga ? latestSpectrum.pga : null;
  const pgaGal = rawPga !== null ? Number(rawPga.toFixed(3)) : null;
  const pgaMg = pgaGal !== null ? Number((pgaGal * 1.0197).toFixed(3)) : null;
  const rms = hasRms ? latestSpectrum.rms : null;
  const baseline = hasBaseline ? latestSpectrum.baseline : null;

  const getMMI = (peakGal) => {
    if (peakGal === null || peakGal === undefined) return { scale: '— (No data)', color: 'text-slate-500', bg: 'bg-slate-800', desc: 'Waiting for packets' };
    if (peakGal < 1.0) return { scale: 'I (Not Felt)', color: 'text-slate-400', bg: 'bg-slate-800', desc: 'Imperceptible' };
    if (peakGal < 2.5) return { scale: 'II - III (Weak / Slight)', color: 'text-cyan-400', bg: 'bg-cyan-950', desc: 'Felt indoors by few' };
    if (peakGal < 10) return { scale: 'IV (Light / Windows Rattle)', color: 'text-emerald-400', bg: 'bg-emerald-950', desc: 'Dishes/windows rattle' };
    if (peakGal < 25) return { scale: 'V (Moderate / Felt by all)', color: 'text-amber-400', bg: 'bg-amber-950', desc: 'Felt outdoors, doors swing' };
    if (peakGal < 50) return { scale: 'VI (Strong / Minor damage)', color: 'text-orange-400', bg: 'bg-orange-950', desc: 'Small plaster cracks' };
    return { scale: 'VII+ (Severe Ground Motion)', color: 'text-rose-500', bg: 'bg-rose-950', desc: 'Structural warning' };
  };

  const mmiObj = getMMI(pgaGal);

  // Stable refs so the animation loop always reads CURRENT state without stale closures
  const selectedDeviceIdRef = useRef(selectedDeviceId);
  const spectrumsByDeviceRef = useRef(spectrumsByDevice);
  const gainRef = useRef(gain);
  const unitModeRef = useRef(unitMode);
  const timeWindowRef = useRef(timeWindow);
  const baselineRef = useRef(baseline);
  useEffect(() => { selectedDeviceIdRef.current = selectedDeviceId; }, [selectedDeviceId]);
  useEffect(() => { spectrumsByDeviceRef.current = spectrumsByDevice; }, [spectrumsByDevice]);
  useEffect(() => { gainRef.current = gain; }, [gain]);
  useEffect(() => { unitModeRef.current = unitMode; }, [unitMode]);
  useEffect(() => { timeWindowRef.current = timeWindow; }, [timeWindow]);
  useEffect(() => { baselineRef.current = baseline; }, [baseline]);

  const getWindowCount = () => {
    const tw = timeWindowRef.current;
    if (tw === '8s') return 400;
    if (tw === '30s') return 1500;
    if (tw === '1m') return 3000;
    if (tw === '5m') return 15000;
    return 3000;
  };

  useEffect(() => {
    let animId;

    const render = () => {
      // Always resolve buffer from the current device at frame time — no stale closure
      const devId = selectedDeviceIdRef.current;
      if (!waveBuffers.current[devId]) {
        waveBuffers.current[devId] = new Float32Array(MAX_BUFFER);
        lastPacketRefs.current[devId] = null;
      }
      const currentWave = waveBuffers.current[devId];

      // No simulation — if no live data, the buffer stays at zero (flat line)
      drawSeismogram(canvasWaveRef.current, currentWave);
      const activeSpectrum = spectrumsByDeviceRef.current?.[devId];
      drawSpectrumBars(canvasFftRef.current, activeSpectrum?.spectrum || []);

      animId = requestAnimationFrame(render);
    };


    const drawSeismogram = (canvas, fullBuffer) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const leftPad = 80;
      const rightPad = 80;
      const topPad = 28;
      const bottomPad = 28;
      const plotW = w - leftPad - rightPad;
      const plotH = h - topPad - bottomPad;
      const midY = topPad + plotH / 2;

      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, w, h);

      // Slice the active window from the end of the full buffer
      const windowCount = getWindowCount();
      const startIndex = MAX_BUFFER - windowCount;

      // Peak amplitude in visible window
      let peakAmp = 4.0;
      for (let i = startIndex; i < MAX_BUFFER; i++) {
        const absVal = Math.abs(fullBuffer[i]);
        if (absVal > peakAmp) peakAmp = absVal;
      }

      let scaleY = 1.0;
      let displayMaxAdc = 6.0;
      const curGain = gainRef.current;

      if (curGain === 'auto') {
        displayMaxAdc = Math.max(3.0, Math.ceil(peakAmp * 1.25));
        scaleY = (plotH / 2) / displayMaxAdc;
      } else {
        const g = typeof curGain === 'number' ? curGain : 2;
        displayMaxAdc = Math.max(2.0, (plotH / 2) / (g * 3.5));
        scaleY = g * 3.5;
      }

      const displayHalfAdc = displayMaxAdc / 2;
      const displayMaxGal = displayMaxAdc * GAL_PER_ADC;
      const displayHalfGal = displayHalfAdc * GAL_PER_ADC;
      const displayMaxMg = displayMaxAdc * MG_PER_ADC;
      const displayHalfMg = displayHalfAdc * MG_PER_ADC;

      // 5-Level Grid Lines
      const gridLevels = [
        { y: topPad, adc: `+${displayMaxAdc.toFixed(1)}`, gal: `+${displayMaxGal.toFixed(2)} gal`, mg: `+${displayMaxMg.toFixed(2)} mg`, dashed: false },
        { y: topPad + plotH * 0.25, adc: `+${displayHalfAdc.toFixed(1)}`, gal: `+${displayHalfGal.toFixed(2)} gal`, mg: `+${displayHalfMg.toFixed(2)} mg`, dashed: true },
        { y: midY, adc: `0.0`, gal: `0.00 gal`, mg: `0.00 mg`, dashed: false, zero: true },
        { y: topPad + plotH * 0.75, adc: `-${displayHalfAdc.toFixed(1)}`, gal: `-${displayHalfGal.toFixed(2)} gal`, mg: `-${displayHalfMg.toFixed(2)} mg`, dashed: true },
        { y: topPad + plotH, adc: `-${displayMaxAdc.toFixed(1)}`, gal: `-${displayMaxGal.toFixed(2)} gal`, mg: `-${displayMaxMg.toFixed(2)} mg`, dashed: false }
      ];

      gridLevels.forEach((lvl) => {
        ctx.strokeStyle = lvl.zero ? 'rgba(0, 242, 254, 0.25)' : lvl.dashed ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = lvl.zero ? 1.2 : 1;
        ctx.setLineDash(lvl.dashed ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(leftPad, lvl.y);
        ctx.lineTo(w - rightPad, lvl.y);
        ctx.stroke();

        ctx.fillStyle = lvl.zero ? '#00f2fe' : '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${lvl.adc} ADC`, leftPad - 8, lvl.y + 3);

        ctx.fillStyle = lvl.zero ? '#f59e0b' : '#cbd5e1';
        ctx.textAlign = 'left';
        const rightText = unitModeRef.current === 'mg' ? lvl.mg : lvl.gal;
        ctx.fillText(rightText, w - rightPad + 8, lvl.y + 3);
      });
      ctx.setLineDash([]);

      // Y Headers
      ctx.save();
      ctx.translate(14, midY);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#00f2fe';
      ctx.font = '10px sans-serif';
      ctx.fillText('RAW ADC (Counts)', 0, 0);
      ctx.restore();

      ctx.save();
      ctx.translate(w - 12, midY);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f59e0b';
      ctx.font = '10px sans-serif';
      ctx.fillText(unitModeRef.current === 'mg' ? 'ACCEL (milli-g)' : 'ACCEL (gal = cm/s²)', 0, 0);
      ctx.restore();

      // Dynamic Time Ticks based on active time window
      const getTimeTicks = () => {
        const tw = timeWindowRef.current;
        if (tw === '5m') {
          return [
            { label: '-5m (15k pts)', pos: 0 },
            { label: '-3.75m', pos: 0.25 },
            { label: '-2.5m', pos: 0.5 },
            { label: '-1.25m', pos: 0.75 },
            { label: '0.0s (Live 50 Hz)', pos: 1.0 }
          ];
        }
        if (tw === '1m') {
          return [
            { label: '-60s (3k pts)', pos: 0 },
            { label: '-45s', pos: 0.25 },
            { label: '-30s', pos: 0.5 },
            { label: '-15s', pos: 0.75 },
            { label: '0.0s (Live 50 Hz)', pos: 1.0 }
          ];
        }
        if (tw === '30s') {
          return [
            { label: '-30s (1.5k pts)', pos: 0 },
            { label: '-22.5s', pos: 0.25 },
            { label: '-15s', pos: 0.5 },
            { label: '-7.5s', pos: 0.75 },
            { label: '0.0s (Live 50 Hz)', pos: 1.0 }
          ];
        }
        return [
          { label: '-8.0s (400 pts)', pos: 0 },
          { label: '-6.0s', pos: 0.25 },
          { label: '-4.0s', pos: 0.5 },
          { label: '-2.0s', pos: 0.75 },
          { label: '0.0s (Live 50 Hz)', pos: 1.0 }
        ];
      };

      getTimeTicks().forEach((t) => {
        const xPos = leftPad + t.pos * plotW;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.beginPath();
        ctx.moveTo(xPos, topPad);
        ctx.lineTo(xPos, topPad + plotH);
        ctx.stroke();

        ctx.fillStyle = t.pos === 1.0 ? '#00f2fe' : '#94a3b8';
        ctx.textAlign = 'center';
        ctx.font = '10px monospace';
        ctx.fillText(t.label, xPos, h - 8);
      });

      // Top title
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      const twLabel = (() => {
        const tw = timeWindowRef.current;
        if (tw === '1m') return '1 Minute (3,000 pts)';
        if (tw === '5m') return '5 Minutes (15,000 pts)';
        return tw.toUpperCase();
      })();
      const baseLabel = baselineRef.current !== null ? `${baselineRef.current.toFixed(1)} ADC` : '— (no data)';
      const devLabel = selectedDeviceIdRef.current || 'G1';
      ctx.fillText(
        `Station: ${devLabel} • Continuous Seismogram • Window: ${twLabel} • Baseline: ${baseLabel}`,
        leftPad,
        16
      );

      // High-performance min/max peak envelope rendering for multi-minute waveforms
      ctx.strokeStyle = '#00f2fe';
      ctx.lineWidth = windowCount > 4000 ? 1.2 : 1.8;
      ctx.shadowColor = '#00f2fe';
      ctx.shadowBlur = windowCount > 4000 ? 0 : 4;
      ctx.beginPath();

      const samplesPerPixel = windowCount / plotW;

      if (samplesPerPixel <= 1.5) {
        // Direct polyline
        const sliceWidth = plotW / windowCount;
        let curX = leftPad;
        for (let i = 0; i < windowCount; i++) {
          const val = fullBuffer[startIndex + i] * scaleY;
          const curY = Math.max(topPad, Math.min(topPad + plotH, midY - val));
          if (i === 0) ctx.moveTo(curX, curY);
          else ctx.lineTo(curX, curY);
          curX += sliceWidth;
        }
      } else {
        // Min-Max Column envelope (60 FPS smooth even with 15,000 points!)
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
      ctx.shadowBlur = 0;
    };

    const drawSpectrumBars = (canvas, spectrumArr) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const leftPad = 80;
      const rightPad = 80;
      const topPad = 24;
      const bottomPad = 26;
      const plotW = w - leftPad - rightPad;
      const plotH = h - topPad - bottomPad;

      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, w, h);

      const count = Math.max(50, spectrumArr.length);
      const barWidth = Math.max(2, (plotW / count) - 2);

      let maxBurstDev = 4.0;
      for (let i = 0; i < spectrumArr.length; i++) {
        const dev = Math.abs((spectrumArr[i] ?? 512) - 512);
        if (dev > maxBurstDev) maxBurstDev = dev;
      }

      const displayMaxDev = Math.max(3.0, Math.ceil(maxBurstDev * 1.2));
      const scaleBar = plotH / displayMaxDev;

      [0, 0.5, 1.0].forEach((ratio) => {
        const y = topPad + plotH * (1 - ratio);
        ctx.strokeStyle = ratio === 0 ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.05)';
        ctx.beginPath();
        ctx.moveTo(leftPad, y);
        ctx.lineTo(w - rightPad, y);
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${(displayMaxDev * ratio).toFixed(1)} ADC`, leftPad - 8, y + 3);

        ctx.textAlign = 'left';
        ctx.fillText(`${(displayMaxDev * ratio * GAL_PER_ADC).toFixed(2)} gal`, w - rightPad + 8, y + 3);
      });

      const freqTicks = [
        { label: '0.0 Hz (DC)', pos: 0 },
        { label: '5.0 Hz', pos: 0.2 },
        { label: '10.0 Hz', pos: 0.4 },
        { label: '15.0 Hz', pos: 0.6 },
        { label: '20.0 Hz', pos: 0.8 },
        { label: '25.0 Hz (Nyquist)', pos: 1.0 }
      ];

      freqTicks.forEach((f) => {
        const xPos = leftPad + f.pos * plotW;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(xPos, topPad);
        ctx.lineTo(xPos, topPad + plotH);
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.font = '10px monospace';
        ctx.fillText(f.label, xPos, h - 8);
      });

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('50-Bin Burst Spectrum (Frequency Domain: 0.0 Hz to 25.0 Hz @ 50 S/s)', leftPad, 15);

      for (let i = 0; i < count; i++) {
        const rawVal = spectrumArr[i] !== undefined ? spectrumArr[i] : 512;
        const dev = Math.abs(rawVal - 512);
        const barHeight = Math.min(plotH, Math.max(2, dev * scaleBar));
        const x = leftPad + i * (plotW / count);
        const y = topPad + plotH - barHeight;

        const freq = (i / count) * 25.0;
        let color = '#00f2fe';
        if (freq < 5.0) color = '#10b981';
        else if (freq < 15.0) color = '#f59e0b';
        else color = '#818cf8';

        ctx.fillStyle = color;
        ctx.fillRect(x, y, barWidth, barHeight);
      }
    };

    // Respect pause: render once then stop; resume continues loop
    if (isRunning) {
      render();
    } else {
      // When paused, draw one final frame
      const devId = selectedDeviceIdRef.current;
      const buf = waveBuffers.current[devId] || new Float32Array(MAX_BUFFER);
      drawSeismogram(canvasWaveRef.current, buf);
      const activeSpectrum = spectrumsByDeviceRef.current?.[devId];
      drawSpectrumBars(canvasFftRef.current, activeSpectrum?.spectrum || []);
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isRunning]);

  return (
    <div className="glass-panel rounded-2xl p-4 sm:p-6 mb-6 shadow-xl border border-slate-800">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
              Seismogram Waveform & 0–25 Hz Frequency Spectrum
              <span className="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                50 S/s STREAMING
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Station <strong className="font-mono text-cyan-300">{selectedDeviceId || 'G1'}</strong> • Active Window: <strong className="text-slate-200">{timeWindow === '1m' ? '1 Minute' : timeWindow === '5m' ? '5 Minutes' : timeWindow === '30s' ? '30 Seconds' : '8 Seconds'}</strong>
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Time Window Duration Selector */}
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

          {/* Unit Mode Selector */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800 text-xs">
            <span className="text-slate-400 font-mono">Unit:</span>
            {[
              { id: 'gal', label: 'gal' },
              { id: 'mg', label: 'mg' }
            ].map((u) => (
              <button
                key={u.id}
                onClick={() => setUnitMode(u.id)}
                className={`px-2 py-0.5 rounded font-mono font-bold transition ${
                  unitMode === u.id ? 'bg-amber-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>

          {/* Scale selector */}
          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800 text-xs">
            <span className="text-slate-400 font-mono flex items-center gap-1">
              <Maximize2 className="w-3 h-3 text-cyan-400" />
              Scale:
            </span>
            {['auto', 1, 2, 5].map((g) => (
              <button
                key={g}
                onClick={() => setGain(g)}
                className={`px-2 py-0.5 rounded font-mono font-bold transition ${
                  gain === g ? 'bg-cyan-500 text-slate-900' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {g === 'auto' ? 'AUTO' : `${g}x`}
              </button>
            ))}
          </div>

          <button
            onClick={handleSimulateQuake}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-500/20 to-amber-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 text-xs font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Simulate Tremor
          </button>

          <button
            onClick={() => setIsRunning(!isRunning)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-700 text-xs font-semibold transition"
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Pause' : 'Resume'}
          </button>
        </div>
      </div>

      {/* Metric summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <div className="bg-slate-900/90 rounded-xl p-3 border border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-mono">Real-Time PGA (Acceleration)</span>
            <span className="text-xl font-extrabold font-mono text-cyan-400">
              {pgaGal !== null ? `${pgaGal}` : '—'} <span className="text-xs text-slate-400 font-normal">gal {pgaMg !== null ? `(${pgaMg} mg)` : ''}</span>
            </span>
          </div>
          <Zap className="w-5 h-5 text-cyan-400/60" />
        </div>

        <div className="bg-slate-900/90 rounded-xl p-3 border border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-mono">Seismic Intensity (BMKG / MMI)</span>
            <span className={`text-sm font-extrabold font-mono ${mmiObj.color}`}>{mmiObj.scale}</span>
          </div>
          <span className={`px-2 py-1 rounded text-xs font-mono font-bold ${mmiObj.bg} ${mmiObj.color}`}>
            {mmiObj.desc}
          </span>
        </div>

        <div className="bg-slate-900/90 rounded-xl p-3 border border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-mono">RMS Vibration & Center Baseline</span>
            <span className="text-sm font-bold text-slate-200 font-mono">
              {rms !== null ? `${rms.toFixed(2)} RMS` : '— RMS'} • {baseline !== null ? `${baseline.toFixed(1)} ADC` : '— ADC'}
            </span>
          </div>
          <span className={`w-2.5 h-2.5 rounded-full ${rms !== null ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`}></span>
        </div>
      </div>

      {/* Main Seismogram with Dual Scale & 5-Level Grid */}
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 mb-3 shadow-inner">
        <canvas ref={canvasWaveRef} width={980} height={160} className="w-full h-40 block" />
      </div>

      {/* 0 to 25 Hz Frequency Spectrum Visualizer */}
      <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 shadow-inner">
        <canvas ref={canvasFftRef} width={980} height={110} className="w-full h-28 block" />
      </div>

      {/* Frequency Band Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 px-2 text-[10px] font-mono text-slate-400">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400"></span>
            0.5 – 5.0 Hz (Seismic P/S Waves)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-400"></span>
            5.0 – 15.0 Hz (Structural Resonance)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400"></span>
            15.0 – 25.0 Hz (HF Noise / Nyquist)
          </span>
        </div>
        <span className="text-slate-500">Sampling Rate: 50.0 Hz • Δt = 20 ms (50 S/s)</span>
      </div>
    </div>
  );
};
