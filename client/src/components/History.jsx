import React, { useState, useEffect, useMemo, useRef } from 'react';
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
import { Clock, History as HistoryIcon, Download, Search, Database, HardDrive, RefreshCw, Calendar, Filter, ChevronLeft, ChevronRight, Activity, Waves, Gauge } from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler, zoomPlugin);

export const History = () => {
  const { selectedDeviceId, devices } = useTelemetry();
  const [deviceId, setDeviceId] = useState(selectedDeviceId || 'G1');
  useEffect(() => { if (selectedDeviceId) setDeviceId(selectedDeviceId); }, [selectedDeviceId]);

  const [range, setRange] = useState('1h'); // 5m,15m,1h,6h,24h,7d,30d,custom
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [limit, setLimit] = useState(500);
  const [source, setSource] = useState('auto'); // auto|influx|memory
  const [chartType, setChartType] = useState('voltage');
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState({ source: 'memory', count: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 25;
  const chartRef = useRef(null);

  const buildUrl = () => {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('source', source);
    if (range !== 'custom') {
      if (range !== 'all') params.set('range', range);
    } else {
      if (from) params.set('from', new Date(from).toISOString());
      if (to) params.set('to', new Date(to).toISOString());
    }
    return `/api/history/${encodeURIComponent(deviceId)}?${params.toString()}`;
  };

  const fetchHistory = async () => {
    setLoading(true); setError('');
    try {
      const res = await fetch(buildUrl());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      setData(j.history || []);
      setMeta({ source: j.source || 'unknown', count: j.count || 0, bucket: j.bucket });
      setPage(0);
    } catch (e) {
      setError(e.message);
      setData([]);
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchHistory(); }, [deviceId, range, from, to, limit, source]);
  // refetch when device changes via global selector
  useEffect(() => { fetchHistory(); }, []);

  const WIB_FMT = { timeZone:'Asia/Jakarta', month:'short', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:true };
  const labels = useMemo(() => data.map(p => {
    const ts = p.timestamp_utc || p.timestamp; // prefer UTC, convert to WIB
    const d = new Date(ts);
    return isNaN(d.getTime()) ? String(ts).slice(0,19) : d.toLocaleString('en-GB', WIB_FMT) + ' WIB';
  }), [data]);

  const voltageData = useMemo(() => ({
    labels,
    datasets: [
      { label: 'Vin', data: data.map(d=> d.vin ?? d.vbat ?? null), borderColor:'#00f2fe', backgroundColor:'rgba(0,242,254,0.12)', fill:true, tension:0.2, borderWidth:1.6, pointRadius: data.length>300?0:1.5, spanGaps:false },
      { label: 'Vsys', data: data.map(d=> d.vsys ?? null), borderColor:'#818cf8', backgroundColor:'rgba(129,140,248,0.08)', fill:false, tension:0.2, borderWidth:1.4, pointRadius:0, spanGaps:false },
    ]
  }), [labels, data]);

  const tempData = useMemo(() => ({
    labels,
    datasets: [
      { label: 'Tsys °C', data: data.map(d=> d.tsys ?? null), borderColor:'#10b981', backgroundColor:'rgba(16,185,129,0.12)', fill:true, tension:0.2, borderWidth:1.6, spanGaps:false },
      { label: 'Tbat °C', data: data.map(d=> d.tbat ?? null), borderColor:'#a855f7', fill:false, tension:0.2, borderWidth:1.4, spanGaps:false },
    ]
  }), [labels, data]);

  const seismicData = useMemo(() => ({
    labels,
    datasets: [
      { label: 'PGA (gal)', data: data.map(d=> d.pga ?? null), borderColor:'#f59e0b', backgroundColor:'rgba(245,158,11,0.18)', fill:true, tension:0.2, borderWidth:1.8, pointRadius: data.length>400?0:1.2, spanGaps:false, yAxisID:'y' },
      { label: 'RMS', data: data.map(d=> d.rms ?? null), borderColor:'#10b981', backgroundColor:'rgba(16,185,129,0.08)', fill:false, tension:0.2, borderWidth:1.5, pointRadius:0, spanGaps:false, yAxisID:'y' },
      { label: 'Baseline ADC', data: data.map(d=> d.baseline ?? null), borderColor:'#818cf8', backgroundColor:'rgba(129,140,248,0.06)', fill:false, tension:0.2, borderWidth:1, pointRadius:0, spanGaps:false, yAxisID:'y1', borderDash:[4,4] },
    ]
  }), [labels, data]);

  const chartData = chartType==='voltage' ? voltageData : chartType==='seismic' ? seismicData : tempData;

  const seismicStats = useMemo(() => {
    if (data.length===0) return null;
    const pgas = data.map(d=> d.pga).filter(v=> v!=null);
    const rmss = data.map(d=> d.rms).filter(v=> v!=null);
    const maxPga = pgas.length? Math.max(...pgas): null;
    const avgRms = rmss.length? rmss.reduce((a,b)=>a+b,0)/rmss.length : null;
    const lastBaseline = data[data.length-1]?.baseline ?? null;
    // simple MMI from max PGA
    let mmi='—';
    if (maxPga!=null) {
      if (maxPga<1) mmi='I Not Felt';
      else if (maxPga<2.5) mmi='II-III Weak';
      else if (maxPga<10) mmi='IV Light';
      else if (maxPga<25) mmi='V Moderate';
      else if (maxPga<50) mmi='VI Strong';
      else mmi='VII+ Severe';
    }
    return { maxPga, avgRms, lastBaseline, mmi, count: data.length };
  }, [data]);

  const expectedPts = range==='5m'?300 : range==='15m'?900 : range==='1h'?3600 : range==='6h'?21600 : range==='24h'?86400 : range==='7d'?604800 : range==='30d'?2592000 : data.length;
  const options = useMemo(() => ({
    responsive:true, maintainAspectRatio:false,
    interaction:{ mode:'index', intersect:false },
    animation:{ duration: data.length>500?0:200 },
    scales:{
      x:{ title:{ display:true, text:'Time (WIB UTC+7) • ' + range + (range==='custom' ? ' ' + (from||'') + ' → ' + (to||'') : '') + ' • ' + data.length + '/' + expectedPts + ' pts' + (data.length < expectedPts*0.8 ? ' ⚠ gaps' : ''), color:'#94a3b8', font:{ size:11, weight:'600'} }, grid:{ color:'rgba(255,255,255,0.05)' }, ticks:{ color:'#94a3b8', font:{ size:10, family:'monospace' }, maxTicksLimit:12, maxRotation:30 } },
      y:{ type:'linear', position:'left', title:{ display:true, text: chartType==='voltage' ? 'Operating Voltage (V - 3 decimals)' : chartType==='seismic' ? 'PGA (gal) / RMS' : 'Temperature (°C)', color: chartType==='seismic' ? '#f59e0b' : '#00f2fe', font:{ size:11, weight:'600'} }, grid:{ color:'rgba(255,255,255,0.08)' }, ticks:{ color:'#cbd5e1', font:{ size:10, family:'monospace' }, callback: v=> chartType==='voltage'? Number(v).toFixed(3) + ' V' : chartType==='seismic' ? Number(v).toFixed(2) : Number(v).toFixed(1) + '°C' } },
      ...(chartType==='seismic' ? { y1:{ type:'linear', position:'right', title:{ display:true, text:'Baseline ADC (counts)', color:'#818cf8', font:{ size:10, weight:'600'} }, grid:{ drawOnChartArea:false }, ticks:{ color:'#a5b4fc', font:{ size:9, family:'monospace' } }, min: 480, max: 550 } } : {})
    },
    plugins:{
      legend:{ position:'top', labels:{ color:'#f1f5f9', usePointStyle:true, boxWidth:8, font:{ size:11, weight:'600'} } },
      tooltip:{ backgroundColor:'#0f172a', titleColor:'#00f2fe', bodyColor:'#f1f5f9', borderColor:'#334155', borderWidth:1, callbacks:{ title: items=> { const idx=items[0]?.dataIndex; const ts=data[idx]?.timestamp_utc || data[idx]?.timestamp; if(!ts) return items[0]?.label; const d=new Date(ts); return isNaN(d)? String(ts) : d.toLocaleString('en-GB', { timeZone:'Asia/Jakarta', weekday:'short', month:'short', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' }) + ' WIB'; }, label: ctx=> ' ' + ctx.dataset.label + ': ' + (ctx.parsed.y==null?'—': chartType==='voltage'? Number(ctx.parsed.y).toFixed(3) + ' V (' + Math.round(ctx.parsed.y*1000) + ' mV)' : chartType==='seismic' ? (ctx.dataset.label.includes('Baseline') ? Number(ctx.parsed.y).toFixed(1) + ' ADC' : Number(ctx.parsed.y).toFixed(3) + (ctx.dataset.label.includes('PGA')?' gal':'')) : Number(ctx.parsed.y).toFixed(1) + '°C') } },
      zoom:{ pan:{ enabled:true, mode:'x' }, zoom:{ wheel:{enabled:true}, pinch:{enabled:true}, mode:'x' } }
    }
  }), [data.length, range, from, to, chartType]);

  const handleResetZoom = () => { try{ chartRef.current?.resetZoom(); }catch{} };

  const paged = useMemo(() => {
    const start = page*PAGE_SIZE;
    return data.slice(start, start+PAGE_SIZE);
  }, [data, page]);
  const totalPages = Math.max(1, Math.ceil(data.length / PAGE_SIZE));

  const exportFiltered = (fmt) => {
    const rows = data;
    if (rows.length===0) return;
    if (fmt==='csv') {
      const headers=['timestamp','vin','vbat','vsys','tsys','tbat','hsys','wl','pga','rms','baseline','code','error'];
      const csv=[headers.join(','), ...rows.map(r=> headers.map(h=> JSON.stringify(r[h]??'')).join(','))].join('\n');
      const blob=new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='history_' + deviceId + '_' + range + '_' + Date.now() + '.csv'; a.click(); URL.revokeObjectURL(url);
    } else {
      const blob=new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='history_' + deviceId + '_' + range + '_' + Date.now() + '.json'; a.click(); URL.revokeObjectURL(url);
    }
  };

  const deviceOptions = devices.length ? devices.map(d=>d.id) : ['G1','G2','2N5V0UADWG'];

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="glass-panel rounded-2xl p-4 border border-slate-800 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <HistoryIcon className="w-3.5 h-3.5 text-cyan-400 ml-1" />
            <span className="text-xs font-mono text-slate-400 px-1">History</span>
            <select value={deviceId} onChange={e=>setDeviceId(e.target.value)} aria-label="Select device for history" className="bg-slate-800 text-cyan-300 text-xs font-mono px-2 py-1 rounded-lg border border-slate-700">
              {deviceOptions.map(id=> <option key={id} value={id}>{id}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <Clock className="w-3.5 h-3.5 text-cyan-400 ml-1" />
            {['5m','15m','1h','6h','24h','7d','30d','all','custom'].map(r=>(
              <button key={r} onClick={()=>setRange(r)} aria-pressed={range===r} className={`px-2 py-0.5 rounded text-xs font-mono ${range===r?'bg-cyan-500 text-slate-900':'text-slate-400 hover:text-slate-200'}`}>{r}</button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <Database className="w-3.5 h-3.5 text-cyan-400 ml-1" />
            <select value={source} onChange={e=>setSource(e.target.value)} aria-label="History source" className="bg-slate-800 text-xs font-mono px-2 py-1 rounded-lg border border-slate-700 text-slate-300">
              <option value="auto">auto (influx→mem)</option>
              <option value="influx">influx only</option>
              <option value="memory">memory only</option>
            </select>
            <select value={limit} onChange={e=>setLimit(parseInt(e.target.value,10))} aria-label="Limit" className="bg-slate-800 text-xs font-mono px-2 py-1 rounded-lg border border-slate-700 text-slate-300">
              {[100,250,500,1000,2000].map(n=> <option key={n} value={n}>{n}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button onClick={()=>setChartType('voltage')} aria-pressed={chartType==='voltage'} className={`px-2 py-1 rounded-lg text-xs font-semibold ${chartType==='voltage'?'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30':'text-slate-400'}`}>Voltage</button>
            <button onClick={()=>setChartType('temperature')} aria-pressed={chartType==='temperature'} className={`px-2 py-1 rounded-lg text-xs font-semibold ${chartType==='temperature'?'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30':'text-slate-400'}`}>Temp</button>
            <button onClick={()=>setChartType('seismic')} aria-pressed={chartType==='seismic'} className={`px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${chartType==='seismic'?'bg-amber-500/20 text-amber-300 border border-amber-500/30':'text-slate-400'}`}><Waves className="w-3 h-3"/>Seismic</button>
          </div>

          <button onClick={fetchHistory} aria-label="Refresh history" className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-300">
            <RefreshCw className={`w-3.5 h-3.5 ${loading?'animate-spin':''}`} /> Refresh
          </button>
          <button onClick={handleResetZoom} aria-label="Reset zoom" className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-800 border border-slate-700 text-xs font-mono text-slate-400 hover:text-cyan-300">
            Reset Zoom
          </button>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={()=>exportFiltered('csv')} disabled={data.length===0} className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 disabled:opacity-40"><Download className="w-3 h-3"/>CSV</button>
            <button onClick={()=>exportFiltered('json')} disabled={data.length===0} className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300 disabled:opacity-40"><Download className="w-3 h-3"/>JSON</button>
          </div>
        </div>

        {range==='custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-mono text-slate-400 flex items-center gap-1">From <input type="datetime-local" value={from} onChange={e=>setFrom(e.target.value)} aria-label="History from" className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200" /></label>
            <label className="text-xs font-mono text-slate-400 flex items-center gap-1">To <input type="datetime-local" value={to} onChange={e=>setTo(e.target.value)} aria-label="History to" className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200" /></label>
            <span className="text-[11px] font-mono text-slate-500">SQL: WHERE "deviceId"='{deviceId}' AND time {from? `>= ${from}`:''} {to? `<= ${to}`:''}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-slate-500">Source:</span>
          <span className={`px-1.5 py-0.5 rounded border text-[11px] ${meta.source==='influxdb'?'bg-emerald-500/10 text-emerald-400 border-emerald-500/30':'bg-slate-800 text-slate-400 border-slate-700'}`}>{meta.source}</span>
          {meta.bucket && <span className="text-slate-500">bucket {meta.bucket}</span>}
          <span className="text-slate-400">• {data.length} records</span>
          {error && <span className="text-rose-400">• {error}</span>}
          {loading && <span className="text-cyan-400">loading…</span>}
        </div>
      </div>

      {/* Seismic summary bar – only for seismic chart */}
      {chartType==='seismic' && seismicStats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800 flex items-center justify-between">
            <div><span className="text-[10px] font-mono text-slate-500 block">Max PGA</span><span className="text-sm font-bold font-mono text-amber-300">{seismicStats.maxPga!=null? seismicStats.maxPga.toFixed(3)+' gal':'—'}</span></div>
            <Waves className="w-4 h-4 text-amber-400/60"/>
          </div>
          <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800">
            <span className="text-[10px] font-mono text-slate-500 block">Avg RMS</span>
            <span className="text-sm font-bold font-mono text-emerald-300">{seismicStats.avgRms!=null? seismicStats.avgRms.toFixed(2):'—'}</span>
          </div>
          <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800">
            <span className="text-[10px] font-mono text-slate-500 block">Last Baseline</span>
            <span className="text-sm font-bold font-mono text-indigo-300">{seismicStats.lastBaseline!=null? seismicStats.lastBaseline.toFixed(1)+' ADC':'—'}</span>
          </div>
          <div className="bg-slate-900/80 rounded-xl p-2.5 border border-slate-800">
            <span className="text-[10px] font-mono text-slate-500 block">MMI (max PGA)</span>
            <span className="text-xs font-bold font-mono text-cyan-300">{seismicStats.mmi}</span>
          </div>
        </div>
      )}

      {/* Chart */}
      <div className="glass-panel rounded-2xl p-4 border border-slate-800">
        <div className="h-72 w-full">
          {data.length===0 && !loading ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-2">
              <Calendar className="w-8 h-8 text-slate-600" />
              <p className="text-xs font-mono">No history for {deviceId} in selected range</p>
              <p className="text-[11px] font-mono text-slate-600">Try all / 30d or check InfluxDB is writing (GET /api/influx/health)</p>
            </div>
          ) : (
            <Line ref={chartRef} options={options} data={chartData} />
          )}
        </div>
        <p className="text-[10px] font-mono text-slate-500 mt-1">Wheel zoom X, drag pan, double-click reset. Data from {meta.source}.</p>
      </div>

      {/* Table */}
      <div className="glass-panel rounded-2xl p-4 border border-slate-800 overflow-x-auto">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold font-mono text-slate-200 flex items-center gap-1"><Filter className="w-3 h-3 text-cyan-400"/> Records ({data.length})</h3>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="text-slate-500">Page {page+1} / {totalPages}</span>
            <button onClick={()=>setPage(p=>Math.max(0,p-1))} disabled={page===0} aria-label="Previous page" className="p-1 rounded bg-slate-800 border border-slate-700 disabled:opacity-30"><ChevronLeft className="w-4 h-4"/></button>
            <button onClick={()=>setPage(p=>Math.min(totalPages-1,p+1))} disabled={page>=totalPages-1} aria-label="Next page" className="p-1 rounded bg-slate-800 border border-slate-700 disabled:opacity-30"><ChevronRight className="w-4 h-4"/></button>
          </div>
        </div>
        <table className="w-full text-xs font-mono">
          <thead className="text-slate-400 border-b border-slate-800">
            <tr><th className="px-2 py-1 text-left">Time (WIB)</th><th className="px-2 py-1 text-right">Vin/Vbat</th><th className="px-2 py-1 text-right">Vsys</th><th className="px-2 py-1 text-right">Tsys</th><th className="px-2 py-1 text-right">PGA</th><th className="px-2 py-1 text-right">RMS</th><th className="px-2 py-1 text-right">Baseline</th><th className="px-2 py-1 text-right">Hsys</th><th className="px-2 py-1 text-left">Code</th></tr>
          </thead>
          <tbody>
            {paged.map((r,i)=>(
              <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/20">
                <td className="px-2 py-1 whitespace-nowrap text-slate-300">{new Date(r.timestamp_utc || r.timestamp).toLocaleString('en-GB', { timeZone:'Asia/Jakarta', hour12:false }) + ' WIB'}</td>
                <td className="px-2 py-1 text-right text-cyan-300">{r.vin!=null ? Number(r.vin).toFixed(3) : r.vbat!=null? Number(r.vbat).toFixed(3) : '—'}</td>
                <td className="px-2 py-1 text-right">{r.vsys!=null? Number(r.vsys).toFixed(3) : '—'}</td>
                <td className="px-2 py-1 text-right">{r.tsys!=null? Number(r.tsys).toFixed(1)+'°C':'—'}</td>
                <td className="px-2 py-1 text-right text-amber-300">{r.pga!=null? Number(r.pga).toFixed(3):'—'}</td>
                <td className="px-2 py-1 text-right text-emerald-300">{r.rms!=null? Number(r.rms).toFixed(2):'—'}</td>
                <td className="px-2 py-1 text-right text-indigo-300">{r.baseline!=null? Number(r.baseline).toFixed(1):'—'}</td>
                <td className="px-2 py-1 text-right">{r.hsys!=null? Number(r.hsys).toFixed(1):'—'}</td>
                <td className="px-2 py-1">{r.code||'—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {paged.length===0 && <div className="py-8 text-center text-xs font-mono text-slate-500">No rows</div>}
      </div>
    </div>
  );
};
