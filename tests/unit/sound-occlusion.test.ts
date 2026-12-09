import { describe, expect, it } from 'vitest';
import { soundBlocked } from '../../apps/client/src/game/sound-occlusion';
import { shotMix } from '../../apps/client/src/game/combat-audio';
const wall = { id: 'wall', min: { x: 4, y: 0, z: -5 }, max: { x: 4.2, y: 3, z: 5 } };
describe('Sonido del mundo', () => {
  it('un muro en medio bloquea y sin muro no', () => {
    expect(soundBlocked({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [wall])).toBe(true);
    expect(soundBlocked({ x: 0, y: 1.6, z: 0 }, { x: 3, y: 1.6, z: 0 }, [wall])).toBe(false);
    expect(soundBlocked({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [])).toBe(false);
  });
  it('la propia puerta, pegada a la fuente, no cuenta como muro', () => {
    const door = { id: 'door', min: { x: 7.9, y: 0, z: -1 }, max: { x: 8.1, y: 2.2, z: 1 } };
    expect(soundBlocked({ x: 0, y: 1.6, z: 0 }, { x: 8, y: 1.6, z: 0 }, [door])).toBe(false);
  });
  it('baja con la distancia, se corta al máximo y se pana según el lado', () => {
    const near = shotMix({ x: 3, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18), far = shotMix({ x: 12, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18);
    expect(near.gain).toBeGreaterThan(far.gain); expect(near.pan).toBeGreaterThan(0.9);
    expect(shotMix({ x: 20, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18).gain).toBe(0);
    expect(shotMix({ x: -5, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0, false, 2, 18).pan).toBeLessThan(-0.9);
  });
});
