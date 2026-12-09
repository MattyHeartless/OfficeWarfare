import { expect, it } from 'vitest';
import { ArenaSimulation, stepCombat } from '../../packages/simulation/src/index';
import { DamageFeedback } from '../../apps/client/src/game/damage-feedback';
import { combatStateSchema, inputSchema, neutralInput } from '@office/protocol';

it('orienta frente, derecha, espalda e izquierda y cambia con la vista', () => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana'); p.state.position = { x: 0, y: 0, z: 0 };
  for (const [x, z, angle, label] of [[0, 3, 0, 'Daño de frente'], [3, 0, 90, 'Daño desde la derecha'], [0, -3, 180, 'Daño por detrás'], [-3, 0, -90, 'Daño desde la izquierda']] as const) {
    p.combat.lastDamage = { tick: 30, amount: 25, origin: { x, y: 1.6, z } };
    expect(new DamageFeedback().update(p, 30, 1000, 0)).toMatchObject({ angle, label });
  }
  p.combat.lastDamage = { tick: 30, amount: 25, origin: { x: 3, y: 1.6, z: 0 } };
  expect(new DamageFeedback().update(p, 30, 1000, Math.PI / 2)?.angle).toBe(0);
});
it('se desvanece sin reiniciar por cada estado recibido ni depender del avance de la simulación', () => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana'), view = new DamageFeedback();
  p.combat.lastDamage = { tick: 30, amount: 25, origin: { x: 2, y: 1.6, z: -11 } };
  const initial = view.update(p, 30, 1000, 0)!;
  expect(view.update(p, 30, 1600, 0)!.opacity).toBeLessThan(initial.opacity);
  expect(view.update(p, 30, 2300, 0)).toBeNull();
  expect(view.update(p, 30, 2400, 0)).toBeNull();
  p.combat.lastDamage = { ...p.combat.lastDamage, tick: 31 };
  expect(view.update(p, 31, 2500, 0)).not.toBeNull();
  p.combat.lastDamage = null; expect(view.update(p, 32, 2600, 0)).toBeNull();
});
it('descarta daño antiguo al reconectar, no inventa dirección cercana y refleja la intensidad', () => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana');
  const origin = { ...p.state.position };
  p.combat.lastDamage = { tick: 0, amount: 5, origin };
  expect(new DamageFeedback().update(p, 300, 1000, 0)).toBeNull();
  const small = new DamageFeedback().update(p, 0, 1000, 0)!;
  expect(small).toMatchObject({ angle: null, label: 'Daño cercano' });
  p.combat.lastDamage.amount = 100;
  expect(new DamageFeedback().update(p, 0, 1000, 0)!.opacity).toBeGreaterThan(small.opacity);
});
it('solo el daño real dispara el aviso, no la protección de aparición ni entradas inventadas', () => {
  const sim = new ArenaSimulation(), a = sim.addPlayer('a', 'Ana'), b = sim.addPlayer('b', 'Bruno'); a.yaw = Math.PI / 2;
  a.combat.readyTick = 0; b.combat.protectedUntilTick = 100;
  stepCombat(a, { ...neutralInput(0), fire: true }, [a, b], [], 31);
  expect(b.combat.lastDamage).toBeNull();
  expect(inputSchema.safeParse({ ...neutralInput(1), lastDamage: { tick: 1, amount: 25, origin: a.state.position } }).success).toBe(false);
  expect(combatStateSchema.safeParse({ ...b.combat, lastDamage: { tick: 1, amount: -5, origin: a.state.position } }).success).toBe(false);
});
