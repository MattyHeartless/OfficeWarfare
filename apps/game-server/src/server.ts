import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ArenaRoom } from './arena-room.js';
import { networkConfig, roomConfig } from '@office/game-config';
export interface ServerOptions { reconnectSeconds?: number; allowedOrigins?: readonly string[] }
export function createGameServer(options: ServerOptions = {}): Server {
  const origins = options.allowedOrigins ?? ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173', 'http://127.0.0.1:5180'];
  class ConfiguredArenaRoom extends ArenaRoom { override reconnectionSeconds = options.reconnectSeconds ?? roomConfig.reconnectSeconds; }
  const transport = new WebSocketTransport({
    maxPayload: networkConfig.maxMessageBytes,
    beforeUpgrade: (request) => { const origin = request.headers.get('origin'); if (origin && !origins.includes(origin)) return new Response('Origen no permitido.', { status: 403 }); }
  });
  const server = new Server({ transport, gracefullyShutdown: false });
  server.define(roomConfig.name, ConfiguredArenaRoom).filterBy(['mapId']);
  return server;
}
