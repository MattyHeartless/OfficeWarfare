import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { ShotPredictor } from '../../apps/client/src/game/shot-predictor';
const intent = { fire: false, reload: false, aim: false, sprint: false, slot: 2, grenade: false, jug: false, draw: false };
const holder = (change: Record<string, unknown> = {}) => {
  const player = new ArenaSimulation().addPlayer('a', 'Ana');
  return { combat: { ...player.combat, weapon: 'ow-m4' as const, ammo: 30, reserve: 90, state: 'Idle' as const, ...change } };
};
describe('Disparo al instante', () => {
  it('la M4 se muestra desde el primer paso y a la misma cadencia que el servidor', () => {
    const predictor = new ShotPredictor(), own = holder();
    const shots = Array.from({ length: 30 }, () => predictor.next({ ...intent, fire: true }, own, true) ? 1 : 0);
    expect(shots[0]).toBe(1); expect(shots.join('')).toBe('100'.repeat(10));
  });
  it('la pistola dispara una vez por clic', () => {
    const predictor = new ShotPredictor(), own = holder({ weapon: 'ow-2000', ammo: 12 });
    const press = (fire: boolean) => !!predictor.next({ ...intent, slot: 1, fire }, own, true);
    expect(press(true)).toBe(true); for (let i = 0; i < 30; i++) expect(press(true)).toBe(false);
    press(false); expect(press(true)).toBe(true);
  });
  it('no muestra balas que no hay, ni mientras recargas, cambias de arma o el modo no deja', () => {
    const two = new ShotPredictor(), own = holder({ ammo: 2 });
    const shots = Array.from({ length: 12 }, () => two.next({ ...intent, fire: true }, own, true)).filter(Boolean);
    expect(shots).toHaveLength(2); expect(shots[1]?.last).toBe(true);
    const fire = { ...intent, fire: true };
    expect(new ShotPredictor().next(fire, holder({ state: 'Reloading' }), true)).toBeNull();
    expect(new ShotPredictor().next(fire, holder({ alive: false }), true)).toBeNull();
    expect(new ShotPredictor().next(fire, holder(), false)).toBeNull();
    expect(new ShotPredictor().next({ ...fire, slot: 1 }, holder(), true)).toBeNull();
    expect(new ShotPredictor().next({ ...fire, reload: true }, holder({ ammo: 5 }), true)).toBeNull();
    expect(new ShotPredictor().next({ ...fire, sprint: true }, holder(), true)).toBeNull();
  });
  it('lo confirmado no se repite y lo no adivinado sí se muestra', () => {
    const predictor = new ShotPredictor(), own = holder();
    predictor.next({ ...intent, fire: true }, own, true);
    expect(predictor.confirm(1)).toBe(0);
    expect(predictor.confirm(2)).toBe(2);
    // Si el servidor nunca confirma, se olvida y no se come un disparo posterior.
    predictor.next({ ...intent }, own, true); predictor.next({ ...intent }, own, true); predictor.next({ ...intent, fire: true }, own, true);
    for (let i = 0; i < 60; i++) predictor.next(intent, own, true);
    expect(predictor.confirm(1)).toBe(1);
  });
});
