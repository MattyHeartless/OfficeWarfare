import { rayBox } from '@office/simulation';
import type { BoxCollider } from '@office/game-config';
type Vec3 = BoxCollider['min'];
/** Cuántos sólidos se interponen. Los pegados al origen del sonido no cuentan (la propia puerta). */
export function wallsBetween(listener: Vec3, source: Vec3, solids: readonly BoxCollider[]): number {
  const dx = source.x - listener.x, dy = source.y - listener.y, dz = source.z - listener.z, length = Math.hypot(dx, dy, dz);
  if (length < 0.5) return 0;
  const direction = { x: dx / length, y: dy / length, z: dz / length };
  return solids.filter((solid) => { const hit = rayBox(listener, direction, solid, length); return hit !== null && hit > 0.05 && hit < length - 0.35; }).length;
}
/** ¿Hay un muro o puerta cerrada entre quien escucha y el sonido? */
export const soundBlocked = (listener: Vec3, source: Vec3, solids: readonly BoxCollider[]): boolean => wallsBetween(listener, source, solids) > 0;
