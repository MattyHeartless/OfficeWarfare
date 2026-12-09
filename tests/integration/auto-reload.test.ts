import { expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { arenaSnapshotSchema, neutralInput } from '@office/protocol';
import type { ArenaSnapshot } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
import { createGameServer } from '../../apps/game-server/src/server';

it('el servidor recarga el rifle vacío sin recibir una intención de recarga', async () => {
  const server = createGameServer({ lobby: false }); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const r = await new Client(`ws://127.0.0.1:${address.port}`).create(roomConfig.name, { version: networkConfig.protocolVersion, name: 'Prueba' });
  let timer: ReturnType<typeof setInterval> | undefined;
  const wait = (predicate: (s: ArenaSnapshot) => boolean) => new Promise<ArenaSnapshot>((resolve, reject) => {
    const timeout = setTimeout(() => { off(); reject(new Error('No llegó la recarga oficial.')); }, 8000);
    const off = r.onMessage('snapshot', (raw: unknown) => { const s = arenaSnapshotSchema.parse(raw); if (predicate(s)) { clearTimeout(timeout); off(); resolve(s); } });
  });
  try {
    let sequence = 0;
    timer = setInterval(() => r.send('input', { ...neutralInput(sequence++), slot: 2, fire: true }), 1000 / 30);
    const loading = await wait(s => s.players[0]?.combat.state === 'Reloading'); clearInterval(timer);
    r.send('input', { ...neutralInput(sequence++), slot: 2 });
    expect(loading.players[0]!.combat).toMatchObject({ weapon: 'ow-m4', ammo: 0, reloads: 1, shots: 30 });
    const loaded = await wait(s => s.players[0]?.combat.ammo === 30);
    expect(loaded.players[0]!.combat).toMatchObject({ reserve: 90, reloads: 1, shots: 30 });
    expect(loaded.tick).toBeGreaterThanOrEqual(loading.players[0]!.combat.readyTick);
  } finally { clearInterval(timer); await r.leave(); await server.gracefullyShutdown(false); }
}, 12000);
