import { describe, expect, it } from 'vitest';
import { ArenaSimulation, createMovementState } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import { towerData } from '@office/game-config/maps';

describe('Moverse dentro del ascensor', () => {
  it('se camina dentro de la cabina mientras sube, sin salir de ella y sin saltar', () => {
    const w = new ArenaSimulation('office-tower'); const a = w.addPlayer('a', 'Ana'); w.tick = 40;
    a.state = createMovementState({ x: 13.4, y: 0, z: 0 });
    w.step(new Map([['a', { ...neutralInput(1, 0), liftFloor: 3 }]]));
    for (let i = 0; i < 40; i++) w.step(new Map([['a', neutralInput(2 + i, 0)]]));
    const lift = w.environment.state.lift; expect(lift.target).toBe(3); expect(lift.riders).toContain('a');
    const before = { ...a.state.position };
    for (let i = 0; i < 30; i++) w.step(new Map([['a', { ...neutralInput(50 + i, 0), moveZ: 1, jump: true }]]));
    expect(a.state.position.z).toBeGreaterThan(before.z + 0.5);
    expect(a.state.position.y).toBeCloseTo(w.environment.state.lift.y, 5);
    // contra la pared de la cabina se queda dentro
    for (let i = 0; i < 120; i++) w.step(new Map([['a', { ...neutralInput(100 + i, 0), moveZ: 1 }]]));
    const [x0, , x1, z1] = towerData.ascensor.interior as [number, number, number, number];
    expect(a.state.position.z).toBeLessThanOrEqual(z1); expect(a.state.position.x).toBeGreaterThan(x0); expect(a.state.position.x).toBeLessThan(x1);
  });
});
