import { expect, it } from 'vitest';
import { ArenaSimulation, stepCombat } from '../../packages/simulation/src/index';
import { PropHunt } from '../../packages/simulation/src/prop-hunt';
import { networkConfig, weaponStats } from '@office/game-config';
import { neutralInput } from '@office/protocol';

it.each(['ow-2000', 'ow-m4'] as const)('recarga %s vacío sin R ni nuevas entradas, una sola vez y con su duración', id => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana'), w = weaponStats[id];
  Object.assign(p.combat, { weapon: id, ammo: 0, reserve: 5, readyTick: 10 });
  stepCombat(p, undefined, [p], [], 9); expect(p.combat.reloads).toBe(0);
  stepCombat(p, undefined, [p], [], 10);
  const end = 10 + Math.ceil(w.reloadEmptySeconds * networkConfig.simulationHz);
  expect(p.combat).toMatchObject({ state: 'Reloading', reloads: 1, readyTick: end, ammo: 0 });
  stepCombat(p, { ...neutralInput(0), reload: true, slot: id === 'ow-m4' ? 2 : 1 }, [p], [], end - 1);
  expect(p.combat.readyTick).toBe(end); expect(p.combat.reloads).toBe(1);
  stepCombat(p, undefined, [p], [], end);
  expect(p.combat).toMatchObject({ ammo: 5, reserve: 0, reloads: 1 });
});
it('no inicia recarga sin reserva, muerto o desconectado', () => {
  for (const kind of ['empty', 'dead', 'offline']) {
    const p = new ArenaSimulation().addPlayer('a', 'Ana'); p.combat.ammo = 0; p.combat.readyTick = 0;
    if (kind === 'empty') p.combat.reserve = 0;
    if (kind === 'dead') p.combat.alive = false;
    if (kind === 'offline') p.connected = false;
    stepCombat(p, neutralInput(0), [p], [], 1);
    expect(p.combat.reloads).toBe(0); expect(p.combat.ammo).toBe(0);
  }
});
it('en Prop Hunt solo recarga al cazador durante la cacería y conserva la reserva del modo', () => {
  const hunt = new PropHunt(7), p = new ArenaSimulation().addPlayer('a', 'Ana');
  p.combat.ammo = 0; p.combat.readyTick = 0; p.role = 'hidden'; hunt.state.phase = 'hunting';
  stepCombat(p, undefined, [p], [], 1, hunt); expect(p.combat.reloads).toBe(0);
  p.role = 'hunter'; hunt.state.phase = 'hiding';
  stepCombat(p, undefined, [p], [], 2, hunt); expect(p.combat.reloads).toBe(0);
  hunt.state.phase = 'hunting'; const reserve = p.combat.reserve;
  stepCombat(p, undefined, [p], [], 3, hunt); expect(p.combat.reloads).toBe(1);
  stepCombat(p, undefined, [p], [], p.combat.readyTick, hunt);
  expect(p.combat.ammo).toBe(12); expect(p.combat.reserve).toBe(reserve);
});
it.each(['ow-2000', 'ow-m4'] as const)('al mantener el gatillo tras recargar, %s respeta su tipo de disparo', id => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana');
  Object.assign(p.combat, { weapon: id, ammo: 0, readyTick: 0, fireHeld: true });
  const fire = { ...neutralInput(0), fire: true, slot: id === 'ow-m4' ? 2 as const : 1 as const };
  stepCombat(p, fire, [p], [], 1);
  const end = p.combat.readyTick; stepCombat(p, fire, [p], [], end);
  expect(p.combat.shots).toBe(id === 'ow-m4' ? 1 : 0);
});
