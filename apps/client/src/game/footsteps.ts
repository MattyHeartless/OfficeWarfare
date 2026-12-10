import type { MapId } from '@office/game-config/maps';

type Vec3 = { x: number; y: number; z: number };
export type Gait = 'walk' | 'run' | 'crouch';
/** Metros por pisada y volumen según cómo se mueve: agachado casi no se oye. */
export const gaits: Readonly<Record<Gait, { stride: number; volume: number }>> = Object.freeze({
  walk: { stride: 1.9, volume: 0.65 }, run: { stride: 2.3, volume: 1 }, crouch: { stride: 1.4, volume: 0.18 }
});

/** Cuenta lo avanzado de cada jugador y avisa cuándo toca una pisada. */
export class Footsteps {
  private tracks = new Map<string, { x: number; z: number; at: number; walked: number; speed: number }>();
  update(id: string, position: Vec3, grounded: boolean, crouched: boolean, seconds: number): Gait | null {
    const track = this.tracks.get(id);
    if (!track) { this.tracks.set(id, { x: position.x, z: position.z, at: seconds, walked: 0, speed: 0 }); return null; }
    const moved = Math.hypot(position.x - track.x, position.z - track.z), elapsed = seconds - track.at;
    track.x = position.x; track.z = position.z; track.at = seconds;
    // Un salto grande es reaparición o viaje, no caminata.
    if (moved > 2 || elapsed <= 0 || elapsed > 0.5) { track.walked = 0; track.speed = 0; return null; }
    track.speed += (moved / elapsed - track.speed) * Math.min(1, elapsed * 10);
    // Quieto o en el aire no suena; al arrancar, la primera pisada llega pronto.
    if (!grounded || track.speed < 0.8) { track.walked = gaits.walk.stride * 0.6; return null; }
    const gait: Gait = crouched ? 'crouch' : track.speed > 5.5 ? 'run' : 'walk';
    track.walked += moved;
    if (track.walked < gaits[gait].stride) return null;
    track.walked = 0;
    return gait;
  }
  forget(id: string) { this.tracks.delete(id); }
}

/** Alfombra o piso duro. En el edificio: pisos 3 y 5 completos y el pasillo rojo del 6. */
export function surfaceAt(mapId: MapId, position: Vec3): 'alfombra' | 'paso' {
  if (!mapId.startsWith('office-tower')) return 'paso';
  const floor = Math.round(position.y / 3.6) + 1;
  if (floor === 3 || floor === 5) return 'alfombra';
  return floor === 6 && position.x <= 10 && Math.abs(position.z) <= 1.5 ? 'alfombra' : 'paso';
}
