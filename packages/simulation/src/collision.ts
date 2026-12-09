import type { BoxCollider } from '@office/game-config';
import { movementConfig, fpsConfig } from '@office/game-config';
import type { Vec3 } from '@office/shared';
type Axis = 'x' | 'y' | 'z';
const axes = ['x', 'y', 'z'] as const;
function bounds(position: Vec3, height: number, r: number = movementConfig.radius) {
  return { min: { x: position.x - r, y: position.y, z: position.z - r }, max: { x: position.x + r, y: position.y + height, z: position.z + r } };
}
export function canOccupy(position: Vec3, height: number, solids: readonly BoxCollider[], radius?: number): boolean {
  const body = bounds(position, height, radius);
  const e = fpsConfig.groundTolerance;
  return !solids.some((solid) => axes.every((a) => body.max[a] > solid.min[a] + e && body.min[a] < solid.max[a] - e));
}
/** Barrido de caja por eje: no atraviesa un muro aunque el desplazamiento sea grande. */
export function sweepAxis(position: Vec3, height: number, axis: Axis, delta: number, solids: readonly BoxCollider[], radius?: number): { position: Vec3; hit: boolean } {
  const body = bounds(position, height, radius);
  let distance = delta;
  const e = fpsConfig.groundTolerance;
  for (const solid of solids) {
    if (!axes.filter((a) => a !== axis).every((a) => body.max[a] > solid.min[a] + e && body.min[a] < solid.max[a] - e)) continue;
    if (delta > 0 && body.max[axis] <= solid.min[axis] + e) distance = Math.min(distance, Math.max(0, solid.min[axis] - body.max[axis]));
    if (delta < 0 && body.min[axis] >= solid.max[axis] - e) distance = Math.max(distance, Math.min(0, solid.max[axis] - body.min[axis]));
  }
  return { position: { ...position, [axis]: position[axis] + distance }, hit: Math.abs(distance - delta) > e };
}
