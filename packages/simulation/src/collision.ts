import type { BoxCollider } from '@office/game-config';
import { movementConfig, fpsConfig } from '@office/game-config';
import type { Vec3 } from '@office/shared';
type Axis = 'x' | 'y' | 'z';
const axes = ['x', 'y', 'z'] as const;
/** Medio ancho del cuerpo: un número (cuerpo cuadrado) o uno por eje (un objeto largo, según hacia dónde mira). */
export type Half = number | { readonly x: number; readonly z: number };
function bounds(position: Vec3, height: number, r: Half = movementConfig.radius) {
  const hx = typeof r === 'number' ? r : r.x, hz = typeof r === 'number' ? r : r.z;
  return { min: { x: position.x - hx, y: position.y, z: position.z - hz }, max: { x: position.x + hx, y: position.y + height, z: position.z + hz } };
}
export function canOccupy(position: Vec3, height: number, solids: readonly BoxCollider[], radius?: Half): boolean {
  const body = bounds(position, height, radius);
  const e = fpsConfig.groundTolerance;
  return !solids.some((solid) => axes.every((a) => body.max[a] > solid.min[a] + e && body.min[a] < solid.max[a] - e));
}
/** Barrido de caja por eje: no atraviesa un muro aunque el desplazamiento sea grande. */
export function sweepAxis(position: Vec3, height: number, axis: Axis, delta: number, solids: readonly BoxCollider[], radius?: Half): { position: Vec3; hit: boolean } {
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
