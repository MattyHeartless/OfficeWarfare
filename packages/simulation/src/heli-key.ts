import { heliConfig, movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, HeliState } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { exitSpot } from './helicopter';
import type { HeliSpawn } from './helicopter';
import { mulberry } from './pickups';

export type HeliKeyState = { x: number; y: number; z: number; holder: string | null; since: number };

/** La superficie más alta que queda debajo de un punto (0 = la calle). */
function floorBelow(point: Vec3, solids: readonly BoxCollider[]) {
  let top = 0;
  for (const { min, max } of solids) if (point.x >= min.x && point.x <= max.x && point.z >= min.z && point.z <= max.z && max.y <= point.y + 0.5 && max.y > top) top = max.y;
  return top;
}

/**
 * Llave del helicóptero: solo quien la lleva puede encenderlo. Aparece en un punto al azar y, si quien la trae
 * muere o se desconecta, se cae donde estaba. Tirada demasiado tiempo, cambia de lugar (para que nunca se pierda).
 */
export class HeliKey {
  private random: () => number;
  constructor(seed: number) { this.random = mulberry(seed * 37 + 11); }
  /** Un punto de aparición lejos del helicóptero. */
  place(spawns: readonly Vec3[], heli: HeliSpawn, tick: number): HeliKeyState {
    const far = spawns.filter((p) => Math.hypot(p.x - heli.x, p.y - heli.y, p.z - heli.z) >= heliConfig.key.minDistance);
    const list = far.length ? far : spawns, spot = list[Math.floor(this.random() * list.length)]!;
    return { x: spot.x, y: spot.y, z: spot.z, holder: null, since: tick };
  }
  /** La suelta donde está quien la trae. Pilotando, queda a un lado del aparato. */
  drop(key: HeliKeyState, player: ArenaPlayer | undefined, heli: HeliState, solids: readonly BoxCollider[], tick: number) {
    if (!player) { key.holder = null; key.since = tick - heliConfig.key.returnSeconds * networkConfig.simulationHz; return; }
    const from = heli.pilot === player.id ? exitSpot(heli, solids) ?? player.state.position : player.state.position;
    Object.assign(key, { x: from.x, y: floorBelow(from, solids), z: from.z, holder: null, since: tick });
  }
  /** `solids` son los del mapa, sin el helicóptero. */
  step(key: HeliKeyState, heli: HeliState, spawn: HeliSpawn, spawns: readonly Vec3[], players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number) {
    if (key.holder) {
      const holder = players.find((p) => p.id === key.holder);
      if (!holder || !holder.connected || !holder.combat.alive) this.drop(key, holder, heli, solids, tick);
      return;
    }
    const taker = players.find(({ connected, combat, disguise, state: { position: p } }) => connected && combat.alive && !disguise
      && Math.hypot(p.x - key.x, p.z - key.z) <= heliConfig.key.pickupRadius && p.y - key.y > -0.5 && p.y - key.y < movementConfig.standingHeight);
    if (taker) key.holder = taker.id;
    else if (tick - key.since >= heliConfig.key.returnSeconds * networkConfig.simulationHz) Object.assign(key, this.place(spawns, spawn, tick));
  }
}
