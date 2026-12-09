import { expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { arenaSnapshotSchema } from '@office/protocol';
import type { ArenaSnapshot } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
import { createGameServer } from '../../apps/game-server/src/server';

function wait(room: Room, predicate: (s: ArenaSnapshot) => boolean): Promise<ArenaSnapshot> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error('No llegó el estado de Todos contra todos.')); }, 6000);
    const off = room.onMessage('snapshot', (raw: unknown) => { const s = arenaSnapshotSchema.parse(raw); if (predicate(s)) { clearTimeout(timer); off(); resolve(s); } });
  });
}
it('mantiene sala e identidad al cambiar de mapa, exige cargas y permite reconectar en partida', async () => {
  const server = createGameServer({ reconnectSeconds: 1 }); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const client = new Client(`ws://127.0.0.1:${address.port}`), rooms: Room[] = [];
  const options = { version: networkConfig.protocolVersion, mode: 'ffa', mapId: 'office-tower', name: 'Ana' };
  try {
    const a = await client.create(roomConfig.name, options); rooms.push(a);
    const b = await client.joinById(a.roomId, { ...options, name: 'Bruno' }); rooms.push(b);
    for (const r of rooms) { r.onMessage('notice', () => undefined); r.onMessage('snapshot', (s: unknown) => arenaSnapshotSchema.parse(s)); }
    await wait(a, s => s.players.length === 2);
    a.send('lobby', { type: 'ffa-settings', settings: { mapId: 'corporate-floor-practice', durationSeconds: 180, eliminationLimit: 10 } });
    await wait(b, s => s.lobby?.ffa?.settings.mapId === 'corporate-floor-practice');
    b.send('lobby', { type: 'ready', ready: true }); await wait(a, s => !!s.lobby?.ready.includes(b.sessionId));
    a.send('lobby', { type: 'start' }); const loading = await wait(b, s => s.lobby?.phase === 'loading');
    expect(loading.mapId).toBe('corporate-floor-practice');
    await expect(client.joinById(a.roomId, { ...options, name: 'Tarde' })).rejects.toThrow();
    const message = { type: 'loaded', mapId: loading.mapId, revision: loading.lobby!.ffa!.revision };
    a.send('lobby', message); await wait(b, s => s.lobby?.ffa?.loaded.length === 1);
    b.send('lobby', message); await wait(a, s => s.lobby?.phase === 'countdown'); await wait(a, s => s.lobby?.phase === 'playing');
    const token = b.reconnectionToken; b.reconnection.enabled = false; b.connection.close(1000);
    await wait(a, s => s.players.some(p => p.id === b.sessionId && !p.connected));
    const restored = await client.reconnect(token); rooms.push(restored); restored.onMessage('snapshot', (s: unknown) => arenaSnapshotSchema.parse(s));
    const s = await wait(restored, s => s.players.some(p => p.id === b.sessionId && p.connected));
    expect(restored.roomId).toBe(a.roomId); expect(restored.sessionId).toBe(b.sessionId); expect(s.mapId).toBe('corporate-floor-practice');
    await a.leave(); const result = await wait(restored, s => s.lobby?.phase === 'results');
    expect(result.lobby?.host).toBe(b.sessionId); expect(result.lobby?.ffa?.result?.reason).toBe('players');
    restored.send('lobby', { type: 'again' }); await wait(restored, s => s.lobby?.phase === 'lobby');
  } finally {
    for (const r of rooms) { r.reconnection.enabled = false; if (r.connection.isOpen) await r.leave(); }
    await server.gracefullyShutdown(false);
  }
}, 15000);
