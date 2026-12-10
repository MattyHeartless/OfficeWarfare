import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCappedRenderLoop } from '../../apps/client/src/game/render-cap';

/** Simula `seconds` de un monitor a `hz` (con algo de ruido en los tiempos) y cuenta cuántos cuadros se dibujan. */
function drawn(hz: number, seconds = 10, jitterMs = 0.4) {
  let now = 1000, tick: () => void = () => undefined, frames = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  runCappedRenderLoop({ runRenderLoop: (fn: () => void) => { tick = fn; } } as never, () => { frames++; }, 60);
  const period = 1000 / hz; let seed = 7;
  for (let t = 0; t < seconds * hz; t++) { seed = (seed * 16807) % 2147483647; now += period + ((seed / 2147483647) - 0.5) * 2 * jitterMs; tick(); }
  return frames / seconds;
}
afterEach(() => vi.restoreAllMocks());
describe('Tope de cuadros por segundo', () => {
  it('en monitores rápidos dibuja cerca de 60 por segundo y no más', () => {
    for (const hz of [120, 144, 165, 240]) { const fps = drawn(hz); expect(fps, `${hz} Hz`).toBeGreaterThan(55); expect(fps, `${hz} Hz`).toBeLessThanOrEqual(61); }
  });
  it('en un monitor de 60 Hz no pierde cuadros por el ruido de los tiempos', () => {
    expect(drawn(60)).toBeGreaterThan(57);
  });
  it('en pantallas lentas (30 Hz) dibuja todos los cuadros que llegan', () => {
    expect(drawn(30)).toBeGreaterThan(29);
  });
});
