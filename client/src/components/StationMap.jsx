import React from 'react';
import { useTelemetry } from '../context/TelemetryContext';
import { MapPin, Radio, Battery, Thermometer, Zap, ShieldCheck } from 'lucide-react';

export const StationMap = () => {
  const { devices, selectedDeviceId, setSelectedDeviceId } = useTelemetry();

  const stations = [
    {
      id: '2N5V0UADWG',
      name: 'LoRa Gateway 2N5V0UADWG',
      region: 'DKI Jakarta / West Java',
      lat: -6.2088,
      lng: 106.8456,
      topPercent: 55,
      leftPercent: 28,
      type: 'loragate'
    },
    {
      id: 'G1',
      name: 'Seismic Station G1',
      region: 'Bandung Seismic Zone',
      lat: -6.9175,
      lng: 107.6191,
      topPercent: 62,
      leftPercent: 32,
      type: 'seismic-station'
    },
    {
      id: 'G2',
      name: 'Seismic Station G2',
      region: 'Surabaya Subduction Observ.',
      lat: -7.2575,
      lng: 112.7521,
      topPercent: 66,
      leftPercent: 58,
      type: 'seismic-station'
    }
  ];

  return (
    <div className="glass-panel rounded-2xl p-4 sm:p-6 mb-6 shadow-xl border border-slate-800">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Radio className="w-5 h-5 text-cyan-400" />
            Geospatial Seismic Network & Gateway Map
          </h2>
          <p className="text-xs text-slate-400">
            Active stations deployed across monitoring telemetry corridors (Indonesia)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-slate-300 font-mono bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span> 3 Stations Deployed
          </span>
        </div>
      </div>

      {/* Map Interactive Visual Area */}
      <div className="relative w-full h-80 sm:h-96 rounded-2xl bg-gradient-to-b from-slate-950 via-[#0a1122] to-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center p-4">
        {/* Abstract topographic / grid background */}
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40"></div>
        
        {/* Island archipelago stylized outline */}
        <svg className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" viewBox="0 0 1000 400" fill="none" stroke="currentColor">
          <path d="M 150,150 Q 250,180 380,240 T 600,260 T 780,220 T 900,180" stroke="#00f2fe" strokeWidth="2" strokeDasharray="4 4" />
          {/* Stylized Java / Sumatra arch */}
          <path d="M 180,200 C 240,220 320,250 450,265 C 550,270 650,265 720,250 C 780,235 850,210 920,190" stroke="#3b82f6" strokeWidth="3" />
        </svg>

        {/* Station Markers */}
        {stations.map((st) => {
          const dev = devices.find((d) => d.id === st.id);
          const isSelected = (selectedDeviceId || '2N5V0UADWG') === st.id;
          const vbat = dev?.latestData?.vbat ?? (st.id === '2N5V0UADWG' ? 2.19 : 3.8);

          return (
            <div
              key={st.id}
              onClick={() => setSelectedDeviceId(st.id)}
              className={`absolute cursor-pointer transition-all duration-300 transform -translate-x-1/2 -translate-y-1/2 group ${
                isSelected ? 'scale-110 z-20' : 'z-10 hover:scale-105'
              }`}
              style={{ top: `${st.topPercent}%`, left: `${st.leftPercent}%` }}
            >
              {/* Radar pulse */}
              <span className="absolute -inset-2 rounded-full bg-cyan-500/20 animate-ping"></span>

              {/* Marker pin */}
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border backdrop-blur-md shadow-lg transition ${
                isSelected
                  ? 'bg-cyan-950/90 border-cyan-400 text-cyan-200 shadow-cyan-500/30'
                  : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:border-cyan-500/50'
              }`}>
                <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400"></div>
                <div>
                  <div className="font-mono font-bold text-xs flex items-center gap-1.5">
                    {st.id}
                    <span className="text-[10px] text-slate-400 font-normal">({st.type === 'loragate' ? 'LoRa' : 'Sensor'})</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {st.lat.toFixed(2)}°, {st.lng.toFixed(2)}°
                  </div>
                </div>
              </div>

              {/* Station Tooltip / Popup */}
              {isSelected && (
                <div className="absolute top-12 left-1/2 transform -translate-x-1/2 w-48 bg-slate-900/95 border border-cyan-500/40 rounded-xl p-2.5 shadow-2xl backdrop-blur-md pointer-events-none">
                  <span className="text-[11px] font-bold text-cyan-300 block mb-1">{st.name}</span>
                  <div className="space-y-1 text-[10px] font-mono text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Region:</span>
                      <span className="text-slate-300">{st.region}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Vbat:</span>
                      <span className="text-cyan-400 font-bold">{vbat.toFixed(2)} V</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Status:</span>
                      <span className="text-emerald-400 font-bold">ONLINE</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
