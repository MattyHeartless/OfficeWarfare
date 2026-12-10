import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AccountStore } from '../../apps/game-server/src/accounts/store';
import { createAccountApi } from '../../apps/game-server/src/accounts/api';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { cleanLoadout, weaponSlots } from '@office/game-config';
import { neutralInput } from '@office/protocol';

describe('Tesorería', () => {
  const store = new AccountStore(':memory:');
  const server = createAccountApi({ store, googleClientId: null, keys: async () => [] as never });
  let base = '';
  beforeAll(async () => { await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve)); base = `http://127.0.0.1:${(server.address() as { port: number }).port}`; });
  afterAll(() => { server.close(); store.close(); });
  const buy = (token: string, item: string) => fetch(`${base}/api/shop/buy`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json', cookie: `ow_session=${token}` }, body: JSON.stringify({ item, price: 0 }) });

  it('cobra el precio del servidor una sola vez y no vende sin clips', async () => {
    const account = store.signIn('sub', 'Ana'), token = store.createSession(account.id);
    expect((await buy('nadie', 'ow-m4')).status).toBe(401);
    expect((await buy(token, 'ow-m4')).status).toBe(409);
    store.addCoins(account.id, 350, 'prueba');
    expect((await buy(token, 'ow-2000')).status).toBe(404);
    const bought = await (await buy(token, 'ow-m4')).json() as { account: { coins: number; weapons: string[] } };
    expect(bought.account).toMatchObject({ coins: 50, weapons: ['ow-m4'] });
    expect((await buy(token, 'ow-m4')).status).toBe(200);
    expect(store.accountFor(token)!.coins).toBe(50);
  });

  it('un arma sin comprar no se puede sacar', () => {
    const sim = new ArenaSimulation('corporate-floor-practice');
    const player = sim.addPlayer('a', 'A');
    const slot = weaponSlots.indexOf('ow-m4') + 1;
    player.owned = ['ow-2000'];
    sim.step(new Map([['a', { ...neutralInput(1), slot }]]));
    expect(player.combat.weapon).toBe('ow-2000');
    player.owned = ['ow-2000', 'ow-m4'];
    sim.step(new Map([['a', { ...neutralInput(2), slot }]]));
    expect(player.combat.weapon).toBe('ow-m4');
  });

  it('el equipo de la sala: máximo 2 de rango y 1 de golpe, solo de lo que tienes, y se usa al jugar', () => {
    const sim = new ArenaSimulation('office-tower', 1, true);
    const player = sim.addPlayer('a', 'A');
    sim.setOwned('a', ['ow-2000', 'ow-m4', 'ow-teclado']);
    sim.setLoadout('a', ['ow-rayo', 'ow-m4', 'ow-teclado']);
    expect(player.loadout).toEqual(['ow-m4', 'ow-teclado']);
    expect(cleanLoadout(['ow-2000', 'ow-m4', 'ow-rayo'], weaponSlots)).toEqual(['ow-2000', 'ow-m4']);
    expect(cleanLoadout([], ['ow-2000'])).toEqual(['ow-2000']);
    const practice = new ArenaSimulation('corporate-floor-practice');
    const solo = practice.addPlayer('b', 'B');
    solo.loadout = ['ow-m4'];
    practice.step(new Map([['b', neutralInput(1)]]));
    expect(solo.combat.weapon).toBe('ow-m4');
  });
});
