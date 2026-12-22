import { expect, it } from 'vitest';
import { whistleMark, whistleMarkSeconds } from '../../apps/client/src/game/whistle-direction';

const me = { x: 0, z: 0 };
it('la flecha del silbido apunta al lado correcto según hacia dónde miras y luego se quita', () => {
  expect(whistleMark('a', { x: 0, z: 5 }, me, 0, 0)!.angle).toBe(0);
  expect(whistleMark('a', { x: 5, z: 0 }, me, 0, 0)!.angle).toBe(90);
  expect(whistleMark('a', { x: -5, z: 0 }, me, 0, 0)!.angle).toBe(-90);
  // Al girar hacia la derecha, lo que estaba a la derecha queda al frente.
  expect(whistleMark('a', { x: 5, z: 0 }, me, Math.PI / 2, 0)!.angle).toBe(0);
  expect(Math.abs(whistleMark('a', { x: 0, z: -5 }, me, 0, 0)!.angle)).toBe(180);
  expect(whistleMark('a', { x: 0, z: 5 }, me, 0, whistleMarkSeconds)).toBeNull();
});
