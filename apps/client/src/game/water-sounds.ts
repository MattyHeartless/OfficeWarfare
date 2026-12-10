import { waterConfig } from '@office/game-config';
import type { WaterVolume } from '@office/game-config/maps';
import { airTicks, headUnderWater, waterSurface } from '@office/simulation';

type Vec3 = { readonly x: number; readonly y: number; readonly z: number };
export interface Bather { readonly position: Vec3; readonly crouched: boolean; readonly air: number; readonly health: number }
export interface WaterSound { readonly sound: string; readonly volume: number }
interface Trail { position: Vec3; seconds: number; wet: boolean; under: boolean; air: number; health: number; travelled: number }

const strokeMeters = 1.5;

/** ¿Está pisando o nadando en agua? Con ella suena a brazada, no a pisada. */
export function isWet(position: Vec3, water: readonly WaterVolume[] | undefined): boolean {
  const surface = water ? waterSurface(position, water) : null;
  return surface !== null && surface - position.y > 0.15;
}

/** Deduce qué suena de cada persona comparándola con el cuadro anterior; igual para ti y para los demás. */
export class WaterSounds {
  private trails = new Map<string, Trail>();
  private strokes = 0;
  private breaths = 0;

  update(id: string, bather: Bather, water: readonly WaterVolume[], seconds: number): WaterSound[] {
    const { position, crouched, air, health } = bather;
    const wet = isWet(position, water), under = headUnderWater(position, crouched, water), before = this.trails.get(id);
    const trail: Trail = { position: { ...position }, seconds, wet, under, air, health, travelled: before?.travelled ?? 0 };
    this.trails.set(id, trail);
    const dt = before ? seconds - before.seconds : 0;
    const moved = before ? Math.hypot(position.x - before.position.x, position.y - before.position.y, position.z - before.position.z) : 0;
    // Primer cuadro, pestaña dormida o reaparición: no hay con qué comparar.
    if (!before || dt <= 0 || dt > 0.5 || moved > 3) { trail.travelled = 0; return []; }
    const out: WaterSound[] = [];
    const falling = (before.position.y - position.y) / dt;
    if (wet && !before.wet && falling > 3) { out.push({ sound: 'chapuzon', volume: 1 }); trail.travelled = 0; }
    if (wet) {
      trail.travelled += moved;
      if (trail.travelled >= strokeMeters) {
        const swimming = (waterSurface(position, water) ?? 0) - position.y > waterConfig.swimDepth - 0.2;
        out.push({ sound: `brazada_${1 + (this.strokes++ * 3) % 8}`, volume: swimming ? 1 : 0.55 });
        trail.travelled = 0;
      }
    } else trail.travelled = 0;
    // Bocanada: sale a respirar con menos de la mitad del aire.
    if (before.under && !under && before.air < airTicks() / 2 && health > 0) out.push({ sound: `respiro_${1 + (this.breaths++ % 2)}`, volume: 1 });
    if (under && air === 0 && health < before.health) out.push({ sound: 'sin_aire', volume: 1 });
    return out;
  }
}
