import { describe, expect, it } from 'vitest';
import { ArenaSimulation, createMovementState } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import { towerData } from '@office/game-config/maps';
import { doorPlane } from '@office/game-config/door-swing';

const index = towerData.puertas.findIndex(d => d.nombre === 'Puerta_P1_Escalera'); // plano x = 10, centro en z = 2.8, gira hacia +x
function world() {
  const w = new ArenaSimulation('office-tower'); const a = w.addPlayer('a', 'Ana'), b = w.addPlayer('b', 'Bruno');
  a.state = createMovementState({ x: -20, y: 0, z: 0 }); b.state = createMovementState({ x: -25, y: 0, z: 0 }); w.tick = 40;
  return { w, a, b };
}
const open = (w: ArenaSimulation, id: string, x: number, yaw: number) => {
  const p = w.players.get(id)!; p.state = createMovementState({ x, y: 0, z: 2.8 });
  w.step(new Map([[id, { ...neutralInput(w.tick, yaw), interact: true }]]));
  return w.environment.state.doors[index]!;
};
describe('Puertas que se alejan de quien las empuja', () => {
  it('el plano de la puerta sale de sus datos', () => {
    expect(doorPlane(towerData.puertas[index]!)).toMatchObject({ axis: 'x', plane: 10, swing: 1 });
    expect(doorPlane(towerData.puertas.find(d => d.nombre === 'Ascensor_P1')!)).toBeNull();
  });
  it('desde el lado oeste gira hacia el este (como su animación) y desde el este, al revés', () => {
    const west = world(); const d1 = open(west.w, 'a', 9, Math.PI / 2);
    expect(d1.open).toBe(true); expect(d1.side).toBe(1);
    const east = world(); const d2 = open(east.w, 'a', 11, -Math.PI / 2);
    expect(d2.open).toBe(true); expect(d2.side).toBe(-1);
  });
  it('si hay alguien parado donde giraría, la abre hacia el otro lado; si hay alguien en los dos, no abre', () => {
    const one = world(); one.b.state = createMovementState({ x: 10.6, y: 0, z: 2.8 });
    expect(open(one.w, 'a', 9, Math.PI / 2).side).toBe(-1);
    const both = world(); const c = both.w.addPlayer('c', 'Carla');
    both.b.state = createMovementState({ x: 10.6, y: 0, z: 2.8 }); c.state = createMovementState({ x: 9.4, y: 0, z: 2.6 });
    // 'a' empuja desde un lado; 'b' y 'c' ocupan los dos lados de giro (a queda fuera de ambos)
    const p = both.w.players.get('a')!; p.state = createMovementState({ x: 8.6, y: 0, z: 2.8 });
    both.w.step(new Map([['a', { ...neutralInput(both.w.tick, Math.PI / 2), interact: true }]]));
    expect(both.w.environment.state.doors[index]!.open).toBe(false);
  });
});
