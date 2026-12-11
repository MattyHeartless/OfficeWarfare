import { Engine } from '@babylonjs/core/Engines/engine';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { selectEngine } from './engine-selection';
export async function createRenderEngine(host: HTMLElement) {
  let surface: HTMLCanvasElement | null = null;
  const freshSurface = () => {
    surface?.remove();
    surface = document.createElement('canvas');
    surface.setAttribute('aria-label', 'Arena de práctica Corporate Floor');
    host.append(surface);
    return surface;
  };
  try {
    const choice = await selectEngine<AbstractEngine>(new URLSearchParams(location.search).get('renderer') === 'webgl2', async () => {
    if (!navigator.gpu) throw new Error('Este navegador no ofrece WebGPU.');
    const { WebGPUEngine } = await import('@babylonjs/core/Engines/webgpuEngine');
    if (!await WebGPUEngine.IsSupportedAsync) throw new Error('No se encontró un adaptador WebGPU compatible.');
    await import('@babylonjs/core/Engines/WebGPU/Extensions/engine.query');
    // 'timestamp-query' permite medir la tarjeta gráfica; si no existe, Babylon lo descarta.
    const engine = new WebGPUEngine(freshSurface(), { antialias: true, deviceDescriptor: { requiredFeatures: ['timestamp-query'] } });
    try { await engine.initAsync(); return engine; }
    catch (error) { engine.dispose(); throw error; }
  }, () => {
    // Un canvas que ya obtuvo contexto WebGPU no admite después un contexto WebGL.
    let engine: Engine;
    try { engine = new Engine(freshSurface(), true, { alpha: true, stencil: true, disableWebGL2Support: false }); }
    catch (cause) { throw new Error('No se pudo abrir la vista 3D. Activa la aceleración gráfica o prueba con un navegador actualizado.', { cause }); }
    if (engine.webGLVersion !== 2) { engine.dispose(); throw new Error('Se necesita WebGPU o WebGL 2. Prueba con un navegador actualizado y aceleración gráfica activada.'); }
    return engine;
    });
    const canvas = choice.engine.getRenderingCanvas();
    if (!canvas) { choice.engine.dispose(); throw new Error('No se encontró la superficie de dibujo.'); }
    canvas.tabIndex = -1;
    return { ...choice, canvas };
  } catch (error) { host.replaceChildren(); throw error; }
}
