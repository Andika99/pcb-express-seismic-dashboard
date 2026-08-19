import React, { useState } from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { Terminal, Search, Pause, Play, Trash2, Copy, Check, Plus, Radio, ArrowDownCircle } from 'lucide-react';

export const RawMqttFeed = () => {
  const { rawMessages, isPaused, setIsPaused, clearRawMessages, subscribeTopic, stats } = useTelemetry();
  const [filter, setFilter] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [subStatus, setSubStatus] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 30;

  const filteredMessages = rawMessages.filter((msg) => {
    if (!filter) return true;
    const f = filter.toLowerCase();
    return msg.topic.toLowerCase().includes(f) || msg.payload.toLowerCase().includes(f);
  });
  // reset page when filter changes
  React.useEffect(() => { setPage(0); }, [filter]);
  const totalPages = Math.max(1, Math.ceil(filteredMessages.length / PAGE_SIZE));
  const pageMessages = filteredMessages.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleCopy = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    await subscribeTopic(newTopic.trim());
    setSubStatus(`Subscribed to "${newTopic.trim()}"!`);
    setNewTopic('');
    setTimeout(() => setSubStatus(''), 3000);
  };

  return (
    <div className="glass-panel rounded-2xl p-4 sm:p-6 mb-6 shadow-xl border border-slate-800">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Terminal className="w-5 h-5 text-cyan-400" />
            Live MQTT Console & Packet Inspector
          </h2>
          <p className="text-xs text-slate-400">
            Total Ingested: <strong className="text-cyan-300 font-mono">{stats.totalMessagesReceived}</strong> messages • Buffer: {rawMessages.length} items
          </p>
        </div>

        {/* Subscribe form */}
        <form onSubmit={handleSubscribe} className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-64">
            <Radio className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Subscribe topic (e.g. seismic/#, #)"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              aria-label="MQTT topic to subscribe"
              className="w-full bg-slate-900 border border-slate-700 text-xs text-slate-200 pl-8 pr-3 py-1.5 rounded-xl focus:border-cyan-500 focus:outline-none font-mono"
            />
          </div>
          <button
            type="submit"
            className="flex items-center gap-1 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 px-3 py-1.5 rounded-xl text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Subscribe
          </button>
        </form>
      </div>

      {subStatus && (
        <div className="mb-3 text-xs font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1.5 rounded-xl">
          ✓ {subStatus}
        </div>
      )}

      {/* Filter and controls bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2 text-slate-400" />
          <input
            type="text"
            placeholder="Filter by topic, device ID, payload..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter MQTT packets"
            className="w-full bg-slate-950 border border-slate-800 text-xs text-slate-200 pl-9 pr-3 py-1.5 rounded-lg focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={() => setIsPaused(!isPaused)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
              isPaused
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? 'Resume Stream' : 'Pause Stream'}
          </button>

          <button
            onClick={clearRawMessages}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-rose-950/40 text-slate-300 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Terminal log messages – windowed to PAGE_SIZE for perf */}
      <div className="space-y-2 max-h-96 overflow-y-auto pr-1" role="log" aria-live="polite" aria-label="MQTT packet log">
        {filteredMessages.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs font-mono">
            No MQTT packets matching filter or waiting for incoming broker messages...
          </div>
        ) : (
          pageMessages.map((msg) => (
            <div
              key={msg.id}
              className="bg-slate-950/80 rounded-xl p-3 border border-slate-800/80 hover:border-cyan-500/30 transition group"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2">
                  <ArrowDownCircle className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="font-mono font-bold text-cyan-300 text-xs break-all">
                    {msg.topic}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                    {msg.size} bytes
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-400">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                  </span>
                  <button
                    onClick={() => handleCopy(msg.id, msg.payload)}
                    className="opacity-60 group-hover:opacity-100 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-cyan-300 transition"
                    title="Copy Payload"
                  >
                    {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Payload box */}
              <pre className="font-mono text-xs text-slate-300 bg-slate-900/90 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap break-all border border-slate-800/60">
                {(() => {
                  try {
                    const parsed = JSON.parse(msg.payload);
                    return JSON.stringify(parsed, null, 2);
                  } catch (e) {
                    return msg.payload;
                  }
                })()}
              </pre>
            </div>
          ))
        )}
      </div>
      {filteredMessages.length > PAGE_SIZE && (
        <div className="flex items-center justify-between mt-3 text-xs font-mono">
          <span className="text-slate-500">Page {page + 1} / {totalPages} • {filteredMessages.length} filtered</span>
          <div className="flex gap-2">
            <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} className="px-2 py-1 rounded bg-slate-800 border border-slate-700 disabled:opacity-40" aria-label="Previous page">Prev</button>
            <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1} className="px-2 py-1 rounded bg-slate-800 border border-slate-700 disabled:opacity-40" aria-label="Next page">Next</button>
          </div>
        </div>
      )}
    </div>
  );
};
