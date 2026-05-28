import React, { useState } from 'react';
import { Activity, Users, Zap, Terminal, Sliders, Wifi } from 'lucide-react';
import { SystemMetrics, PacketLog, LatencyRecord } from '../types';

interface MetricsDashboardProps {
  metrics: SystemMetrics | null;
  packetLogs: PacketLog[];
  latencyHistory: LatencyRecord[];
  onSetDelay: (delayMs: number) => void;
  isConnected: boolean;
}

export default function MetricsDashboard({
  metrics,
  packetLogs,
  latencyHistory,
  onSetDelay,
  isConnected,
}: MetricsDashboardProps) {
  const [injectedDelay, setInjectedDelay] = useState<number>(0);

  // Settle local slider changes
  const handleDelayChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setInjectedDelay(val);
    onSetDelay(val);
  };

  // Format uptime for telemetry
  const formatUptime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Custom SVG Sparkline path builder for Latency trend
  const buildSparklinePath = (records: LatencyRecord[], width: number, height: number) => {
    if (records.length < 2) return '';
    const latencies = records.map(r => r.latencyMs);
    const max = Math.max(...latencies, 50); // set minimum ceiling for visual scale
    const min = Math.min(...latencies, 0);
    const range = max - min || 1;

    const points = records.map((rec, i) => {
      const x = (i / (records.length - 1)) * width;
      const y = height - ((rec.latencyMs - min) / range) * height;
      return `${x},${y}`;
    });

    return `M ${points.join(' L ')}`;
  };

  return (
    <div id="metrics-dashboard-container" className="flex flex-col h-full bg-[#F8FAFC] border-l border-slate-200 text-slate-800 overflow-y-auto">
      {/* Top Telemetry Header */}
      <div id="telemetry-header" className="flex items-center justify-between p-4 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
          <h2 className="text-xs font-extrabold uppercase tracking-widest text-slate-400">REAL-TIME TELEMETRY</h2>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-mono bg-slate-50 px-2 py-0.5 rounded border border-slate-200 text-slate-500">
          <Wifi className="w-3 h-3 text-slate-400" />
          <span>SOCKET: {isConnected ? 'LIVE' : 'OFFLINE'}</span>
        </div>
      </div>

      <div className="p-4 flex-1 space-y-4">
        {/* Core Latency Metrics Cards Row */}
        <div className="grid grid-cols-2 gap-3">
          {/* Average Latency Card */}
          <div id="avg-latency-card" className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
              <span>Avg Latency</span>
              <Activity className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono tracking-tight text-slate-800">
                {metrics ? metrics.averageLatencyMs.toFixed(1) : '--'}
              </span>
              <span className="text-xs text-slate-400">ms</span>
            </div>
            <div className="mt-1 text-[9px] text-slate-400 font-sans leading-none">
              Client round-trip
            </div>
          </div>

          {/* P95 Latency Card */}
          <div id="p95-latency-card" className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
              <span>P95 Latency</span>
              <Zap className="w-3.5 h-3.5 text-indigo-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono tracking-tight text-indigo-600">
                {metrics ? metrics.p95LatencyMs.toFixed(1) : '--'}
              </span>
              <span className="text-xs text-slate-400">ms</span>
            </div>
            <div className="mt-1 text-[9px] text-slate-400 font-sans leading-none">
              Latency QoS limit
            </div>
          </div>
        </div>

        {/* Secondary Info Stats Row */}
        <div className="grid grid-cols-3 gap-2">
          {/* Uptime Card */}
          <div id="uptime-card" className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs text-center">
            <span className="block text-[8px] text-slate-400 uppercase font-bold">Uptime</span>
            <span className="block text-xs font-bold font-mono text-slate-700 mt-1">
              {metrics ? formatUptime(metrics.uptimeSeconds) : '00:00:00'}
            </span>
          </div>

          {/* Connected Clients */}
          <div id="active-connections-card" className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs text-center">
            <span className="block text-[8px] text-slate-400 uppercase font-bold">Nodes</span>
            <span className="block text-xs font-bold font-mono text-slate-700 mt-1 flex items-center justify-center gap-1">
              <Users className="w-3 h-3 text-slate-400 inline" /> {metrics ? metrics.activeUsersCount : 0}
            </span>
          </div>

          {/* Throughput */}
          <div id="throughput-card" className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs text-center">
            <span className="block text-[8px] text-slate-400 uppercase font-bold">Throughput</span>
            <span className="block text-xs font-bold font-mono text-slate-700 mt-1">
              {metrics ? `${metrics.messageThroughput}/s` : '0/s'}
            </span>
          </div>
        </div>

        {/* Live Sparkline Chart */}
        <div id="latency-sparkline-panel" className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] uppercase font-bold text-slate-450 tracking-wider">LATENCY HISTOGRAM</span>
            <span className="text-[9px] font-mono text-slate-400 font-semibold bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100">
              P90: {metrics ? metrics.p90LatencyMs : '0'}ms | P99: {metrics ? metrics.p99LatencyMs : '0'}ms
            </span>
          </div>
          <div className="h-20 bg-slate-50 rounded-lg border border-slate-100 relative overflow-hidden flex items-end">
            {latencyHistory.length > 1 ? (
              <svg className="w-full h-full" viewBox="0 0 300 80" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="chart-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.25"/>
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0"/>
                  </linearGradient>
                </defs>
                {/* Background area fill */}
                <path
                  d={`${buildSparklinePath(latencyHistory, 300, 70)} L 300,80 L 0,80 Z`}
                  fill="url(#chart-grad)"
                />
                {/* Active line */}
                <path
                  d={buildSparklinePath(latencyHistory, 300, 70)}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-sans">
                Gathering real-time socket metadata...
              </div>
            )}
            <div className="absolute top-1.5 left-2 text-[9px] text-slate-400 font-mono font-semibold">Live Trace (ms)</div>
          </div>
        </div>

        {/* Network Jammer Delay Injector */}
        <div id="delay-injector-panel" className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-[10px] uppercase font-bold text-slate-450 tracking-wider">ARTIFICIAL LAG INJECTOR</span>
            </div>
            <span className="text-[9px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded">
              +{injectedDelay}ms delay
            </span>
          </div>
          <p className="text-[10px] text-slate-450 mb-3 leading-relaxed">
            Throttle WebSocket interactions to stress-test client-side state handling. Slide upwards to observe P95 values spike dynamically.
          </p>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="0"
              max="1000"
              step="50"
              value={injectedDelay}
              onChange={handleDelayChange}
              className="w-full accent-indigo-600 bg-slate-100 rounded-lg cursor-pointer h-1.5"
            />
          </div>
          <div className="flex justify-between text-[8px] font-mono text-slate-400 mt-1">
            <span>0ms (LAN)</span>
            <span>250ms (DSL)</span>
            <span>500ms (3G Mobile)</span>
            <span>1000ms (Satellite)</span>
          </div>
        </div>

        {/* Live Packet Frame Inspector */}
        <div id="packet-inspector-panel" className="bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col h-44 overflow-hidden">
          <div className="p-2.5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
            <div className="flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-[9px] font-bold tracking-wider text-slate-450 uppercase">PACKET TRANSACTION LOGS</span>
            </div>
            <div className="text-[8px] font-mono text-slate-400 font-semibold">Buffered streams</div>
          </div>
          <div id="packet-inspector-scroll" className="p-2 flex-1 overflow-y-auto space-y-1 font-mono text-[9px] bg-white">
            {packetLogs.length === 0 ? (
              <div className="text-slate-400 italic text-center py-4 font-sans text-xs">No transactions tracked yet...</div>
            ) : (
              [...packetLogs].reverse().slice(0, 15).map((log, index) => (
                <div key={`${log.id}_${index}`} className="flex justify-between items-center py-0.5 border-b border-slate-50">
                  <div className="flex items-center gap-1 text-[10px]">
                    <span className={log.type === 'incoming' ? 'text-indigo-600 font-semibold' : 'text-slate-400 font-semibold'}>
                      {log.type === 'incoming' ? '◀ IN' : '▶ OUT'}
                    </span>
                    <span className="text-slate-800 font-medium">{log.event}</span>
                    <span className="text-slate-400">({log.sizeBytes} B)</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px]">
                    {log.latencyMs !== undefined && (
                      <span className="text-indigo-500 font-semibold">{log.latencyMs}ms</span>
                    )}
                    <span className="text-slate-400">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour12: false, fractionalSecondDigits: 3 } as any)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Connection Guidance */}
        <div id="connection-guide-panel" className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 text-indigo-900">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Activity className="w-4 h-4 text-indigo-600 animate-pulse" />
            <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">Multi-User Connection</h3>
          </div>
          <p className="text-[11px] text-indigo-850 leading-relaxed">
            Invite colleagues or open this page in multiple tabs to experience instantaneous WebSocket chat. Changes synched in real-time across all nodes.
          </p>
        </div>

      </div>
    </div>
  );
}
