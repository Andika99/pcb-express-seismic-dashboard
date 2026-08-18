import React, { useState } from 'react';
import { TelemetryProvider } from './context/TelemetryContext';
import { Navbar } from './components/Navbar';
import { DeviceSelector } from './components/DeviceSelector';
import { MetricCards } from './components/MetricCards';
import { TelemetryCharts } from './components/TelemetryCharts';
import { SeismicWaveform } from './components/SeismicWaveform';
import { RawMqttFeed } from './components/RawMqttFeed';
import { StationMap } from './components/StationMap';
import { AlertPanel } from './components/AlertPanel';
import { ExportModal } from './components/ExportModal';
import { StationComparison } from './components/StationComparison';

// Helper: always mounted, hidden via CSS when not active
// This preserves all useRef buffers and animation loops across tab switches
const TabPanel = ({ id, activeTab, children }) => (
  <div style={{ display: activeTab === id ? 'block' : 'none' }}>
    {children}
  </div>
);

function DashboardContent() {
  const [activeTab, setActiveTab] = useState('overview');
  const [isExportOpen, setIsExportOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col">
      {/* Top Navigation */}
      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {/* Device & Station Switcher — always visible */}
        <DeviceSelector onExportClick={() => setIsExportOpen(true)} />

        {/* All tab panels are always mounted; only the active one is visible */}

        <TabPanel id="overview" activeTab={activeTab}>
          <MetricCards />
          <SeismicWaveform />
          <TelemetryCharts />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <StationMap />
            <RawMqttFeed />
          </div>
        </TabPanel>

        <TabPanel id="compare" activeTab={activeTab}>
          <StationComparison />
        </TabPanel>

        <TabPanel id="seismic" activeTab={activeTab}>
          <SeismicWaveform />
          <MetricCards />
        </TabPanel>

        <TabPanel id="charts" activeTab={activeTab}>
          <TelemetryCharts />
          <MetricCards />
        </TabPanel>

        <TabPanel id="map" activeTab={activeTab}>
          <StationMap />
          <MetricCards />
        </TabPanel>

        <TabPanel id="mqtt" activeTab={activeTab}>
          <RawMqttFeed />
        </TabPanel>

        <TabPanel id="alerts" activeTab={activeTab}>
          <AlertPanel />
          <MetricCards />
        </TabPanel>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-4 px-6 text-center text-xs text-slate-500 font-mono">
        PCB Express Seismic Telemetry System • MQTT Host: mqtt.loggerindonesia.com • Topic: #
      </footer>

      {/* Export Data Modal */}
      <ExportModal isOpen={isExportOpen} onClose={() => setIsExportOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <TelemetryProvider>
      <DashboardContent />
    </TelemetryProvider>
  );
}
