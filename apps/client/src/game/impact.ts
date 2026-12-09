import type { BoxCollider } from '@office/game-config';
type Vec3 = BoxCollider['min'];

/**
 * Normal de la superficie donde pegó un disparo: la cara de caja más cercana al punto.
 * Si ninguna está a menos de `tolerance`, se devuelve la dirección contraria al disparo.
 */
export function impactNormal(point: Vec3, direction: Vec3, solids: readonly BoxCollider[], tolerance = 0.04): Vec3 {
  let best = Infinity, normal: Vec3 | null = null;
  for (const box of solids) {
    if (point.x < box.min.x - tolerance || point.x > box.max.x + tolerance || point.y < box.min.y - tolerance || point.y > box.max.y + tolerance
      || point.z < box.min.z - tolerance || point.z > box.max.z + tolerance) continue;
    for (const axis of ['x', 'y', 'z'] as const) {
      for (const sign of [-1, 1] as const) {
        const distance = Math.abs(point[axis] - (sign < 0 ? box.min[axis] : box.max[axis]));
        // Solo caras que miran hacia quien disparó.
        if (distance < best && sign * direction[axis] < 0) { best = distance; normal = { x: 0, y: 0, z: 0, [axis]: sign }; }
      }
    }
  }
  if (normal && best <= tolerance) return normal;
  const length = Math.hypot(direction.x, direction.y, direction.z) || 1;
  return { x: -direction.x / length, y: -direction.y / length, z: -direction.z / length };
}
