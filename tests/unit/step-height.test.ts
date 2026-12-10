import { describe, expect, it } from 'vitest';
import { arenaStepHeight, maps } from '@office/game-config/maps';
import { stepMovement } from '../../packages/simulation/src/index';
import { createMovementState } from '../../packages/simulation/src/index';

const box = (id: string, h: number) => ({ id, min: { x: -2, y: 0, z: 1 }, max: { x: 2, y: h, z: 1.5 } });
const floor = { id: 'piso', min: { x: -10, y: -0.2, z: -10 }, max: { x: 10, y: 0, z: 10 } };
function walk(solid: ReturnType<typeof box>, step: number) {
  let s = createMovementState({ x: 0, y: 0, z: 0 });
  for (let i = 0; i < 120; i++) s = stepMovement(s, { moveX: 0, moveZ: 1, yaw: 0, jump: false, sprint: false, crouch: false, aim: false }, [floor, solid], step);
  return s.position.z;
}
describe('Estorbos bajos', () => {
  it('en Todos contra todos se pasa sobre lo de 0.45 m, y un escritorio de 0.75 m sigue siendo pared', () => {
    expect(maps['office-tower'].stepHeight).toBe(arenaStepHeight);
    expect(maps.balneario.stepHeight).toBe(arenaStepHeight);
    expect(maps['office-tower-props'].stepHeight).toBe(0.22);
    expect(walk(box('bajo', 0.45), 0.22)).toBeLessThan(1);
    expect(walk(box('bajo', 0.45), arenaStepHeight)).toBeGreaterThan(2);
    expect(walk(box('escritorio', 0.75), arenaStepHeight)).toBeLessThan(1);
  });
});
