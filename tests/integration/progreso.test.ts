import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@colyseus/sdk';
import { createGameServer } from '../../apps/game-server/src/server';
import { createAccountApi } from '../../apps/game-server/src/accounts/api';
import { AccountStore } from '../../apps/game-server/src/accounts/store';
import type { ArenaSimulation } from '../../packages/simulation/src/index';
import { rewardConfig, roomConfig, networkConfig } from '@office/game-config';
import { defaultCharacterLook } from '@office/game-config/characters';

/** El recorrido entero por la sala y la API reales: comprar, ganar en la Tanda, equiparse, jugar, cobrar y que todo siga ahí. */
describe('progreso de la cuenta de principio a fin', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ow-')), path = join(folder, 'cuentas.db'), port = 2594;
  let store = new AccountStore(path);
  const game = createGameServer({ accounts: store });
  const api = createAccountApi({ store, googleClientId: null, keys: async () => [] as never });
  let base = '';
  beforeAll(async () => {
    await game.listen(port, '127.0.0.1');
    await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(api.address() as { port: number }).port}`;
  });
  afterAll(async () => { api.close(); await game.gracefullyShutdown(false); store.close(); rmSync(folder, { recursive: true, force: true }); });

  const until = async (done: () => boolean) => { for (let i = 0; i < 400 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 25)); expect(done()).toBe(true); };

  it('lo comprado y ganado se usa en la sala, la partida paga y queda guardado', async () => {
    const account = store.signIn('sub', 'Ana'), token = store.createSession(account.id);
    store.addCoins(account.id, 2000, 'prueba');
    const call = (url: string, method: string, body?: unknown) => fetch(base + url, { method, headers: { origin: base, 'content-type': 'application/json', cookie: `ow_session=${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
    for (const item of ['ow-m4', 'ow-teclado', 'cabeza:queso']) expect((await call('/api/shop/buy', 'POST', { item })).status).toBe(200);
    // Un arma ganada en la Tanda (el sorteo real es al azar, así que aquí se entrega una fija por la misma puerta).
    expect(store.spin(account.id, { item: 'ow-rayo' }, 100, 50)).toMatchObject({ ok: true });
    const tanda = await (await call('/api/tanda', 'POST', {})).json() as { prize: { kind: string }; account: { coins: number } };
    expect(tanda.prize.kind).toBeTruthy();
    // El godín guardado conserva la pieza comprada.
    await call('/api/profile', 'PUT', { godines: [{ name: 'Ana', look: { ...defaultCharacterLook, cabeza: 'queso' } }] });
    const before = store.accountFor(token)!.coins, bought = store.purchases(account.id);

    const options = { name: 'Ana', version: networkConfig.protocolVersion, mapId: 'office-tower' as const, mode: 'ffa' as const };
    const ana = await new Client(`http://127.0.0.1:${port}`, { headers: { cookie: `ow_session=${token}` } })
      .joinOrCreate(roomConfig.name, { ...options, appearance: { ...defaultCharacterLook, cabeza: 'queso', torso: 'supergodin' } });
    const guest = await new Client(`http://127.0.0.1:${port}`).joinOrCreate(roomConfig.name, { ...options, name: 'Beto' });
    let reward: { total: number; balance: number } | undefined, guestPaid = false;
    ana.onMessage('reward', (message: { total: number; balance: number }) => { reward = message; });
    guest.onMessage('reward', () => { guestPaid = true; });
    for (const room of [ana, guest]) room.onMessage('*', () => undefined);
    const core = '../../apps/game-server/node_modules/@colyseus/core/build/index.mjs';
    const { matchMaker } = await import(/* @vite-ignore */ core) as { matchMaker: { getLocalRoomById(id: string): unknown } };
    const sim = (matchMaker.getLocalRoomById(ana.roomId) as { simulation: ArenaSimulation }).simulation;
    await until(() => sim.players.size === 2);
    const player = sim.players.get(ana.sessionId)!;
    expect(player.owned).toEqual(expect.arrayContaining(['ow-2000', 'ow-m4', 'ow-rayo', 'ow-teclado']));
    // Piezas: la comprada entra; la que no tiene vuelve a la básica.
    expect(player.appearance).toMatchObject({ cabeza: 'queso', torso: 'camisa' });
    expect(sim.players.get(guest.sessionId)!.owned).toBeUndefined();

    ana.send('lobby', { type: 'loadout', weapons: ['ow-m4', 'ow-rayo', 'ow-teclado'] });
    await until(() => player.loadout?.join() === 'ow-m4,ow-rayo,ow-teclado');
    guest.send('lobby', { type: 'ready', ready: true });
    await until(() => sim.lobby!.ready.includes(guest.sessionId));
    ana.send('lobby', { type: 'start' });
    await until(() => sim.lobby!.phase === 'loading');
    for (const room of [ana, guest]) room.send('lobby', { type: 'loaded', mapId: 'office-tower', revision: sim.lobby!.ffa!.revision });
    await until(() => sim.lobby!.phase === 'playing');
    // Aparece con el equipo elegido, no con la pistola.
    await until(() => sim.players.get(ana.sessionId)!.combat.weapon === 'ow-m4');

    sim.players.get(ana.sessionId)!.combat.eliminations = 3;
    sim.lobby!.ffa!.endsTick = sim.tick + 2;
    await until(() => !!reward);
    const expected = 3 * rewardConfig.elimination + rewardConfig.finish + rewardConfig.win;
    expect(reward).toMatchObject({ total: expected, balance: before + expected });
    expect(guestPaid).toBe(false);
    await ana.leave(); await guest.leave();

    // "Reiniciar el servidor": se vuelve a abrir la base y todo sigue en la cuenta.
    const reopened = new AccountStore(path);
    expect(reopened.accountFor(token)!.coins).toBe(before + expected);
    expect(reopened.purchases(account.id).sort()).toEqual([...bought].sort());
    expect(reopened.profile(account.id).characters[0]!.look).toMatchObject({ cabeza: 'queso' });
    reopened.close();
  }, 40_000);
});
