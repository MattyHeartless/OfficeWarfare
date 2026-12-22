import { waterConfig } from '@office/game-config';
import type { WaterVolume } from '@office/game-config/maps';
import { fpsConfig } from '@office/game-config';
import type { ArenaPlayer } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { rayBox } from './geometry';
import { hitBox } from './hunt-rules';
import { waterSurface } from './water';
import type { PropHunt } from './prop-hunt';

/** Bala que va por el agua: en vez de pegar al instante, avanza poco a poco y se puede esquivar. */
export interface WaterBullet {
  readonly ownerId: string; readonly damage: number; readonly origin: Vec3; readonly direction: Vec3;
  position: Vec3;
  /** Hasta la primera pared, medido al disparar. */
  remaining: number;
}

const stride = 0.25;
const along = (from: Vec3, direction: Vec3, distance: number): Vec3 => ({ x: from.x + direction.x * distance, y: from.y + direction.y * distance, z: from.z + direction.z * distance });

/** Metros que la bala recorre dentro del agua antes de salir de ella (o llegar a su destino). */
export function wetLength(origin: Vec3, direction: Vec3, length: number, water: readonly WaterVolume[]): number {
  let d = 0;
  while (d < length && waterSurface(along(origin, direction, d), water) !== null) d += stride;
  return Math.min(d, length);
}

/** Avanza un paso de simulación. Solo gasta tiempo el tramo mojado. Devuelve las que siguen en vuelo. */
export function stepWaterBullets(bullets: readonly WaterBullet[], players: readonly ArenaPlayer[], water: readonly WaterVolume[], hunting: boolean,
  strike: (bullet: WaterBullet, target: ArenaPlayer) => void, hunt?: PropHunt): WaterBullet[] {
  return bullets.filter((bullet) => {
    let spent = 0;
    while (spent < fpsConfig.stepSeconds && bullet.remaining > 0) {
      const length = Math.min(stride, bullet.remaining);
      let nearest = length, target: ArenaPlayer | null = null;
      for (const other of players) {
        if (other.id === bullet.ownerId || !other.connected || !other.combat.alive || (hunting && other.role !== 'hidden')) continue;
        const hit = rayBox(bullet.position, bullet.direction, hitBox(other), length);
        if (hit !== null && hit <= nearest) { nearest = hit; target = other; }
      }
      const decoy = hunt?.cloneOnRay(bullet.position, bullet.direction, nearest);
      if (decoy) { hunt!.breakClone(decoy.id); return false; }
      if (target) { strike(bullet, target); return false; }
      bullet.position = along(bullet.position, bullet.direction, length);
      bullet.remaining -= length;
      if (waterSurface(bullet.position, water) !== null) spent += length / waterConfig.bulletSpeed;
    }
    return bullet.remaining > 0;
  });
}
