import { expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
it('crea y libera una escena Babylon sin depender de la simulación', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  expect(scene.getEngine()).toBe(engine);
  scene.dispose(); engine.dispose();
});
