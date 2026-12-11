import { expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { networkConfig, roomConfig } from '@office/game-config';
import { listRooms, toRoomInfo } from '../../apps/game-server/src/rooms';
import { createGameServer } from '../../apps/game-server/src/server';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** La sala publica su estado dos veces por segundo: se espera a que la lista lo refleje. */
async function until<T>(read: () => Promise<T>, ok: (value: T) => boolean): Promise<T> {
  for (let i = 0; i < 20; i++) { const value = await read(); if (ok(value)) return value; await pause(150); }
  return read();
}

it('da forma a lo que publica una sala y marca si se puede entrar', () => {
  const base = { roomId: 'x', clients: 2, maxClients: 8, metadata: { name: 'Los de contabilidad', host: 'Ana', mode: 'ffa', mapId: 'office-tower', phase: 'lobby' } };
  expect(toRoomInfo(base)).toMatchObject({ id: 'x', name: 'Los de contabilidad', players: 2, max: 8, joinable: true });
  expect(toRoomInfo({ ...base, clients: 8 })?.joinable).toBe(false);
  expect(toRoomInfo({ ...base, locked: true })?.joinable).toBe(false);
  expect(toRoomInfo({ ...base, metadata: { ...base.metadata, phase: 'playing' } })?.joinable).toBe(true);
  expect(toRoomInfo({ ...base, metadata: { ...base.metadata, mode: 'prop-hunt', phase: 'playing' } })?.joinable).toBe(true);
  expect(toRoomInfo({ ...base, metadata: { ...base.metadata, mapId: 'no-existe' } })).toBeNull();
});

it('lista las salas con su nombre, deja unirse a una elegida y marca la que ya empezó', async () => {
  const server = createGameServer({}); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const client = new Client(`ws://127.0.0.1:${address.port}`), rooms: Room[] = [];
  const options = { version: networkConfig.protocolVersion, mode: 'ffa', mapId: 'office-tower' };
  try {
    const a = await client.create(roomConfig.name, { ...options, name: 'Ana', roomName: 'Los de contabilidad' }); rooms.push(a);
    const b = await client.create(roomConfig.name, { ...options, name: 'Bruno' }); rooms.push(b);
    for (const room of rooms) { room.onMessage('snapshot', () => undefined); room.onMessage('notice', () => undefined); }
    const list = await until(listRooms, (rows) => rows.length === 2 && rows.every((row) => row.host !== ''));
    expect(list.map((row) => row.name).sort()).toEqual(['Los de contabilidad', 'Sala de Bruno']);
    const mine = list.find((row) => row.id === a.roomId)!;
    expect(mine).toMatchObject({ host: 'Ana', players: 1, max: networkConfig.defaultPlayers, joinable: true, phase: 'lobby' });
    // Elegir una sala concreta: entra a esa, no a otra.
    const c = await client.joinById(a.roomId, { ...options, name: 'Carla' }); rooms.push(c); c.onMessage('snapshot', () => undefined); c.onMessage('notice', () => undefined);
    const after = await until(listRooms, (rows) => rows.find((row) => row.id === a.roomId)?.players === 2);
    expect(after.find((row) => row.id === a.roomId)?.players).toBe(2);
    expect(after.find((row) => row.id === b.roomId)?.players).toBe(1);
    // Un nombre de sala con símbolos no se acepta.
    await expect(client.create(roomConfig.name, { ...options, name: 'Dani', roomName: '<script>' })).rejects.toThrow();
    // Quien creó la sala cambia el cupo.
    a.send('lobby', { type: 'max-players', maxPlayers: 32 });
    const bigger = await until(listRooms, (rows) => rows.find((row) => row.id === a.roomId)?.max === 32);
    expect(bigger.find((row) => row.id === a.roomId)?.max).toBe(32);
    // Con la partida en marcha todavía se puede entrar.
    c.send('lobby', { type: 'ready', ready: true }); await pause(200); a.send('lobby', { type: 'start' });
    const started = await until(listRooms, (rows) => rows.find((row) => row.id === a.roomId)?.phase !== 'lobby');
    expect(started.find((row) => row.id === a.roomId)).toMatchObject({ joinable: true });
    const late = await client.joinById(a.roomId, { ...options, name: 'Dani' }); rooms.push(late); late.onMessage('snapshot', () => undefined); late.onMessage('notice', () => undefined);
    const joined = await until(listRooms, (rows) => rows.find((row) => row.id === a.roomId)?.players === 3);
    expect(joined.find((row) => row.id === a.roomId)?.players).toBe(3);
  } finally {
    for (const r of rooms) { r.reconnection.enabled = false; if (r.connection.isOpen) await r.leave(); }
    await server.gracefullyShutdown(false);
  }
}, 20000);
