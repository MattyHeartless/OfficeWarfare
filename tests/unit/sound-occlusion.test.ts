import { describe, expect, it } from 'vitest';
import { occlusion } from '../../apps/client/src/game/sound-occlusion';
import { shapeSound, shotMix } from '../../apps/client/src/game/combat-audio';
const wall = { id: 'wall', min: { x: 4, y: 0, z: -5 }, max: { x: 4.2, y: 3, z: 5 } };
describe('Sonido del mundo', () => {
  it('un muro en medio bloquea y sin muro no', () => {
    expect(occlusion({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [wall])).toBeCloseTo(1);
    expect(occlusion({ x: 0, y: 1.6, z: 0 }, { x: 3, y: 1.6, z: 0 }, [wall])).toBe(0);
    expect(occlusion({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [])).toBe(0);
  });
  it('la propia puerta, pegada a la fuente, no cuenta como muro', () => {
    const door = { id: 'door', min: { x: 7.9, y: 0, z: -1 }, max: { x: 8.1, y: 2.2, z: 1 } };
    expect(occlusion({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [door])).toBe(0);
  });
  it('baja con la distancia, se corta al máximo y se pana según el lado', () => {
    const near = shotMix({ x: 3, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18), far = shotMix({ x: 12, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18);
    expect(near.gain).toBeGreaterThan(far.gain); expect(near.pan).toBeGreaterThan(0.9);
    expect(shotMix({ x: 20, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18).gain).toBe(0);
    expect(shotMix({ x: -5, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18).pan).toBeLessThan(-0.9);
  });
  it('un piso tapa más que una pared, un mueble poco y una persona nada', () => {
    const ear = { x: 0, y: 1.6, z: 0 }, far = { x: 8, y: 1.6, z: 0 };
    const floor = { id: 'floor', min: { x: -5, y: 3, z: -5 }, max: { x: 5, y: 3.2, z: 5 } };
    const desk = { id: 'desk', min: { x: 4, y: 0, z: -3 }, max: { x: 5, y: 1.7, z: 3 } };
    const person = { id: 'person', min: { x: 4, y: 0, z: -0.3 }, max: { x: 4.6, y: 1.8, z: 0.3 } };
    expect(occlusion(ear, { x: 0, y: 5, z: 0 }, [floor])).toBeCloseTo(1.5);
    expect(occlusion(ear, far, [desk])).toBeCloseTo(0.3);
    expect(occlusion(ear, far, [person])).toBe(0);
    expect(occlusion(ear, far, [wall, { ...wall, id: 'b', min: { ...wall.min, x: 4.2 }, max: { ...wall.max, x: 4.4 } }])).toBeCloseTo(1);
    expect(occlusion(ear, far, [wall, { ...wall, id: 'c', min: { ...wall.min, x: 6 }, max: { ...wall.max, x: 6.2 } }])).toBeCloseTo(2);
  });
  it('junto a una esquina el sonido se cuela y llega menos tapado', () => {
    const edge = { id: 'edge', min: { x: 4, y: 0, z: -5 }, max: { x: 4.2, y: 3, z: 0.4 } };
    const value = occlusion({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [edge]);
    expect(value).toBeGreaterThan(0); expect(value).toBeLessThan(1);
  });
  it('lejos, detrás o tras una pared suena más opaco; de lejos queda más eco', () => {
    const ear = { x: 0, y: 1.6, z: 0 };
    const at = (z: number, walls = 0) => shapeSound(shotMix({ x: 0, y: 1.6, z }, ear, 0, false, 2, 40), { x: 0, y: 1.6, z }, ear, 0, walls);
    expect(at(30).cutoff).toBeLessThan(at(5).cutoff);
    expect(at(30).echo).toBeGreaterThan(at(5).echo);
    expect(at(-5).cutoff).toBeLessThan(at(5).cutoff);
    expect(at(5, 1).gain).toBeCloseTo(at(5).gain * 0.42);
    expect(at(5, 1).cutoff).toBeLessThan(1500);
    expect(at(5, 2).cutoff).toBeLessThan(at(5, 1).cutoff);
  });
});

import { aimPoint } from '../../apps/client/src/game/impact';
it('la línea de la mira acaba en el primer sólido o en el alcance', () => {
  const eye = { x: 0, y: 1.6, z: 0 }, forward = { x: 1, y: 0, z: 0 };
  expect(aimPoint(eye, forward, 80, [wall]).x).toBeCloseTo(4);
  expect(aimPoint(eye, forward, 80, []).x).toBeCloseTo(80);
});

import { tracerEnd } from '../../apps/client/src/game/impact';
it('la bala de otro va al impacto, salvo que de cerca salga chueca o hacia atrás', () => {
  const eye = { x: 0, y: 1.6, z: 0 }, muzzle = { x: 0.2, y: 1.3, z: 0.6 };
  const far = { x: 0, y: 1.6, z: 20 };
  expect(tracerEnd(muzzle, eye, far, [])).toEqual(far);
  // A sus pies: el cañón queda más adelante que el impacto.
  const feet = { x: 0, y: 0, z: 0.2 }, end = tracerEnd(muzzle, eye, feet, []);
  expect(end.y).toBeLessThan(muzzle.y); expect(end.z).toBeGreaterThan(muzzle.z);
});
