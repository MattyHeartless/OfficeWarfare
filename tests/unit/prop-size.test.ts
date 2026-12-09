import { describe, expect, it } from 'vitest';
import { createMovementState, movePlayer, propHalf, rideMove, playerCollider, ArenaSimulation } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import { towerData } from '@office/game-config/maps';

const wall = { id: 'wall', min: { x: 5, y: 0, z: -10 }, max: { x: 6, y: 3, z: 10 } };
const floor = { id: 'floor', min: { x: -50, y: -1, z: -50 }, max: { x: 50, y: 0, z: 50 } };
const walk = (disguise: { prop: string; yaw: number; frozen: boolean }, yaw = Math.PI / 2) => {
  let state = createMovementState({ x: 0, y: 0, z: 0 });
  for (let i = 0; i < 200; i++) state = movePlayer({ disguise }, 'hunting', state, { ...neutralInput(i, yaw), moveZ: 1 }, [wall, floor], 0);
  return state.position;
};
describe('Los objetos chocan con su tamaño real', () => {
  it('el banco (2.2 m de largo) se detiene con su borde en la pared, no con su centro', () => {
    expect(propHalf('banco', 0).x).toBeCloseTo(1.1);
    expect(walk({ prop: 'banco', yaw: 0, frozen: false }).x).toBeCloseTo(5 - 1.1, 1);
  });
  it('girado de lado, el mismo banco ocupa menos hacia la pared', () => {
    expect(walk({ prop: 'banco', yaw: Math.PI / 2, frozen: false }).x).toBeCloseTo(5 - 0.4, 1);
  });
  it('los demás jugadores chocan con la caja real del objeto', () => {
    const w = new ArenaSimulation('office-tower-props'); const a = w.addPlayer('a', 'Ana');
    a.disguise = { prop: 'banco', yaw: 0, frozen: false }; a.state = createMovementState({ x: 0, y: 0, z: 0 });
    const box = playerCollider(a); expect(box.max.x - box.min.x).toBeCloseTo(2.2); expect(box.max.z - box.min.z).toBeCloseTo(0.8);
  });
  it('en la cabina del ascensor un objeto largo no se sale de las paredes', () => {
    const [x0, z0, x1, z1] = towerData.ascensor.interior as [number, number, number, number];
    const disguise = { prop: 'banco', yaw: 0, frozen: false };
    let state = createMovementState({ x: 13.4, y: 0, z: 0 });
    for (let i = 0; i < 200; i++) state = rideMove({ disguise }, 'hunting', state, { ...neutralInput(i, Math.PI / 2), moveZ: 1 }, 0);
    expect(state.position.x - 1.1).toBeGreaterThanOrEqual(x0 - 1e-6); expect(state.position.x + 1.1).toBeLessThanOrEqual(x1 + 1e-6);
    for (let i = 0; i < 200; i++) state = rideMove({ disguise }, 'hunting', state, { ...neutralInput(i, 0), moveZ: 1 }, 0);
    expect(state.position.z + 0.4).toBeLessThanOrEqual(z1 + 1e-6); expect(-z0).toBeGreaterThan(0);
  });
});
