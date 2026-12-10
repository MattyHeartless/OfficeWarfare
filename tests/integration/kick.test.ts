import { expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { networkConfig, roomConfig } from '@office/game-config';
import { createGameServer } from '../../apps/game-server/src/server';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it('quien creó la sala propone, los demás votan y quien pierde sale y no vuelve a entrar un rato', async () => {
  const server = createGameServer({}); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const client = new Client(`ws://127.0.0.1:${address.port}`), rooms: Room[] = [];
  const options = { version: networkConfig.protocolVersion, mode: 'ffa', mapId: 'office-tower', name: 'Ana' };
  const events = new Map<string, string[]>(), polls: Record<string, unknown>[] = [];
  const watch = (room: Room) => {
    events.set(room.sessionId, []);
    room.onMessage('kick-poll', (m: { poll: Record<string, unknown> | null }) => { if (m.poll) polls.push(m.poll); });
    room.onMessage('kick-result', (m: { outcome: string }) => events.get(room.sessionId)!.push(`resultado:${m.outcome}`));
    room.onMessage('kicked', () => events.get(room.sessionId)!.push('expulsado'));
    room.onMessage('notice', () => undefined); room.onMessage('snapshot', () => undefined);
  };
  try {
    const a = await client.create(roomConfig.name, options); rooms.push(a); watch(a);
    const b = await client.joinById(a.roomId, { ...options, name: 'Bruno' }); rooms.push(b); watch(b);
    const c = await client.joinById(a.roomId, { ...options, name: 'Carla' }); rooms.push(c); watch(c);
    await pause(200);
    // Quien no creó la sala no puede proponer.
    b.send('kick', { type: 'start', targetId: c.sessionId }); await pause(150);
    expect(events.get(b.sessionId)).toContain('resultado:denied');
    expect(polls).toHaveLength(0);
    // Ana propone expulsar a Carla; con tres personas votan Ana y Bruno, y con el sí de Ana falta uno.
    a.send('kick', { type: 'start', targetId: c.sessionId }); await pause(200);
    expect(polls.at(-1)).toMatchObject({ targetName: 'Carla', yes: 1, no: 0, needed: 2 });
    // La propia Carla no vota (no cuenta), su voto se ignora.
    c.send('kick', { type: 'vote', yes: false }); await pause(100);
    expect(polls.at(-1)).toMatchObject({ yes: 1, no: 0 });
    b.send('kick', { type: 'vote', yes: true }); await pause(300);
    for (const id of [a.sessionId, b.sessionId, c.sessionId]) expect(events.get(id)).toContain('resultado:kicked');
    expect(events.get(c.sessionId)).toContain('expulsado');
    // Carla ya no puede volver a entrar a esa sala con el mismo nombre.
    await expect(client.joinById(a.roomId, { ...options, name: 'Carla' })).rejects.toThrow(/expulsaron/);
    // Otra persona sí.
    const d = await client.joinById(a.roomId, { ...options, name: 'Diego' }); rooms.push(d);
  } finally {
    for (const room of rooms) { room.reconnection.enabled = false; await room.leave().catch(() => undefined); }
    await server.gracefullyShutdown(false);
  }
}, 15000);
