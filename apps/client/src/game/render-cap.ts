import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { fpsConfig } from '@office/game-config';

/**
 * Bucle de dibujo con tope de cuadros por segundo. En pantallas de 120/144/240 Hz el navegador pide un cuadro por cada
 * refresco y la tarjeta gráfica trabajaba de más: aquí se salta el sobrante. Sigue un horario fijo para que el promedio
 * quede en el tope (60) y no en un divisor del refresco.
 */
export function runCappedRenderLoop(engine: AbstractEngine, frame: () => void, maxFps: number = fpsConfig.maxRenderFps) {
  const interval = 1000 / maxFps;
  let last = performance.now() - interval;
  engine.runRenderLoop(() => {
    const now = performance.now(), delta = now - last;
    // 2 ms de tolerancia: en un monitor de 60 Hz los cuadros llegan cada ~16.6 ms con ruido y no deben perderse.
    if (delta < interval - 2) return;
    // Horario fijo (un cuadro cada `interval`); si el navegador se atrasó mucho (pestaña oculta, carga), se reinicia desde ahora.
    last = delta > interval * 2 ? now : last + interval;
    frame();
  });
}
