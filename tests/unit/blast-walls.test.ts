import { describe, expect, it } from 'vitest';
import { blastWalls, crossesWall, freeDistance, awayFromWalls, clearance, vertexLimits, clippedPositions } from '../../apps/client/src/game/blast-walls';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } }) as never;
const wall = box(1, 0, -5, 1.2, 3.4, 5), desk = box(-2, 0, -1, -1, 0.8, 1), slab = box(-10, 3.4, -10, 10, 3.6, 10);
const here = { x: 0, y: 0.5, z: 0 };

describe('la explosión no cruza paredes', () => {
  const walls = blastWalls(here, [wall, desk, slab], 6);

  it('frenan paredes y losas, no los muebles bajos', () => {
    expect(walls).toHaveLength(2);
    expect(freeDistance(here, { x: 1, y: 0, z: 0 }, walls, 5)).toBeCloseTo(0.95);
    expect(freeDistance(here, { x: -1, y: 0, z: 0 }, walls, 5)).toBe(5);
    expect(freeDistance(here, { x: 0, y: 1, z: 0 }, walls, 5)).toBeCloseTo(2.85);
    expect(crossesWall(here, { x: 2, y: 0.5, z: 0 }, walls)).toBe(true);
    expect(clearance(here, walls, 5)).toBeCloseTo(0.95);
    expect(awayFromWalls({ x: 0.9, y: 0.5, z: 0 }, walls, 0.5).x).toBeLessThan(0.6);
  });

  it('la onda crece libre de un lado y se detiene en la pared del otro', () => {
    const unit = [1, 0, 0, -1, 0, 0], limits = vertexLimits(here, unit, walls, 3, true);
    const shape = clippedPositions(unit, limits, 3, true, new Float32Array(6));
    expect(shape[0]).toBeCloseTo(0.95);
    expect(shape[3]).toBeCloseTo(-3);
  });
});
