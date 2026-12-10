import { describe, expect, it } from 'vitest';
import { Footsteps, surfaceAt } from '../../apps/client/src/game/footsteps';
import { wallsBetween } from '../../apps/client/src/game/sound-occlusion';
import { shotMix } from '../../apps/client/src/game/combat-audio';

/** Cuenta las pisadas de alguien que avanza en línea recta durante `seconds`. */
function steps(speed: number, seconds = 3, grounded = true, crouched = false) {
  const feet = new Footsteps(), heard: string[] = [];
  for (let i = 0; i <= seconds * 60; i++) { const gait = feet.update('a', { x: speed * i / 60, y: 0, z: 0 }, grounded, crouched, i / 60); if (gait) heard.push(gait); }
  return heard;
}

describe('pisadas', () => {
  it('suenan al ritmo del paso: quieto o en el aire no hay ruido', () => {
    expect(steps(0)).toHaveLength(0);
    expect(steps(4.5, 3, false)).toHaveLength(0);
    expect(steps(4.5).length).toBeGreaterThanOrEqual(5);
    expect(steps(7).at(-1)).toBe('run');
    expect(steps(2.5, 3, true, true).at(-1)).toBe('crouch');
  });

  it('con la distancia bajan hasta no oírse, y los muros cuentan', () => {
    const ear = { x: 0, y: 1.6, z: 0 }, at = (x: number) => shotMix({ x, y: 1, z: 0 }, ear, 0, false, 2.5, 20).gain;
    expect(at(3)).toBeGreaterThan(at(10));
    expect(at(25)).toBe(0);
    const wall = (x: number) => ({ min: { x, y: 0, z: -2 }, max: { x: x + 0.2, y: 3, z: 2 } });
    expect(wallsBetween(ear, { x: 8, y: 1, z: 0 }, [wall(2), wall(5)] as never)).toBe(2);
  });

  it('distingue la alfombra por piso', () => {
    expect(surfaceAt('office-tower', { x: 0, y: 7.2, z: 0 })).toBe('alfombra');
    expect(surfaceAt('office-tower', { x: 0, y: 3.6, z: 0 })).toBe('paso');
    expect(surfaceAt('office-tower', { x: 0, y: 18, z: 0 })).toBe('alfombra');
    expect(surfaceAt('office-tower', { x: 0, y: 18, z: 5 })).toBe('paso');
  });
});
