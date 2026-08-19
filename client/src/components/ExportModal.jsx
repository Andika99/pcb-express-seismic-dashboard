import React from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { Download, X, FileSpreadsheet, FileJson, Check } from 'lucide-react';

export const ExportModal = ({ isOpen, onClose }) => {
  const { deviceHistory, selectedDeviceId } = useTelemetry();
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');

  if (!isOpen) return null;

  const getFiltered = () => {
    if (!from && !to) return deviceHistory;
    return deviceHistory.filter(r => {
      const t = new Date(r.timestamp).getTime();
      if (from && t < new Date(from).getTime()) return false;
      if (to && t > new Date(to).getTime()) return false;
      return true;
    });
  };

  const doDownload = (data, ext, mime) => {
    if (!data || data.length === 0) return;
    const blob = new Blob([ext === 'csv' ? (() => {
      const headers = ['timestamp', 'vbat', 'vsys', 'tsys', 'tbat', 'hsys', 'wl', 'code', 'error'];
      const rows = data.map(row => headers.map(field => JSON.stringify(row[field] ?? '')).join(','));
      return [headers.join(','), ...rows].join('\n');
    })() : JSON.stringify(data, null, 2)], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `seismic_telemetry_${selectedDeviceId || 'device'}_${Date.now()}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onClose();
  };
  const exportCSV = () => doDownload(getFiltered(), 'csv', 'text/csv;charset=utf-8;');
  const exportJSON = () => doDownload(getFiltered(), 'json', 'application/json');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          aria-label="Close export dialog"
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 bg-cyan-500/10 text-cyan-400 rounded-xl border border-cyan-500/30">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100">Export Telemetry Data</h3>
            <p className="text-xs text-slate-400">Target Station: <span className="font-mono text-cyan-300 font-bold">{selectedDeviceId || 'Active Device'}</span></p>
          </div>
        </div>

        <p className="text-xs text-slate-300 mb-3">
          Download captured telemetry history ({deviceHistory.length} records, {getFiltered().length} filtered) for offline analysis.
        </p>
        <div className="grid grid-cols-2 gap-2 mb-4">
          <label className="text-[11px] font-mono text-slate-400">
            From
            <input type="datetime-local" value={from} onChange={e=>setFrom(e.target.value)} aria-label="Export from date" className="mt-1 w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200" />
          </label>
          <label className="text-[11px] font-mono text-slate-400">
            To
            <input type="datetime-local" value={to} onChange={e=>setTo(e.target.value)} aria-label="Export to date" className="mt-1 w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200" />
          </label>
        </div>
        {(from||to) && <button onClick={()=>{setFrom('');setTo('');}} className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 mb-3">Clear date filter</button>}

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={exportCSV}
            className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl bg-slate-800/80 hover:bg-cyan-950/40 border border-slate-700 hover:border-cyan-500/50 text-slate-200 hover:text-cyan-300 transition group"
          >
            <FileSpreadsheet className="w-8 h-8 text-cyan-400 group-hover:scale-110 transition-transform" />
            <span className="text-xs font-bold font-mono">Download CSV</span>
          </button>

          <button
            onClick={exportJSON}
            className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl bg-slate-800/80 hover:bg-blue-950/40 border border-slate-700 hover:border-blue-500/50 text-slate-200 hover:text-blue-300 transition group"
          >
            <FileJson className="w-8 h-8 text-blue-400 group-hover:scale-110 transition-transform" />
            <span className="text-xs font-bold font-mono">Download JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
};
