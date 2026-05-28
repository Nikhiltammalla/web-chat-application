export interface User {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'idle' | 'offline';
  joinedAt: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: number;
  channel: string;
  latencyMs?: number; // Simulated or measured server processing time
}

export interface PacketLog {
  id: string;
  timestamp: number;
  type: 'incoming' | 'outgoing';
  event: string;
  sizeBytes: number;
  latencyMs?: number;
}

export interface SystemMetrics {
  uptimeSeconds: number;
  activeUsersCount: number;
  totalMessagesCount: number;
  messageThroughput: number; // processed per second/minute
  averageLatencyMs: number;
  p90LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  memoryUsageCpu: {
    rss: number; // MB
    heapTotal: number; // MB
    heapUsed: number; // MB
    cpuPercent: number;
  };
  serverDelayMs: number; // Simulated server processing delay injector
}

export interface LatencyRecord {
  timestamp: number;
  latencyMs: number;
}

export type WSMessagePayload =
  | { type: 'welcome'; payload: { socketId: string; userList: User[] } }
  | { type: 'chat_history'; payload: { history: ChatMessage[] } }
  | { type: 'user_joined'; payload: { user: User } }
  | { type: 'user_left'; payload: { userId: string } }
  | { type: 'chat_message'; payload: ChatMessage }
  | { type: 'typing_status'; payload: { userId: string; isTyping: boolean } }
  | { type: 'metrics_broadcast'; payload: SystemMetrics }
  | { type: 'pong'; payload: { clientTimestamp: number; serverRecvTimestamp: number } };
