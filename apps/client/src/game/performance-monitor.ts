import { EngineInstrumentation } from '@babylonjs/core/Instrumentation/engineInstrumentation';
import '@babylonjs/core/Engines/Extensions/engine.query';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import type { Scene } from '@babylonjs/core/scene';
import { fpsConfig } from '@office/game-config';
export interface Diagnostics {
  fps: number; frameMs: number; frameP95Ms: number; drawCalls: number; triangles: number;
  meshes: number; simulationMs: number; tick: number; backend: string; resolution: string;
  /** Lo que el juego ocupa de cada cuadro. `gpuMs` es null si no se pide o el navegador no lo mide. */
  cpuMs: number; gpuMs: number | null;
}
export class PerformanceMonitor {
  private readonly instrumentation: SceneInstrumentation;
  private readonly engineInstrumentation: EngineInstrumentation;
  private frames: number[] = [];
  private work: number[] = [];
  private lastPublish = 0;
  constructor(private readonly scene: Scene, private readonly backend: string) {
    this.instrumentation = new SceneInstrumentation(scene);
    this.instrumentation.captureFrameTime = true;
    this.engineInstrumentation = new EngineInstrumentation(scene.getEngine());
  }
  /** Medir la tarjeta gráfica cuesta un poco: solo mientras el panel de diagnóstico está abierto. */
  measureGpu(on: boolean) {
    if (this.scene.getEngine().getCaps().timerQuery) this.engineInstrumentation.captureGPUFrameTime = on;
  }
  sample(now: number, elapsedMs: number, simulationMs: number, tick: number, extra = { triangles: 0, meshes: 0 }, workMs = 0): Diagnostics | null {
    this.work.push(workMs);
    if (this.work.length > 180) this.work.shift();
    if (elapsedMs > 0) this.frames.push(elapsedMs);
    if (this.frames.length > 180) this.frames.shift();
    if (now - this.lastPublish < fpsConfig.diagnosticsIntervalMs || !this.frames.length) return null;
    this.lastPublish = now;
    const frameMs = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    const sorted = [...this.frames].sort((a, b) => a - b);
    const engine = this.scene.getEngine();
    const gpu = this.engineInstrumentation.captureGPUFrameTime ? this.engineInstrumentation.gpuFrameTimeCounter.lastSecAverage / 1e6 : 0;
    return { cpuMs: this.work.reduce((a, b) => a + b, 0) / this.work.length, gpuMs: gpu > 0 ? gpu : null, fps: 1000 / frameMs, frameMs, frameP95Ms: sorted[Math.floor((sorted.length - 1) * 0.95)] ?? 0,
      drawCalls: this.instrumentation.drawCallsCounter.current, triangles: this.scene.getActiveIndices() / 3 + extra.triangles,
      meshes: this.scene.getActiveMeshes().length + extra.meshes, simulationMs, tick, backend: this.backend,
      resolution: `${engine.getRenderWidth()} × ${engine.getRenderHeight()}` };
  }
  dispose() { this.engineInstrumentation.dispose(); this.instrumentation.dispose(); }
}
