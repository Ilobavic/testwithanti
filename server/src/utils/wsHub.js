import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// Map of userId -> Set<WebSocket>
const userSockets = new Map();

export function initWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws, req) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const token = url.searchParams.get('token');
      if (!token) {
        ws.close(4001, 'Authentication required');
        return;
      }

      const payload = jwt.verify(token, env.jwtSecret);
      const userId = payload.sub;
      ws.userId = userId;
      ws.isAlive = true;

      if (!userSockets.has(userId)) {
        userSockets.set(userId, new Set());
      }
      userSockets.get(userId).add(ws);

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('close', () => {
        const sockets = userSockets.get(userId);
        if (sockets) {
          sockets.delete(ws);
          if (sockets.size === 0) userSockets.delete(userId);
        }
      });

      ws.send(JSON.stringify({ type: 'CONNECTED', payload: { userId } }));
    } catch {
      ws.close(4001, 'Invalid token');
    }
  });

  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(interval));
  return wss;
}

export function emitToUsers(userIds, event) {
  const message = JSON.stringify(event);
  for (const userId of userIds) {
    const sockets = userSockets.get(userId);
    if (!sockets) continue;
    for (const ws of sockets) {
      if (ws.readyState === 1) {
        ws.send(message);
      }
    }
  }
}

export function emitToUser(userId, event) {
  emitToUsers([userId], event);
}
