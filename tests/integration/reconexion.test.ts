import { expect, it, vi } from 'vitest';
import { Client, CloseCode } from '@colyseus/sdk';
import { networkConfig, roomConfig } from '@office/game-config';
import { createGameServer } from '../../apps/game-server/src/server';

it('cerrar por falta de datos reintenta y recupera tu lugar en la sala', async () => {
  const server = createGameServer({ lobby: false }); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const room = await new Client(`ws://127.0.0.1:${address.port}`).create(roomConfig.name, { version: networkConfig.protocolVersion, name: 'Prueba' });
  room.onMessage('snapshot', () => {});
  room.reconnection.minUptime = 0; room.reconnection.minDelay = roomConfig.reconnectMinDelayMs;
  const events: string[] = [];
  room.onDrop(() => events.push('cayó')); room.onReconnect(() => events.push('volvió')); room.onLeave((code) => events.push(`salió ${code}`));
  try {
    // El mismo código que usa el juego cuando pasa demasiado tiempo sin datos (`NetworkManager.update`).
    room.connection.close(CloseCode.MAY_TRY_RECONNECT, 'Sin actualizaciones.');
    await vi.waitFor(() => expect(events).toContain('volvió'), { timeout: 6000 });
    expect(events).toEqual(['cayó', 'volvió']);
  } finally { await room.leave(); await server.gracefullyShutdown(false); }
}, 12000);
