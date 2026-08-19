import React, { useState, useMemo } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { Activity, ArrowUpDown, ShieldCheck, AlertTriangle } from 'lucide-react';

export const StationHealthTable = () => {
  const { devices } = useTelemetry();
  const [sortKey, setSortKey] = useState('id');
  const [sortDir, setSortDir] = useState('asc');

  const rows = useMemo(() => {
    const list = devices.map(d => ({
      id: d.id,
      name: d.name,
      online: d.online !== false,
      lastSeen: d.lastSeen,
      vbat: d.latestData?.vbat ?? d.latestData?.vin ?? null,
      vsys: d.latestData?.vsys ?? null,
      tsys: d.latestData?.tsys ?? null,
      pga: d.latestData?.pga ?? null,
      error: d.error || '00000',
    }));
    // include known stations even if no data yet will be handled by devices; but show empty row hint handled elsewhere
    list.sort((a, b) => {
      let av = a[sortKey], bv = b[sortKey];
      if (av == null) av = sortDir === 'asc' ? Infinity : -Infinity;
      if (bv == null) bv = sortDir === 'asc' ? Infinity : -Infinity;
      if (typeof av === 'string') av = av.toLowerCase();
      if (typeof bv === 'string') bv = bv.toLowerCase();
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return list;
  }, [devices, sortKey, sortDir]);

  const toggle = (k) => {
    if (sortKey === k) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setSortDir('asc'); }
  };

  const Th = ({ k, label }) => (
    <th className="px-3 py-2 text-left cursor-pointer select-none hover:text-cyan-300" onClick={() => toggle(k)} aria-sort={sortKey===k ? (sortDir==='asc'?'ascending':'descending') : 'none'}>
      <span className="flex items-center gap-1">{label} <ArrowUpDown className={`w-3 h-3 ${sortKey===k ? 'text-cyan-400' : 'text-slate-600'}`} /></span>
    </th>
  );

  if (rows.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-6 border border-slate-800 text-center text-xs font-mono text-slate-500 mb-6">
        No stations yet – waiting for MQTT packets (G1/G2/2N5V0UADWG will appear here)
      </div>
    );
  }

  return (
    <div className="glass-panel rounded-2xl p-4 border border-slate-800 overflow-x-auto mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Activity className="w-4 h-4 text-cyan-400" />
        <h3 className="text-sm font-bold text-slate-100">Station Health Overview</h3>
        <span className="text-xs font-mono text-slate-500">{rows.length} stations</span>
      </div>
      <table className="w-full text-xs font-mono">
        <thead className="text-slate-400 border-b border-slate-800">
          <tr>
            <Th k="id" label="ID" />
            <Th k="online" label="Status" />
            <Th k="vbat" label="Vbat/Vin (V)" />
            <Th k="pga" label="PGA (gal)" />
            <Th k="tsys" label="Tsys (°C)" />
            <Th k="lastSeen" label="Last Seen" />
            <Th k="error" label="Error" />
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
              <td className="px-3 py-2 font-bold text-slate-200">{r.id}</td>
              <td className="px-3 py-2">
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border ${r.online ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${r.online ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />{r.online ? 'ONLINE' : 'OFFLINE'}
                </span>
              </td>
              <td className="px-3 py-2 text-cyan-300">{r.vbat !== null ? r.vbat.toFixed(3) : '—'}</td>
              <td className="px-3 py-2 text-amber-300">{r.pga !== null ? r.pga.toFixed(3) : '—'}</td>
              <td className="px-3 py-2">{r.tsys !== null ? r.tsys.toFixed(1) : '—'}</td>
              <td className="px-3 py-2 text-slate-400">{r.lastSeen ? new Date(r.lastSeen).toLocaleTimeString() : '—'}</td>
              <td className="px-3 py-2">
                {r.error && r.error !== '00000' ? <span className="inline-flex items-center gap-1 text-rose-400"><AlertTriangle className="w-3 h-3" />{r.error}</span> : <span className="inline-flex items-center gap-1 text-emerald-400"><ShieldCheck className="w-3 h-3" />OK</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
