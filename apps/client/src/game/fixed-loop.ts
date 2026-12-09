import { fpsConfig } from '@office/game-config';
/** Desacopla 30 pasos/s de la frecuencia del monitor y acota la recuperación. */
export class FixedLoop {
  private previous: number | undefined;
  private accumulator = 0;
  advance(nowSeconds: number, running: boolean, step: () => void): number {
    const elapsed = this.previous === undefined ? 0 : Math.max(0, nowSeconds - this.previous);
    this.previous = nowSeconds;
    if (!running) { this.accumulator = 0; return 1; }
    this.accumulator += Math.min(elapsed, fpsConfig.maxFrameSeconds);
    while (this.accumulator + fpsConfig.clockToleranceSeconds >= fpsConfig.stepSeconds) {
      step(); this.accumulator -= fpsConfig.stepSeconds;
    }
    return Math.max(0, this.accumulator / fpsConfig.stepSeconds);
  }
}
