import { maps, isTower, isHuntMap, mapDoors, mapLift, mapPanes, sourceBox, sourcePoint, mapInteractionConfig as config } from '@office/game-config/maps';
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
import { rayBox } from './geometry';
import { layoutProps } from './prop-layout';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
export function createMapState(id: MapId): MapState {
  const base = mapLift(id)?.levels[0] ?? 0;
  return { doors: mapDoors(id).map(() => ({ open: false, changedTick: 0, side: 1 as const })), broken: [],
    lift: { floor: 0, y: base, target: null, fromY: base, toY: base, startedTick: 0, arriveTick: 0, queue: [], riders: [] } };
}
export function mapSolids(id: MapId, state: MapState, tick: number, seed?: number): BoxCollider[] {
  const props = isHuntMap(id) && seed !== undefined ? layoutProps(seed, id).map(p => p.box) : [];
  const panes = mapPanes(id).filter((_, i) => !state.broken.includes(i)).map(p => p.box);
  // Piso de la cabina cuando está detenida (mientras se mueve, a quien va dentro lo lleva `carry`). El edificio ya trae el suyo.
  const lift = isTower(id) ? null : mapLift(id), cabin: BoxCollider[] = [];
  if (lift && state.lift.target === null) {
    const [x0, z0, x1, z1] = lift.interior as [number, number, number, number];
    cabin.push({ id: 'cabin-floor', min: { x: x0 - 0.3, y: state.lift.y - 0.1, z: -z1 }, max: { x: x1, y: state.lift.y, z: -z0 } });
  }
  return [...maps[id].solids, ...props, ...panes, ...cabin, ...mapDoors(id).flatMap((door, i) => {
    const d = state.doors[i]!;
    return !d.open || tick - d.changedTick < ticks(config.doorSeconds) ? [sourceBox(door.caja, door.nombre)] : [];
  })];
}
/** Altura de la cabina en un instante (puede ser fraccionario): sale de la misma fórmula que usa el servidor, para dibujarla fluida entre snapshots. */
export function liftHeight(lift: { y: number; fromY: number; toY: number; target: number | null; startedTick: number; arriveTick: number }, tick: number): number {
  if (lift.target === null) return lift.y;
  const t = Math.max(0, Math.min(1, (tick - lift.startedTick) / Math.max(1, lift.arriveTick - lift.startedTick))), smooth = t * t * (3 - 2 * t);
  return lift.fromY + (lift.toY - lift.fromY) * smooth;
}
export function insideLift(position: Vec3, y: number, id: MapId = 'office-tower') {
  const interior = mapLift(id)?.interior; if (!interior) return false;
  const [x0, z0, x1, z1] = interior as [number, number, number, number];
  return position.x > x0 && position.x < x1 && position.z > -z1 && position.z < -z0 && Math.abs(position.y - y) < 0.8;
}
/** Interacciones calculadas desde la pose oficial. Nunca acepta ID de puerta o posicion del cliente. */
export class MapRuntime {
  readonly state: MapState;
  private nextUse = new Map<string, number>();
  private pauseUntil = 0;
  /** Semilla del reparto de objetos (solo Prop Hunt). */
  seed: number | undefined;
  constructor(readonly id: MapId) { this.state = createMapState(id); }
  remove(id: string) { this.nextUse.delete(id); this.state.lift.riders = this.state.lift.riders.filter(r => r !== id); }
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
  private liftDoor(floor: number) { return mapDoors(this.id).findIndex(d => d.nombre === `Ascensor_P${floor + 1}`); }
  private request(floor: number, tick: number, players: readonly ArenaPlayer[]) {
    const lift = this.state.lift;
    if (floor >= (mapLift(this.id)?.levels.length ?? 0)) return;
    if (lift.target === null && lift.floor === floor) {
      const index = this.liftDoor(floor);
      if (!this.state.doors[index]!.open) this.toggle(index, tick, players);
      return;
    }
    if (lift.target !== floor && !lift.queue.includes(floor)) lift.queue.push(floor);
  }
  use(player: ArenaPlayer, input: PlayerInput, tick: number, players: readonly ArenaPlayer[]) {
    if (!mapDoors(this.id).length || !player.connected || !player.combat.alive || (!input.interact && input.liftFloor === null) || tick < (this.nextUse.get(player.id) ?? 0)) return;
    this.nextUse.set(player.id, tick + ticks(0.25));
    const lift = this.state.lift, p = player.state.position;
    const spec = mapLift(this.id);
    if (spec && input.liftFloor !== null && insideLift(p, lift.y, this.id)) { this.request(input.liftFloor, tick, players); return; }
    if (!input.interact) return;
    const eye = { ...p, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset };
    const dir = { x: Math.sin(input.yaw) * Math.cos(input.pitch), y: -Math.sin(input.pitch), z: Math.cos(input.yaw) * Math.cos(input.pitch) };
    // Botones reales, con linea de vision; los de cabina se trasladan con ella.
    for (const button of spec?.botones ?? []) {
      const pos = sourcePoint(button.pos), y = pos.y + (button.tipo === 'cabina' ? lift.y - spec!.levels[0]! : 0);
      if (button.tipo === 'cabina' && !insideLift(p, lift.y, this.id)) continue;
      if (dir.x * button.normal[0]! >= 0) continue;
      const box = { id: 'button', min: { x: pos.x-0.025, y: y-0.13, z: pos.z-0.18 }, max: { x: pos.x+0.025, y: y+0.13, z: pos.z+0.18 } };
      const distance = rayBox(eye, dir, box, config.buttonReach);
      if (distance !== null && !this.solids(tick).some(s => { const hit = rayBox(eye, dir, s, distance); return hit !== null && hit < distance - 0.06; })) { this.request(button.piso, tick, players); return; }
    }
    let nearest = -1, distance: number = config.reach;
    for (const [i, door] of mapDoors(this.id).entries()) {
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
    const spec = mapLift(this.id); if (!spec) return;
    const lift = this.state.lift;
    lift.riders = lift.riders.filter(id => players.some(p => p.id === id && p.combat.alive));
    if (lift.target !== null) {
      const t = Math.min(1, (tick-lift.startedTick) / Math.max(1, lift.arriveTick-lift.startedTick));
      lift.y = liftHeight(lift, tick);
      if (t === 1) {
        lift.floor = lift.target; lift.target = null;
        const index = this.liftDoor(lift.floor);
        this.toggle(index, tick, players); this.pauseUntil = tick + ticks(config.doorSeconds + config.elevatorPauseSeconds);
      }
    } else if (lift.queue.length && tick >= this.pauseUntil) {
      const index = this.liftDoor(lift.floor), door = this.state.doors[index]!;
      if (lift.queue[0] === lift.floor) { lift.queue.shift(); this.request(lift.floor, tick, players); }
      else if (door.open) { if (this.toggle(index, tick, players)) this.pauseUntil = tick + ticks(config.doorSeconds); }
      else if (tick-door.changedTick >= ticks(config.doorSeconds)) {
        lift.target = lift.queue.shift()!; lift.fromY = lift.y; lift.toY = spec.levels[lift.target]!; lift.startedTick = tick;
        lift.arriveTick = tick + ticks(Math.abs(lift.target-lift.floor)*config.elevatorSecondsPerFloor + config.elevatorBaseSeconds);
        lift.riders = players.filter(p => p.combat.alive && insideLift(p.state.position, lift.y, this.id)).map(p => p.id);
      }
    }
  }
  /** Quien va en la cabina se mueve dentro de ella, pero sube y baja con ella. */
  carry(player: ArenaPlayer, input: MovementInput, phase?: HuntState['phase']): boolean {
    const lift = this.state.lift;
    if (!lift.riders.includes(player.id)) return false;
    player.state = rideMove(player, phase, player.state, input, lift.y, mapLift(this.id)!.interior);
    if (lift.target === null) lift.riders = lift.riders.filter(id => id !== player.id);
    return true;
  }
}
