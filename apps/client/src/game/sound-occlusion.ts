import { rayBox } from '@office/simulation';
import type { BoxCollider } from '@office/game-config';
type Vec3 = BoxCollider['min'];

/**
 * Cuánto estorba cada cosa: un piso más que una pared; una puerta o mampara algo menos; un mueble, aunque sea alto,
 * poco (el sonido le da la vuelta dentro del mismo cuarto) y lo delgado (personas, macetas, sillas) nada.
 */
function weight(solid: BoxCollider): number {
  const x = solid.max.x - solid.min.x, y = solid.max.y - solid.min.y, z = solid.max.z - solid.min.z;
  if (y < 0.7 && Math.min(x, z) > 2) return 1.5;
  if (Math.max(x, z) < 0.9 && y < 2.4) return 0;
  if (y >= 2.8) return 1;
  return y >= 2.1 && Math.min(x, z) < 0.35 ? 0.8 : 0.3;
}

/** Estorbo en la línea recta entre dos puntos. Lo pegado al origen del sonido no cuenta (la propia puerta). */
function along(listener: Vec3, source: Vec3, solids: readonly BoxCollider[]): number {
  const dx = source.x - listener.x, dy = source.y - listener.y, dz = source.z - listener.z, length = Math.hypot(dx, dy, dz);
  if (length < 0.5) return 0;
  const direction = { x: dx / length, y: dy / length, z: dz / length };
  const hits: { at: number; weight: number }[] = [];
  for (const solid of solids) {
    const value = weight(solid);
    if (!value) continue;
    const at = rayBox(listener, direction, solid, length);
    if (at !== null && at > 0.05 && at < length - 0.35) hits.push({ at, weight: value });
  }
  hits.sort((a, b) => a.at - b.at);
  // Varias piezas juntas son una sola pared.
  let total = 0, last = -Infinity, strongest = 0;
  for (const hit of hits) {
    if (hit.at - last > 0.5) { total += strongest; strongest = 0; }
    strongest = Math.max(strongest, hit.weight); last = hit.at;
  }
  return total + strongest;
}

/**
 * Cuánto tapa lo que hay entre quien escucha y el sonido: 0 = nada, 1 = una pared, más = varias o un piso.
 * Además de la línea recta se prueba por los dos lados: junto a una esquina o una puerta abierta el sonido
 * se cuela y llega menos apagado.
 */
export function occlusion(listener: Vec3, source: Vec3, solids: readonly BoxCollider[]): number {
  const direct = along(listener, source, solids);
  if (!direct) return 0;
  const dx = source.x - listener.x, dz = source.z - listener.z, flat = Math.hypot(dx, dz) || 1;
  const sx = -dz / flat * 0.9, sz = dx / flat * 0.9;
  const sides = [1, -1].map((side) => along({ x: listener.x + sx * side, y: listener.y, z: listener.z + sz * side }, { x: source.x + sx * side, y: source.y, z: source.z + sz * side }, solids));
  return Math.min(3, (direct * 2 + Math.min(direct, sides[0]!) + Math.min(direct, sides[1]!)) / 4);
}
