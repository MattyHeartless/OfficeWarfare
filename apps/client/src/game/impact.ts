import { rayBox } from '@office/simulation';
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

/** Primer punto sólido al que se mira desde `eye`, o el final del alcance si no hay nada. */
export function aimPoint(eye: BoxCollider['min'], direction: BoxCollider['min'], range: number, solids: readonly BoxCollider[]) {
  let distance = range;
  for (const solid of solids) { const at = rayBox(eye, direction, solid, distance); if (at !== null && at > 0.05 && at < distance) distance = at; }
  return { x: eye.x + direction.x * distance, y: eye.y + direction.y * distance, z: eye.z + direction.z * distance };
}

/**
 * Hacia dónde dibujar la bala de otra persona desde la punta de su arma. Lo normal es hasta donde pegó; pero muy
 * de cerca (apuntando a sus pies) el cañón queda corrido respecto a sus ojos y esa línea sale chueca o hacia
 * atrás: entonces se dibuja paralela a donde apunta.
 */
export function tracerEnd(muzzle: BoxCollider['min'], origin: BoxCollider['min'], point: BoxCollider['min'], solids: readonly BoxCollider[]) {
  const length = Math.hypot(point.x - origin.x, point.y - origin.y, point.z - origin.z) || 1;
  const aim = { x: (point.x - origin.x) / length, y: (point.y - origin.y) / length, z: (point.z - origin.z) / length };
  const to = { x: point.x - muzzle.x, y: point.y - muzzle.y, z: point.z - muzzle.z }, reach = Math.hypot(to.x, to.y, to.z) || 1;
  if ((to.x * aim.x + to.y * aim.y + to.z * aim.z) / reach >= Math.cos(Math.PI / 15)) return point;
  return aimPoint(muzzle, aim, Math.max(0.8, length), solids);
}
