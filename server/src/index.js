import http from 'http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { initWebSocketServer } from './utils/wsHub.js';

const app = createApp();
const server = http.createServer(app);
initWebSocketServer(server);

server.listen(env.port, () => {
  console.log(`NEXUS API server listening on http://localhost:${env.port}`);
});
