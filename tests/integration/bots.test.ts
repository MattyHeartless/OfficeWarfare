import { expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { arenaSnapshotSchema } from '@office/protocol';
import type { ArenaSnapshot } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
import { createGameServer } from '../../apps/game-server/src/server';

function wait(room: Room, predicate: (s: ArenaSnapshot) => boolean, ms = 8000): Promise<ArenaSnapshot> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error('No llegó el estado esperado de los bots.')); }, ms);
    const off = room.onMessage('snapshot', (raw: unknown) => { const s = arenaSnapshotSchema.parse(raw); if (predicate(s)) { clearTimeout(timer); off(); resolve(s); } });
  });
}

it('con bots, la sala los pone a correr sin esperarlos y no los cuenta como personas', async () => {
  const server = createGameServer({ reconnectSeconds: 1 }); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const client = new Client(`ws://127.0.0.1:${address.port}`);
  let room: Room | undefined;
  try {
    // Una persona en una sala de «Solo»: nómina con bots.
    room = await client.create(roomConfig.name, { version: networkConfig.protocolVersion, mode: 'payroll', mapId: 'nomina', name: 'Ana', solo: true });
    const notices: string[] = [];
    room.onMessage('notice', (n: { code: string }) => { notices.push(n.code); });
    room.onMessage('snapshot', (s: unknown) => arenaSnapshotSchema.parse(s));
    await wait(room, s => s.players.length === 1);
    // Más del máximo (15) no pasa la validación.
    room.send('lobby', { type: 'ffa-settings', settings: { bots: 16 } });
    room.send('lobby', { type: 'ffa-settings', settings: { bots: 6 } });
    const lobby = await wait(room, s => s.players.length === 7);
    expect(lobby.players.filter(p => p.bot)).toHaveLength(6);
    expect(lobby.lobby?.ffa?.settings.bots).toBe(6);
    expect(lobby.lobby?.host).toBe(room.sessionId);
    expect(notices).toContain('invalid-input');
    // Iniciar: los bots no cargan el mapa ni se ponen listos; solo hace falta la persona.
    room.send('lobby', { type: 'start' });
    const loading = await wait(room, s => s.lobby?.phase === 'loading');
    room.send('lobby', { type: 'loaded', mapId: loading.mapId, revision: loading.lobby!.ffa!.revision });
    await wait(room, s => s.lobby?.phase === 'countdown');
    const playing = await wait(room, s => s.lobby?.phase === 'playing', 25_000);
    const start = new Map(playing.players.filter(p => p.bot).map(p => [p.id, p.state.position.z]));
    // Con la canción corriendo, los bots avanzan hacia la meta.
    const moved = await wait(room, s => s.players.filter(p => p.bot && p.state.position.z > (start.get(p.id) ?? 0) + 3).length >= 3, 15_000);
    expect(moved.payroll?.round).toBe(1);
    expect(moved.players.every(p => p.bot || p.id === room!.sessionId)).toBe(true);
  } finally {
    if (room) { room.reconnection.enabled = false; if (room.connection.isOpen) await room.leave(); }
    await server.gracefullyShutdown(false);
  }
}, 60_000);
