import type { BoxCollider } from '@office/game-config';
import type { Vec3 } from '@office/shared';
/** Interseccion rayo/caja: devuelve la entrada mas cercana o null. */
export function rayBox(origin: Vec3, direction: Vec3, box: BoxCollider, range: number): number | null {
  if (box.shootThrough) return null;
  let near = 0, far = range;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(direction[axis]) < 1e-9) { if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis]) return null; continue; }
    const a = (box.min[axis] - origin[axis]) / direction[axis], b = (box.max[axis] - origin[axis]) / direction[axis];
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}
export const lookDirection = (yaw: number, pitch: number): Vec3 => ({ x: Math.sin(yaw) * Math.cos(pitch), y: -Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) });
