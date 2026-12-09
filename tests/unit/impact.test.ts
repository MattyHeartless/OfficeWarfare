import { describe, expect, it } from 'vitest';
import { impactNormal } from '../../apps/client/src/game/impact';

const wall = { id: 'pared', min: { x: 5, y: 0, z: -5 }, max: { x: 5.2, y: 3, z: 5 } };
describe('Normal del impacto', () => {
  it('apunta hacia quien disparó según la cara tocada', () => {
    expect(impactNormal({ x: 5, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, [wall])).toEqual({ x: -1, y: 0, z: 0 });
    expect(impactNormal({ x: 5.2, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, [wall])).toEqual({ x: 1, y: 0, z: 0 });
  });
  it('en el suelo y el techo usa la normal vertical', () => {
    const floor = { id: 'piso', min: { x: -9, y: -0.1, z: -9 }, max: { x: 9, y: 0, z: 9 } };
    expect(impactNormal({ x: 1, y: 0, z: 1 }, { x: 0, y: -1, z: 0.1 }, [floor])).toEqual({ x: 0, y: 1, z: 0 });
  });
  it('sin una cara cercana devuelve lo contrario a la dirección del disparo', () => {
    const n = impactNormal({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 2 }, [wall]);
    expect(n).toEqual({ x: -0, y: -0, z: -1 });
  });
});
