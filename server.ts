import express from "express";
import path from "path";
import { createServer as createHttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import os from "os";

dotenv.config();

// Initialize Express, HTTP Server and WebSocket Server
const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const httpServer = createHttpServer(app);
const wss = new WebSocketServer({ noServer: true });

app.use(express.json());

// Mock Avatars
const AVATARS = [
  "🐶", "🐱", "🦊", "🦁", "🐯", "🐼", "🐨", "🐸", "🐵", "🐙", "🦖"
];

const ADJECTIVES = [
  "Quantum", "Hyper", "Crypto", "Asynchronous", "Parallel", "Atomic", "Buffered", "LowLatency", "Cached", "Distributed"
];

const NOUNS = [
  "Beaver", "Jaguar", "Falcon", "Otter", "Wombat", "Gecko", "Dolphin", "Badger", "Panda", "Cheetah"
];

// Server Metrics & States
interface WSConnection {
  ws: WebSocket;
  id: string;
  name: string;
  avatar: string;
  channel: string;
  isTyping: boolean;
}

const connections = new Map<string, WSConnection>();
const chatHistory: Array<{
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: number;
  channel: string;
}> = [];

// Performance measurement queues
const latencySamples: number[] = [];
const maxLatencySamples = 100;
let totalMessagesProcessed = 0;
let messagesInLastWindow = 0;
let lastUptimeCheck = Date.now();
const serverStartedAt = Date.now();

// Late throughput decay
setInterval(() => {
  messagesInLastWindow = 0; // Reset throughput tick counter
}, 5000);

let serverDelayMs = 0; // Network Delay simulation setting (in ms)

// Static metrics calculator helper
function calculatePercentile(samples: number[], percentile: number): number {
  if (samples.length === 0) return 3.5; // fallback baseline ws ping response
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.ceil((percentile / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function getCpuUsage(): number {
  const cpus = os.cpus();
  let totalIdle = 0;
  let totalTick = 0;
  cpus.forEach((cpu) => {
    for (const type in cpu.times) {
      totalTick += (cpu.times as any)[type];
    }
    totalIdle += cpu.times.idle;
  });
  const usage = 1 - totalIdle / (totalTick || 1);
  return Math.round(usage * 100);
}

// REST API Endpoints
app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    uptime: Math.floor((Date.now() - serverStartedAt) / 1000),
    active_websockets: connections.size
  });
});

// Setup manual HTTP upgrade to handle WebSocket Server
httpServer.on("upgrade", (request, bScy, head) => {
  wss.handleUpgrade(request, bScy, head, (ws) => {
    wss.emit("connection", ws, request);
  });
});

// Websocket logic
wss.on("connection", (ws) => {
  const socketId = `client_${Math.random().toString(36).substring(2, 9)}`;
  const randAdj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const randNoun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const clientNickname = `${randAdj}${randNoun}`;
  const clientAvatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];

  // Register connection
  const connectionContext: WSConnection = {
    ws,
    id: socketId,
    name: clientNickname,
    avatar: clientAvatar,
    channel: "general",
    isTyping: false
  };
  
  connections.set(socketId, connectionContext);

  const safeSend = (type: string, payload: any) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  };

  const delayWrapper = (cb: () => void) => {
    if (serverDelayMs > 0) {
      setTimeout(cb, serverDelayMs);
    } else {
      cb();
    }
  };

  // Welcome user
  safeSend("welcome", {
    socketId,
    userList: Array.from(connections.values()).map(c => ({
      id: c.id,
      name: c.name,
      avatar: c.avatar,
      status: 'online',
      joinedAt: Date.now()
    }))
  });

  // Send historical messaging
  safeSend("chat_history", {
    history: chatHistory.filter(m => m.channel === connectionContext.channel)
  });

  // Notify others
  wss.clients.forEach((client) => {
    if (client !== ws && client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        type: "user_joined",
        payload: {
          user: {
            id: socketId,
            name: clientNickname,
            avatar: clientAvatar,
            status: 'online',
            joinedAt: Date.now()
          }
        }
      }));
    }
  });

  // Packet receiver
  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString());
      const eventType = data.type;
      
      if (!eventType) return;

      // Handle ping instantly for real round trips, or delay if simulated
      if (eventType === "ping_client") {
        delayWrapper(() => {
          safeSend("pong", {
            clientTimestamp: data.clientTimestamp,
            serverRecvTimestamp: Date.now()
          });
        });
        return;
      }

      // Handle custom simulated latency setting
      if (eventType === "set_delay") {
        serverDelayMs = Math.max(0, Math.min(Number(data.delayMs), 2000));
        // Broadcast delay metric updated
        return;
      }

      // Handle report metric latency
      if (eventType === "latency_report") {
        const val = Number(data.latencyMs);
        if (!isNaN(val) && val >= 0) {
          latencySamples.push(val);
          if (latencySamples.length > maxLatencySamples) {
            latencySamples.shift();
          }
        }
        return;
      }

      // Other actions wrapped in latency simulation delay
      delayWrapper(() => {
        switch (eventType) {
          case "join": {
            const oldChannel = connectionContext.channel;
            connectionContext.name = data.name || connectionContext.name;
            connectionContext.avatar = data.avatar || connectionContext.avatar;
            connectionContext.channel = data.channel || connectionContext.channel;

            // Send history for the new channel
            safeSend("chat_history", {
              history: chatHistory.filter(m => m.channel === connectionContext.channel)
            });

            // Notify entire cluster of nickname or room updates
            wss.clients.forEach((client) => {
              if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: "user_joined",
                  payload: {
                    user: {
                      id: socketId,
                      name: connectionContext.name,
                      avatar: connectionContext.avatar,
                      status: 'online',
                      joinedAt: Date.now()
                    }
                  }
                }));
              }
            });
            break;
          }

          case "chat_message": {
            totalMessagesProcessed++;
            messagesInLastWindow++;

            const msg = {
              id: `msg_${Math.random().toString(36).substring(2, 9)}`,
              userId: socketId,
              userName: connectionContext.name,
              text: data.text,
              timestamp: Date.now(),
              channel: connectionContext.channel,
              latencyMs: serverDelayMs // tag server simulated execution delay
            };

            chatHistory.push(msg);
            if (chatHistory.length > 200) chatHistory.shift();

            // Broadcast message
            wss.clients.forEach((client) => {
              const clientContext = Array.from(connections.values()).find(c => c.ws === client);
              if (client.readyState === WebSocket.OPEN && clientContext?.channel === connectionContext.channel) {
                client.send(JSON.stringify({
                  type: "chat_message",
                  payload: msg
                }));
              }
            });
            break;
          }

          case "typing": {
            connectionContext.isTyping = !!data.isTyping;
            wss.clients.forEach((client) => {
              if (client !== ws && client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: "typing_status",
                  payload: {
                    userId: socketId,
                    isTyping: connectionContext.isTyping
                  }
                }));
              }
            });
            break;
          }
        }
      });

    } catch (err) {
      console.error("Failed to parse websocket frame", err);
    }
  });

  ws.on("close", () => {
    connections.delete(socketId);
    // Broadcast exit
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({
          type: "user_left",
          payload: { userId: socketId }
        }));
      }
    });
  });
});

// Periodic performance broadcast to synchronize client metrics (1000ms loop)
setInterval(() => {
  if (wss.clients.size === 0) return;

  const memory = process.memoryUsage();
  const uptimeSeconds = Math.floor((Date.now() - serverStartedAt) / 1000);
  
  // Latency percentiles
  const avgLat = latencySamples.length > 0 
    ? parseFloat((latencySamples.reduce((a, b) => a + b, 0) / latencySamples.length).toFixed(1))
    : 3.5;
  const p90 = parseFloat(calculatePercentile(latencySamples, 90).toFixed(1));
  const p95 = parseFloat(calculatePercentile(latencySamples, 95).toFixed(1));
  const p99 = parseFloat(calculatePercentile(latencySamples, 99).toFixed(1));

  const stats: any = {
    uptimeSeconds,
    activeUsersCount: connections.size,
    totalMessagesCount: totalMessagesProcessed,
    messageThroughput: parseFloat((messagesInLastWindow / 5).toFixed(2)), // over 5s interval
    averageLatencyMs: avgLat,
    p90LatencyMs: p90,
    p95LatencyMs: p95,
    p99LatencyMs: p99,
    memoryUsageCpu: {
      rss: Math.round(memory.rss / 1024 / 1024),
      heapTotal: Math.round(memory.heapTotal / 1024 / 1024),
      heapUsed: Math.round(memory.heapUsed / 1024 / 1024),
      cpuPercent: getCpuUsage()
    },
    serverDelayMs
  };

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        type: "metrics_broadcast",
        payload: stats
      }));
    }
  });
}, 1000);

// Set up Vite or production build
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Configuring Vite Dev Server Middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Hosting compiled Static Assets in Production Mode...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server successfully active and listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
