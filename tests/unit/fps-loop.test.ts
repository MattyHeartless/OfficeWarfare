import { describe, expect, it, vi } from 'vitest';
import { FixedLoop } from '../../apps/client/src/game/fixed-loop';
import { selectEngine } from '../../apps/client/src/game/engine-selection';
describe('Reloj de simulación', () => {
  it.each([30, 60, 144])('ejecuta 30 pasos con render a %i Hz', (fps) => {
    const loop = new FixedLoop(); let ticks = 0;
    for (let frame = 0; frame <= fps; frame++) loop.advance(frame / fps, true, () => ticks++);
    expect(ticks).toBe(30);
  });
  it('no recupera minutos de una pestaña oculta ni avanza en pausa', () => {
    const loop = new FixedLoop(); let ticks = 0; const step = () => ticks++;
    loop.advance(0, true, step); loop.advance(60, true, step); expect(ticks).toBe(3);
    loop.advance(61, false, step); loop.advance(90, false, step); expect(ticks).toBe(3);
    loop.advance(90 + 1 / 30, true, step); expect(ticks).toBe(4);
  });
});
describe('Selección del render', () => {
  it('usa WebGPU cuando inicia', async () => {
    const gl = vi.fn(); expect((await selectEngine(false, async () => 'gpu', gl)).backend).toBe('WebGPU'); expect(gl).not.toHaveBeenCalled();
  });
  it('intenta WebGL2 si falla la inicialización GPU sin ocultar el motivo', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try { const result = await selectEngine(false, async () => { throw new Error('adapter'); }, () => 'gl'); expect(result).toEqual({ engine: 'gl', backend: 'WebGL2', fallback: 'adapter' }); }
    finally { warn.mockRestore(); }
  });
  it('permite verificar WebGL2 sin intentar WebGPU', async () => {
    const gpu = vi.fn(); expect((await selectEngine(true, gpu, () => 'gl')).backend).toBe('WebGL2'); expect(gpu).not.toHaveBeenCalled();
  });
  it('propaga un fallo de WebGL2 para mostrarlo al usuario', async () => {
    await expect(selectEngine(true, async () => 'gpu', () => { throw new Error('sin render'); })).rejects.toThrow('sin render');
  });
});
