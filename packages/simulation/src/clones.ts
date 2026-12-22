import type { BoxCollider } from '@office/game-config';
import type { PropClone } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { rayBox } from './geometry';
import { propBox } from './prop-layout';

export const cloneBox = (clone: PropClone): BoxCollider => propBox(clone.prop, clone.position, clone.yaw, `clone-${clone.id}`);

const overlaps = (a: BoxCollider, b: BoxCollider) => a.min.x < b.max.x && a.max.x > b.min.x && a.min.y < b.max.y && a.max.y > b.min.y && a.min.z < b.max.z && a.max.z > b.min.z;

/**
 * Los clones estorban como cualquier objeto. El que te está encimando no cuenta: así quien lo acaba de dejar
 * (está justo encima) puede salir caminando. Lo usan el servidor y la predicción del cliente.
 */
export function cloneColliders(clones: readonly PropClone[], body: BoxCollider): BoxCollider[] {
  return clones.map(cloneBox).filter((box) => !overlaps(box, body));
}

/** El clon más cercano que cruza el disparo antes de `length`. */
export function cloneOnRay(clones: readonly PropClone[], origin: Vec3, direction: Vec3, length: number): { id: number; distance: number } | null {
  let found: { id: number; distance: number } | null = null;
  for (const clone of clones) {
    const hit = rayBox(origin, direction, cloneBox(clone), found?.distance ?? length);
    if (hit !== null && hit < (found?.distance ?? length)) found = { id: clone.id, distance: hit };
  }
  return found;
}
