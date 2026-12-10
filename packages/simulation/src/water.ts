import { fpsConfig, movementConfig, waterConfig } from '@office/game-config';
import type { WaterVolume } from '@office/game-config/maps';
import type { Vec3 } from '@office/shared';

/** Altura del agua en este punto, o null si está seco (fuera de toda alberca o por encima de ella). */
export function waterSurface(point: Vec3, water: readonly WaterVolume[]): number | null {
  const found = water.find(w => point.x > w.box.min.x && point.x < w.box.max.x && point.z > w.box.min.z && point.z < w.box.max.z
    && point.y < w.surface && point.y > w.box.min.y - 0.5);
  return found ? found.surface : null;
}

/** ¿Los ojos quedan bajo el agua? De eso depende el aire. */
export function headUnderWater(position: Vec3, crouched: boolean, water: readonly WaterVolume[]): boolean {
  const height = crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight;
  return waterSurface({ x: position.x, y: position.y + height - fpsConfig.eyeInset, z: position.z }, water) !== null;
}

export const airTicks = (seconds: number = waterConfig.airSeconds) => Math.round(seconds / fpsConfig.stepSeconds);
