import { describe, expect, it } from 'vitest';
import { AccountStore } from '../../apps/game-server/src/accounts/store';
import { freePieces, itemPrice, restrictLook, rollTanda, tandaOdds, tandaTable } from '@office/game-config/shop';
import { defaultCharacterLook } from '@office/game-config/characters';

describe('La Tanda y las piezas', () => {
  it('las probabilidades suman 100 y el sorteo cae en cada tipo', () => {
    expect(tandaOdds.reduce((sum, odd) => sum + odd.percent, 0)).toBe(100);
    expect(rollTanda(() => 0).kind).toBe('nada');
    const last = rollTanda(() => 0.999);
    expect(last.kind).toBe('legendaria');
    expect(itemPrice(last.item!)).toBe(600);
  });

  it('la lista de ítems cuadra con las probabilidades y trae los paquetes de clips', () => {
    const table = tandaTable((id) => id);
    for (const group of table) expect(group.items.reduce((sum, item) => sum + item.percent, 0)).toBeCloseTo(group.percent);
    expect(table.find((g) => g.kind === 'clips')!.items.map((item) => item.name)).toEqual(['10 clips', '50 clips', '100 clips', '500 clips', '1000 clips']);
  });

  it('el primer tiro es gratis, luego cobra, y lo repetido devuelve clips', () => {
    const store = new AccountStore(':memory:');
    const account = store.signIn('sub', 'Ana'), token = store.createSession(account.id);
    expect(store.spin(account.id, { item: 'ow-m4' }, 100, 50)).toMatchObject({ ok: true, free: true, duplicate: false });
    expect(store.spin(account.id, {}, 100, 50)).toEqual({ ok: false });
    store.addCoins(account.id, 200, 'prueba');
    expect(store.spin(account.id, { item: 'ow-m4' }, 100, 50)).toMatchObject({ ok: true, free: false, duplicate: true });
    expect(store.accountFor(token)!.coins).toBe(150);
    expect(store.spin(account.id, { clips: 250 }, 100, 50)).toMatchObject({ ok: true });
    expect(store.accountFor(token)!.coins).toBe(300);
    store.close();
  });

  it('un godín con piezas que no son suyas vuelve a las básicas', () => {
    expect(restrictLook(defaultCharacterLook, []).cabeza).toBe(freePieces.cabeza[0]);
    expect(restrictLook(defaultCharacterLook, ['cabeza:queso']).cabeza).toBe('queso');
  });
});
