import { maps, isHuntMap, mapDoors, mapPanes, liftSpec, heliSpawn, sourceBox, sourcePoint, mapInteractionConfig as config } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { fpsConfig, movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, MapState, PlayerInput } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { canOccupy } from './collision';
import { doorPlane } from '@office/game-config/door-swing';
import { rideMove } from './ride';
import type { MovementInput } from './movement';
import type { HuntState } from '@office/protocol';
import { layoutProps } from './prop-layout';
import { createHeliState, damageHeli, heliBoxes, rayHeli, stepHeli } from './helicopter';
import { rayBox } from './geometry';
import type { HeliWorld } from './helicopter';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
export function createMapState(id: MapId): MapState {
  const heli = heliSpawn(id);
  return { ...(heli ? { heli: createHeliState(heli) } : {}), doors: mapDoors(id).map(() => ({ open: false, changedTick: 0, side: 1 as const })), broken: [],
    lift: { floor: 0, y: 0, target: null, fromY: 0, startedTick: 0, arriveTick: 0, queue: [], riders: [] } };
}
export function mapSolids(id: MapId, state: MapState, tick: number, seed?: number): BoxCollider[] {
  const props = isHuntMap(id) && seed !== undefined ? layoutProps(seed, id).map(p => p.box) : [];
  const spec = liftSpec(id), cabin: BoxCollider[] = [];
  if (spec?.cabinFloor) {
    // Piso de la cabina: sin él, quien baja o sube en ella caería por el hueco al llegar.
    const [x0, z0, x1, z1] = spec.interior, top = state.lift.y + spec.baseY;
    cabin.push({ id: 'cabin-floor', min: { x: x0, y: top - 0.3, z: -z1 }, max: { x: x1, y: top, z: -z0 } });
  }
  const panes = mapPanes(id).filter((_, i) => !state.broken.includes(i)).map(p => p.box);
  const parked = state.heli && !state.heli.pilot && !state.heli.wreck ? heliBoxes(state.heli) : [];
  return [...maps[id].solids, ...parked, ...props, ...panes, ...cabin, ...mapDoors(id).flatMap((door, i) => {
    const d = state.doors[i]!;
    return !d.open || tick - d.changedTick < ticks(config.doorSeconds) ? [sourceBox(door.caja, door.nombre)] : [];
  })];
}
/** Altura de la cabina en un instante (puede ser fraccionario): sale de la misma fórmula que usa el servidor, para dibujarla fluida entre snapshots. */
export function liftHeight(lift: { y: number; fromY: number; target: number | null; startedTick: number; arriveTick: number }, tick: number, floorHeight: number = config.floorHeight): number {
  if (lift.target === null) return lift.y;
  const t = Math.max(0, Math.min(1, (tick - lift.startedTick) / Math.max(1, lift.arriveTick - lift.startedTick))), smooth = t * t * (3 - 2 * t);
  return lift.fromY + (lift.target * floorHeight - lift.fromY) * smooth;
}
export function insideLift(position: Vec3, y: number, interior: readonly [number, number, number, number] = liftSpec('office-tower')!.interior) {
  const [x0, z0, x1, z1] = interior;
  return position.x > x0 && position.x < x1 && position.z > -z1 && position.z < -z0 && Math.abs(position.y - y) < 0.8;
}
/** Interacciones calculadas desde la pose oficial. Nunca acepta ID de puerta o posicion del cliente. */
export class MapRuntime {
  readonly state: MapState;
  private nextUse = new Map<string, number>();
  private pauseUntil = 0;
  /** Semilla del reparto de objetos (solo Prop Hunt). */
  seed: number | undefined;
  /** Elevador de este mapa (`null` si no tiene). */
  private readonly spec: ReturnType<typeof liftSpec>;
  constructor(readonly id: MapId) { this.state = createMapState(id); this.spec = liftSpec(id); }
  private doorOf(floor: number) { return mapDoors(this.id).findIndex(d => d.nombre === `Ascensor_P${floor + 1}`); }
  remove(id: string) { this.nextUse.delete(id); this.state.lift.riders = this.state.lift.riders.filter(r => r !== id); }
  /** Sólidos sin el fuselaje estacionado (para volar y para soltar la llave). */
  solidsWithoutHeli(tick: number) { return mapSolids(this.id, { ...this.state, heli: undefined }, tick, this.seed); }
  /** Helicóptero: subir, volar, disparar y bajar. */
  fly(players: readonly ArenaPlayer[], inputs: ReadonlyMap<string, PlayerInput>, tick: number, combat: Pick<HeliWorld, 'hitBox' | 'rayPlayer' | 'strike'>) {
    const heli = this.state.heli, spawn = heliSpawn(this.id);
    if (!heli || !spawn) return;
    // Sin el propio aparato entre los obstáculos.
    const solids = this.solidsWithoutHeli(tick);
    stepHeli(heli, spawn, players, inputs, { ...combat, solids, keyHolder: this.state.key?.holder, shatter: (from, to) => this.shatter(from, to) }, tick);
  }
  /** El helicóptero como blanco de balas y golpes (null si no hay uno entero). */
  vehicle(by: string, tick: number) {
    const heli = this.state.heli;
    if (!heli || heli.wreck || !heli.health) return null;
    return {
      /** Distancia hasta el fuselaje, si está dentro del alcance. */
      trace: (origin: Vec3, direction: Vec3, max: number) => rayHeli(heli, origin, direction, max + 0.02),
      damage: (amount: number) => damageHeli(heli, amount, by, tick)
    };
  }
  /** Explosión de taza granada contra el helicóptero. */
  blastHeli(center: Vec3, radius: number, amount: number, by: string, tick: number) {
    const heli = this.state.heli;
    if (!heli || heli.wreck) return false;
    let best = Infinity;
    for (const { min, max } of heliBoxes(heli)) {
      const near = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) - v;
      best = Math.min(best, Math.hypot(near(center.x, min.x, max.x), near(center.y, min.y, max.y), near(center.z, min.z, max.z)));
    }
    return best < radius && damageHeli(heli, amount * (1 - best / radius), by, tick);
  }
  /** Rompe los cristales que toca una bala o un golpe (el segmento de `from` a `to`). */
  shatter(from: Vec3, to: Vec3) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, length = Math.hypot(dx, dy, dz);
    if (length < 1e-6) return;
    const direction = { x: dx / length, y: dy / length, z: dz / length };
    for (const [i, pane] of mapPanes(this.id).entries())
      if (!this.state.broken.includes(i) && rayBox(from, direction, pane.box, length + 0.05) !== null) this.state.broken.push(i);
  }
  /** Rompe los cristales alcanzados por una explosión. */
  blast(center: Vec3, radius: number) {
    for (const [i, pane] of mapPanes(this.id).entries()) {
      if (this.state.broken.includes(i)) continue;
      const { min, max } = pane.box, near = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) - v;
      if (Math.hypot(near(center.x, min.x, max.x), near(center.y, min.y, max.y), near(center.z, min.z, max.z)) <= radius) this.state.broken.push(i);
    }
  }
  solids(tick: number) { return mapSolids(this.id, this.state, tick, this.seed); }
  /** Lado hacia el que gira la puerta: se aleja de quien la empuja; si ahí hay alguien parado, prueba el otro; si no cabe en ninguno, no abre. */
  private swingSide(index: number, players: readonly ArenaPlayer[], opener?: ArenaPlayer): 1 | -1 | null {
    const plane = doorPlane(mapDoors(this.id)[index]!); if (!plane) return 1;
    const at = opener ? opener.state.position[plane.axis] - plane.plane : 0;
    const away = Math.abs(at) < 1e-3 ? plane.swing : (at > 0 ? -1 : 1);
    for (const toward of [away, -away] as const) {
      const near = plane.plane, far = plane.plane + toward * plane.width;
      const zone = plane.axis === 'x'
        ? { id: 'door-swing', min: { x: Math.min(near, far), y: plane.minY, z: plane.span[0] }, max: { x: Math.max(near, far), y: plane.maxY, z: plane.span[1] } }
        : { id: 'door-swing', min: { x: plane.span[0], y: plane.minY, z: Math.min(near, far) }, max: { x: plane.span[1], y: plane.maxY, z: Math.max(near, far) } };
      const blocked = players.some(p => p.id !== opener?.id && p.combat.alive && !canOccupy(p.state.position, p.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight, [zone]));
      if (!blocked) return toward === plane.swing ? 1 : -1;
    }
    return null;
  }
  private toggle(index: number, tick: number, players: readonly ArenaPlayer[], opener?: ArenaPlayer) {
    const d = this.state.doors[index]!;
    if (tick - d.changedTick < ticks(config.doorSeconds) && d.changedTick !== 0) return false;
    if (d.open) {
      const box = sourceBox(mapDoors(this.id)[index]!.caja, 'door');
      if (players.some(p => p.combat.alive && !canOccupy(p.state.position, p.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight, [box]))) return false;
    }
    if (!d.open) { const side = this.swingSide(index, players, opener); if (side === null) return false; d.side = side; }
    d.open = !d.open; d.changedTick = tick; return true;
  }
  private request(floor: number, tick: number, players: readonly ArenaPlayer[]) {
    const lift = this.state.lift;
    if (lift.target === null && lift.floor === floor) {
      const index = this.doorOf(floor);
      if (!this.state.doors[index]!.open) this.toggle(index, tick, players);
      return;
    }
    if (lift.target !== floor && !lift.queue.includes(floor)) lift.queue.push(floor);
  }
  use(player: ArenaPlayer, input: PlayerInput, tick: number, players: readonly ArenaPlayer[]) {
    if (!mapDoors(this.id).length || !player.connected || !player.combat.alive || (!input.interact && input.liftFloor === null) || tick < (this.nextUse.get(player.id) ?? 0)) return;
    this.nextUse.set(player.id, tick + ticks(0.25));
    const lift = this.state.lift, p = player.state.position;
    if (this.spec && input.liftFloor !== null && input.liftFloor < this.spec.floors && insideLift(p, lift.y, this.spec.interior)) { this.request(input.liftFloor, tick, players); return; }
    if (!input.interact) return;
    const eye = { ...p, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset };
    const dir = { x: Math.sin(input.yaw) * Math.cos(input.pitch), y: -Math.sin(input.pitch), z: Math.cos(input.yaw) * Math.cos(input.pitch) };
    // Botones reales, con linea de vision; los de cabina se trasladan con ella.
    for (const button of this.spec?.botones ?? []) {
      const pos = sourcePoint(button.pos), y = pos.y + (button.tipo === 'cabina' ? lift.y : 0);
      if (button.tipo === 'cabina' && !insideLift(p, lift.y, this.spec!.interior)) continue;
      if (dir.x * button.normal[0]! >= 0) continue;
      const box = { id: 'button', min: { x: pos.x-0.025, y: y-0.13, z: pos.z-0.18 }, max: { x: pos.x+0.025, y: y+0.13, z: pos.z+0.18 } };
      const distance = rayBox(eye, dir, box, config.buttonReach);
      if (distance !== null && !this.solids(tick).some(s => { const hit = rayBox(eye, dir, s, distance); return hit !== null && hit < distance - 0.06; })) { this.request(button.piso, tick, players); return; }
    }
    let nearest = -1, distance: number = config.reach;
    for (const [i, door] of mapDoors(this.id).entries()) {
      if (door.tipo === 'corrediza' && !this.spec) continue;
      const pos = sourcePoint(door.centro), d = Math.hypot(pos.x-p.x, pos.z-p.z);
      if (Math.abs(pos.y-eye.y) > 1.2 || d >= distance) continue;
      // No activar puertas a traves de un muro intermedio.
      const delta = { x: pos.x-eye.x, y: pos.y-eye.y, z: pos.z-eye.z }, length = Math.hypot(delta.x, delta.y, delta.z);
      const direction = { x: delta.x/length, y: delta.y/length, z: delta.z/length };
      if (maps[this.id].solids.some(s => { const hit = rayBox(eye, direction, s, length); return hit !== null && hit < length - 0.1; })) continue;
      distance = d; nearest = i;
    }
    if (nearest < 0) return;
    const door = mapDoors(this.id)[nearest]!;
    if (door.tipo === 'corrediza') this.request(door.piso, tick, players);
    else this.toggle(nearest, tick, players, player);
  }
  update(tick: number, players: readonly ArenaPlayer[]) {
    const spec = this.spec; if (!spec) return;
    const lift = this.state.lift;
    lift.riders = lift.riders.filter(id => players.some(p => p.id === id && p.combat.alive));
    if (lift.target !== null) {
      const t = Math.min(1, (tick-lift.startedTick) / Math.max(1, lift.arriveTick-lift.startedTick));
      lift.y = liftHeight(lift, tick, spec.floorHeight);
      if (t === 1) {
        lift.floor = lift.target; lift.target = null;
        this.toggle(this.doorOf(lift.floor), tick, players); this.pauseUntil = tick + ticks(config.doorSeconds + config.elevatorPauseSeconds);
      }
    } else if (lift.queue.length && tick >= this.pauseUntil) {
      const index = this.doorOf(lift.floor), door = this.state.doors[index]!;
      if (lift.queue[0] === lift.floor) { lift.queue.shift(); this.request(lift.floor, tick, players); }
      else if (door.open) { if (this.toggle(index, tick, players)) this.pauseUntil = tick + ticks(config.doorSeconds); }
      else if (tick-door.changedTick >= ticks(config.doorSeconds)) {
        lift.target = lift.queue.shift()!; lift.fromY = lift.y; lift.startedTick = tick;
        lift.arriveTick = tick + ticks(Math.abs(lift.target-lift.floor)*config.elevatorSecondsPerFloor + config.elevatorBaseSeconds);
        lift.riders = players.filter(p => p.combat.alive && insideLift(p.state.position, lift.y, spec.interior)).map(p => p.id);
      }
    }
  }
  /** Quien va en la cabina se mueve dentro de ella, pero sube y baja con ella. */
  carry(player: ArenaPlayer, input: MovementInput, phase?: HuntState['phase']): boolean {
    const lift = this.state.lift;
    if (!lift.riders.includes(player.id)) return false;
    player.state = rideMove(player, phase, player.state, input, lift.y + (this.spec?.baseY ?? 0), this.spec?.interior);
    if (lift.target === null) lift.riders = lift.riders.filter(id => id !== player.id);
    return true;
  }
}
