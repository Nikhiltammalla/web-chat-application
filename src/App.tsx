import React, { useState, useEffect, useRef } from 'react';
import ChatRoom from './components/ChatRoom';
import MetricsDashboard from './components/MetricsDashboard';
import { ChatMessage, User, SystemMetrics, PacketLog, LatencyRecord, WSMessagePayload } from './types';
import { Activity } from 'lucide-react';

export default function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [socketId, setSocketId] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<User[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingMap, setTypingMap] = useState<Record<string, boolean>>({});
  const [activeChannel, setActiveChannel] = useState('general');
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [packetLogs, setPacketLogs] = useState<PacketLog[]>([]);
  const [latencyHistory, setLatencyHistory] = useState<LatencyRecord[]>([]);
  const [clientPingMs, setClientPingMs] = useState<number | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const lastPingTimestampRef = useRef<number | null>(null);

  // Custom logging helper to record WS frames
  const logPacket = (type: 'incoming' | 'outgoing', event: string, bytes: number, rttMs?: number) => {
    const log: PacketLog = {
      id: `log_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: Date.now(),
      type,
      event,
      sizeBytes: bytes,
      latencyMs: rttMs
    };
    setPacketLogs(prev => [log, ...prev].slice(0, 50)); // keep last 50 logs
  };

  // Connect & handle WS lifecycle
  useEffect(() => {
    let reconnectTimeout: NodeJS.Timeout;
    let isComponentMounted = true;

    const connectWebSocket = () => {
      if (!isComponentMounted) return;
      // Auto-detect dynamic location protocol for sandboxes or production URL
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}`;
      
      console.log(`Establishing WebSocket connection to ${wsUrl}`);
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        if (!isComponentMounted) {
          ws.close();
          return;
        }
        setIsConnected(true);
        logPacket('outgoing', 'CONNECT', 0);
        // Instant initial ping to kickstart measurement
        triggerPing();
      };

      ws.onmessage = (event) => {
        if (!isComponentMounted) return;
        const rawData = event.data.toString();
        const byteCount = new Blob([rawData]).size;

        try {
          const parsed = JSON.parse(rawData);
          const type = parsed.type;
          const payload = parsed.payload;

          if (!type) return;

          // Trace everything in the UI trace explorer except frequent periodic metric broadcasts to avoid noise
          if (type !== 'metrics_broadcast' && type !== 'pong') {
            logPacket('incoming', type.toUpperCase(), byteCount);
          }

          switch (type) {
            case 'welcome':
              setSocketId(payload.socketId);
              setOnlineUsers(payload.userList);
              break;
            
            case 'chat_history':
              setMessages(payload.history);
              break;

            case 'user_joined': {
              const joinedUser: User = payload.user;
              setOnlineUsers(prev => {
                // Deduplicate joining users idempotently
                if (prev.some(u => u.id === joinedUser.id)) {
                  return prev.map(u => u.id === joinedUser.id ? joinedUser : u);
                }
                return [...prev, joinedUser];
              });
              break;
            }

            case 'user_left':
              setOnlineUsers(prev => prev.filter(u => u.id !== payload.userId));
              setTypingMap(prev => {
                const updated = { ...prev };
                delete updated[payload.userId];
                return updated;
              });
              break;

            case 'chat_message':
              setMessages(prev => {
                if (prev.some(m => m.id === payload.id)) {
                  return prev;
                }
                return [...prev, payload];
              });
              break;

            case 'typing_status':
              setTypingMap(prev => ({
                ...prev,
                [payload.userId]: payload.isTyping
              }));
              break;

            case 'metrics_broadcast':
              setMetrics(payload);
              break;

            case 'pong': {
              if (lastPingTimestampRef.current) {
                const rtt = Date.now() - lastPingTimestampRef.current;
                setClientPingMs(rtt);
                logPacket('incoming', 'PONG', byteCount, rtt);
                
                // Add to rolling history chart
                setLatencyHistory(prev => [...prev, { timestamp: Date.now(), latencyMs: rtt }].slice(-30));
                
                // Report measured ping back to the server so server-side percentiles are highly accurate
                if (ws.readyState === WebSocket.OPEN) {
                  const report = JSON.stringify({ type: 'latency_report', latencyMs: rtt });
                  ws.send(report);
                }
              }
              break;
            }
          }
        } catch (err) {
          console.error("Error processing incoming WebSocket payload: ", err);
        }
      };

      ws.onerror = (err) => {
        if (!isComponentMounted) return;
        console.error("WebSocket connection encountered error: ", err);
        logPacket('incoming', 'SOCKET_ERROR', 0);
      };

      ws.onclose = () => {
        if (!isComponentMounted) return;
        setIsConnected(false);
        setSocketId(null);
        logPacket('incoming', 'DISCONNECT', 0);
        // Auto attempts reconnect in 3s
        reconnectTimeout = setTimeout(connectWebSocket, 3000);
      };
    };

    connectWebSocket();

    return () => {
      isComponentMounted = false;
      if (socketRef.current) {
        socketRef.current.onclose = null; // Prevent onclose reconnect triggers
        socketRef.current.onerror = null;
        socketRef.current.onmessage = null;
        socketRef.current.onopen = null;
        socketRef.current.close();
      }
      clearTimeout(reconnectTimeout);
    };
  }, []);

  // Periodic active round-trip ping mechanism (every 5 seconds)
  useEffect(() => {
    const pingLoop = setInterval(() => {
      triggerPing();
    }, 5000);

    return () => clearInterval(pingLoop);
  }, [isConnected]);

  // Handle triggered client-to-server pings
  const triggerPing = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      lastPingTimestampRef.current = Date.now();
      const payload = JSON.stringify({ type: 'ping_client', clientTimestamp: Date.now() });
      socketRef.current.send(payload);
      logPacket('outgoing', 'PING', payload.length);
    }
  };

  // Dispatch text messages to other entities
  const sendMessage = (text: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify({ type: 'chat_message', text });
      socketRef.current.send(payload);
      logPacket('outgoing', 'CHAT_MESSAGE', payload.length);
    }
  };

  // Dispatch typing awareness notifications
  const sendTyping = (isTyping: boolean) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify({ type: 'typing', isTyping });
      socketRef.current.send(payload);
    }
  };

  // Dispatch identity change settings
  const updateIdentity = (name: string, avatar: string, channel: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify({ type: 'join', name, avatar, channel });
      socketRef.current.send(payload);
      logPacket('outgoing', 'PROFILE_UPDATE', payload.length);
    }
  };

  // Set high-fidelity fake delays injected in server
  const sendDelayChange = (delayMs: number) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify({ type: 'set_delay', delayMs });
      socketRef.current.send(payload);
      logPacket('outgoing', 'SET_DELAY', payload.length);
    }
  };

  // Map users currently typing
  const typingUserNames = Object.entries(typingMap)
    .filter(([userId, isTyping]) => isTyping && userId !== socketId)
    .map(([userId]) => {
      const u = onlineUsers.find(user => user.id === userId);
      return u ? u.name : 'Someone';
    });

  return (
    <div id="application-entry" className="flex flex-col h-screen bg-[#F8FAFC] overflow-hidden font-sans antialiased text-slate-900">
      {/* Upper Universal Banner Alert for Workspace Integration */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 shrink-0 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold tracking-tight text-lg text-slate-900">
            SocketNode
          </span>
          <span className="text-xs bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rtt-badge rounded-md font-medium">
            v1.4
          </span>
        </div>
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-widest hidden md:block">
          NODE LOGS // PORT 3000 // STATUS ONLINE
        </div>
      </header>

      {/* Main Dual Pane viewport */}
      <main className="flex-1 flex overflow-hidden">
        {/* Left Side Section: Interactive Multi user chat screen */}
        <section className="flex-1 flex flex-col min-w-0 h-full">
          <ChatRoom
            socketId={socketId}
            onlineUsers={onlineUsers}
            messages={messages}
            onSendMessage={sendMessage}
            onSendTyping={sendTyping}
            onUpdateIdentity={updateIdentity}
            typingUsers={typingUserNames}
            activeChannel={activeChannel}
            onSelectChannel={setActiveChannel}
            clientPingMs={clientPingMs}
            onTriggerPing={triggerPing}
          />
        </section>

        {/* Right Side Section: Live telemetry analytics panel */}
        <aside className="w-80 md:w-96 shrink-0 h-full hidden lg:block">
          <MetricsDashboard
            metrics={metrics}
            packetLogs={packetLogs}
            latencyHistory={latencyHistory}
            onSetDelay={sendDelayChange}
            isConnected={isConnected}
          />
        </aside>
      </main>
    </div>
  );
}
