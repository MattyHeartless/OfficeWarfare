import { rayBox } from '@office/simulation';
import type { BoxCollider } from '@office/game-config';

type Vec3 = { x: number; y: number; z: number };
/** Hueco que se deja entre el efecto y la pared. */
const skin = 0.05;

/**
 * Lo que debe frenar el dibujo de una explosión: paredes y puertas (altas) y losas (anchas en las dos direcciones),
 * cerca del estallido. Muebles bajos no cuentan, para que no recorten la onda.
 */
export function blastWalls(center: Vec3, solids: readonly BoxCollider[], range: number): BoxCollider[] {
  return solids.filter(({ min, max }) => (max.y - min.y >= 1.5 || (max.x - min.x >= 3 && max.z - min.z >= 3))
    && (['x', 'y', 'z'] as const).every((a) => min[a] <= center[a] + range && max[a] >= center[a] - range));
}

/** Hasta dónde se puede avanzar desde `origin` en `direction` (unitaria) sin cruzar una pared; como mucho `max`. */
export function freeDistance(origin: Vec3, direction: Vec3, walls: readonly BoxCollider[], max: number): number {
  let free = max;
  for (const wall of walls) { const hit = rayBox(origin, direction, wall, free); if (hit !== null) free = Math.max(0, hit - skin); }
  return free;
}

/** ¿El tramo de `from` a `to` choca con una pared? */
export function crossesWall(from: Vec3, to: Vec3, walls: readonly BoxCollider[]): boolean {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, length = Math.hypot(dx, dy, dz);
  if (length < 1e-6) return false;
  const direction = { x: dx / length, y: dy / length, z: dz / length };
  return walls.some((wall) => rayBox(from, direction, wall, length) !== null);
}

const around = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i * Math.PI / 4), y: 0, z: Math.sin(i * Math.PI / 4) }));

/** Distancia a la pared más cercana a los lados (o `max` si no hay). */
export const clearance = (point: Vec3, walls: readonly BoxCollider[], max: number): number =>
  around.reduce((near, direction) => Math.min(near, freeDistance(point, direction, walls, max)), max);

/** Separa un punto de las paredes que tenga a menos de `margin`, para que un modelo roto no asome del otro lado. */
export function awayFromWalls(point: Vec3, walls: readonly BoxCollider[], margin: number): Vec3 {
  const moved = { x: point.x, y: point.y, z: point.z };
  for (const direction of [around[0]!, around[2]!, around[4]!, around[6]!]) {
    const short = margin - freeDistance(moved, direction, walls, margin);
    if (short > 0) { moved.x -= direction.x * short; moved.z -= direction.z * short; }
  }
  return moved;
}

/**
 * Recorta una malla que crece desde `center`: devuelve, por vértice (posiciones locales a radio 1),
 * hasta qué distancia puede llegar. `flat` = disco o aro del piso (solo cuenta la dirección horizontal).
 */
export function vertexLimits(center: Vec3, unit: ArrayLike<number>, walls: readonly BoxCollider[], reach: number, flat: boolean): number[] {
  const limits: number[] = [];
  for (let i = 0; i < unit.length; i += 3) {
    const x = unit[i]!, y = flat ? 0 : unit[i + 1]!, z = unit[i + 2]!, length = Math.hypot(x, y, z);
    limits.push(length < 1e-6 ? reach : freeDistance(center, { x: x / length, y: y / length, z: z / length }, walls, reach));
  }
  return limits;
}

/** Posiciones del radio `size` sin pasar los límites. En mallas planas la altura no se toca. */
export function clippedPositions(unit: ArrayLike<number>, limits: readonly number[], size: number, flat: boolean, out: Float32Array): Float32Array {
  for (let i = 0; i < unit.length; i += 3) {
    const x = unit[i]!, y = unit[i + 1]!, z = unit[i + 2]!, length = Math.hypot(x, flat ? 0 : y, z);
    const k = length * size > limits[i / 3]! ? limits[i / 3]! / length : size;
    out[i] = x * k; out[i + 1] = flat ? y : y * k; out[i + 2] = z * k;
  }
  return out;
}
