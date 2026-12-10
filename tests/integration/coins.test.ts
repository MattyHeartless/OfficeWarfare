import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { createGameServer } from '../../apps/game-server/src/server';
import { AccountStore } from '../../apps/game-server/src/accounts/store';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { rewardFor, roomConfig, networkConfig } from '@office/game-config';
import { neutralInput } from '@office/protocol';

it('calcula la paga: eliminaciones siempre, terminar y ganar solo si la partida se completó', () => {
  const player = { id: 'a', eliminations: 3, finds: 0, survived: 0, winner: true };
  expect(rewardFor(player, true).total).toBe(100);
  expect(rewardFor(player, false).total).toBe(30);
});

it('el todos contra todos deja un resumen de la partida al terminar', () => {
  const sim = new ArenaSimulation('office-tower', 1, true);
  sim.addPlayer('a', 'A'); sim.addPlayer('b', 'B'); sim.setReady('b', true);
  expect(sim.start('a')).toBe(true);
  const revision = sim.lobby!.ffa!.revision, mapId = sim.map.id as 'office-tower';
  sim.loaded('a', mapId, revision); sim.loaded('b', mapId, revision);
  for (let i = 0; i < 10 * networkConfig.simulationHz && sim.lobby!.phase !== 'playing'; i++) sim.step(new Map());
  sim.players.get('a')!.combat.eliminations = 2;
  sim.lobby!.ffa!.endsTick = sim.tick + 1;
  sim.step(new Map([['a', neutralInput(1)]]));
  expect(sim.matchSummary).toMatchObject({ mode: 'ffa', completed: true });
  expect(sim.matchSummary!.players.find((p) => p.id === 'a')).toMatchObject({ eliminations: 2, winner: true });
});

describe('la sala paga a la cuenta de la cookie', () => {
  const store = new AccountStore(':memory:');
  let server: ReturnType<typeof createGameServer>;
  const port = 2593;
  beforeAll(async () => { server = createGameServer({ accounts: store }); await server.listen(port, '127.0.0.1'); });
  afterAll(async () => { await server.gracefullyShutdown(false); store.close(); });

  it('el invitado no cobra; la cuenta sí, y recibe el aviso', async () => {
    const account = store.signIn('sub', 'Ana'), token = store.createSession(account.id);
    const options = { name: 'Ana', version: networkConfig.protocolVersion, mapId: 'office-tower' as const, mode: 'ffa' as const };
    const room = await new Client(`http://127.0.0.1:${port}`, { headers: { cookie: `ow_session=${token}` } }).joinOrCreate(roomConfig.name, options);
    const paid = new Promise<{ total: number; balance: number }>((resolve) => room.onMessage('reward', resolve));
    room.onMessage('*', () => undefined);
    // Se toma el mismo paquete que usa el servidor para llegar a la sala viva.
    const core = '../../apps/game-server/node_modules/@colyseus/core/build/index.mjs';
    const { matchMaker } = await import(/* @vite-ignore */ core) as { matchMaker: { getLocalRoomById(id: string): unknown } };
    const live = matchMaker.getLocalRoomById(room.roomId) as unknown as { reward(summary: unknown): void };
    live.reward({ mode: 'ffa', completed: true, players: [{ id: room.sessionId, eliminations: 1, finds: 0, survived: 0, winner: true }, { id: 'invitado', eliminations: 9, finds: 0, survived: 0, winner: false }] });
    await expect(paid).resolves.toMatchObject({ total: 80, balance: 80 });
    expect(store.accountFor(token)!.coins).toBe(80);
    await room.leave();
  });
});
