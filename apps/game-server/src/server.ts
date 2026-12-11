import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ArenaRoom } from './arena-room.js';
import type { AccountStore } from './accounts/store.js';
import { networkConfig, roomConfig } from '@office/game-config';
export interface ServerOptions { reconnectSeconds?: number; allowedOrigins?: readonly string[]; lobby?: boolean; accounts?: AccountStore }
export function createGameServer(options: ServerOptions = {}): Server {
  const origins = options.allowedOrigins ?? ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173', 'http://127.0.0.1:5180', 'https://*.trycloudflare.com', 'https://officewarfare.foodiesmx.com'];
  class ConfiguredArenaRoom extends ArenaRoom {
    override reconnectionSeconds = options.reconnectSeconds ?? roomConfig.reconnectSeconds;
    override useLobby = options.lobby ?? true;
    override accounts = options.accounts;
  }
  const transport = new WebSocketTransport({
    maxPayload: networkConfig.maxMessageBytes,
    // Comprime lo que se manda (el navegador lo abre solo). Los envíos se parecen mucho entre sí,
    // así que cada conexión recuerda el anterior. Lo muy corto (pings) va tal cual.
    perMessageDeflate: { threshold: 512, zlibDeflateOptions: { level: 3 } },
    beforeUpgrade: (request) => {
      const origin = request.headers.get('origin');
      const allowed = !origin || origins.some((entry) => entry === origin ||
        (entry === 'https://*.trycloudflare.com' && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin)));
      if (!allowed) return new Response('Origen no permitido.', { status: 403 });
    }
  });
  const server = new Server({ transport, gracefullyShutdown: false });
  // Con sala de espera todos entran a la misma sala abierta; modo y mapa se eligen dentro.
  const room = server.define(roomConfig.name, ConfiguredArenaRoom);
  if (options.lobby === false) room.filterBy(['mapId']);
  return server;
}
