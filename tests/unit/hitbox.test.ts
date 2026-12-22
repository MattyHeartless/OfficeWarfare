import { describe, expect, it } from 'vitest';
import { rayPlayer } from '../../packages/simulation/src/hunt-rules';
import { rayHeli } from '../../packages/simulation/src/helicopter';
import type { ArenaPlayer } from '../../packages/protocol/src';
import { maps } from '../../packages/game-config/src/maps';

const person = (yaw: number, crouched: boolean) => ({ id: 'a', yaw, state: { position: { x: 0, y: 0, z: 0 }, crouched } }) as unknown as ArenaPlayer;
/** Disparo recto hacia +z desde 10 m, a la altura `y` y corrido `x`. */
const shot = (target: ArenaPlayer, x: number, y: number) => rayPlayer({ x, y, z: -10 }, { x: 0, y: 0, z: 1 }, target, 50) !== null;

describe('cuerpo de las personas', () => {
  it('de pie: cabeza angosta, torso más ancho y nada a los lados ni encima', () => {
    const p = person(0, false);
    expect([shot(p, 0, 1.75), shot(p, 0, 1.2), shot(p, 0, 0.4), shot(p, 0.25, 1.2)]).toEqual([true, true, true, true]);
    expect([shot(p, 0.25, 1.75), shot(p, 0.25, 0.4), shot(p, 0.32, 1.2), shot(p, 0, 1.9)]).toEqual([false, false, false, false]);
  });
  it('agachado: la cabeza queda adelante y más baja', () => {
    const p = person(Math.PI / 2, true);
    // De lado (mira hacia +x): la cabeza está en x = 0.26.
    expect(shot(p, 0.26, 1.2)).toBe(true);
    expect([shot(p, -0.1, 1.2), shot(p, 0, 1.5)]).toEqual([false, false]);
  });
});

describe('fuselaje del helicóptero', () => {
  const heli = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  const side = (z: number, y: number, pitch = 0) => rayHeli({ ...heli, pitch }, { x: -20, y, z }, { x: 1, y: 0, z: 0 }, 50) !== null;
  it('no cuenta el aire sobre la cola ni bajo la panza', () => {
    expect([side(-7, 2.4), side(2, 2), side(-9, 4)]).toEqual([true, true, true]);
    expect([side(-7, 1), side(-7, 3.4), side(2.5, 0.4)]).toEqual([false, false, false]);
  });
  it('se inclina junto con el morro', () => {
    expect(side(-8, 6, 0)).toBe(false);
    expect(side(-8, 5.9, 0.4)).toBe(true);
  });
});

describe('paredes que dejan pasar las balas', () => {
  it('cercas, barandales y sombrillas sí; paredes no', () => {
    const open = (id: 'vecindario' | 'balneario') => maps[id].solids.filter((s) => s.shootThrough);
    expect(open('vecindario').length).toBeGreaterThan(10);
    expect(open('balneario').length).toBeGreaterThan(2);
    for (const s of [...open('vecindario'), ...open('balneario')]) {
      const parasol = s.max.x - s.min.x > 1.9 && s.max.z - s.min.z > 1.9;
      expect(parasol || Math.min(s.max.x - s.min.x, s.max.z - s.min.z) <= 0.155).toBe(true);
    }
  });
});
