import { combatConfig, fpsConfig, grenadeConfig, pickupConfig, movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, GrenadeState, PlayerInput } from '@office/protocol';
import { sweepAxis } from './collision';
import { lookDirection, rayBox } from './geometry';
import { hitBox } from './hunt-rules';
import { applyDamage } from './combat';
import type { PropHunt } from './prop-hunt';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
const dt = 1 / networkConfig.simulationHz;
type Vec = { x: number; y: number; z: number };
interface Live extends GrenadeState { explodeTick: number; removeTick: number; bornTick: number }
/**
 * Taza granada. Lanzamiento, rebotes y explosión se deciden solo aquí, en el servidor.
 * El cliente recibe posición y velocidad para dibujarla; nunca manda daño ni posición.
 */
export class GrenadeSystem {
  private live: Live[] = [];
  private pending: { owner: string; releaseTick: number }[] = [];
  private nextId = 1;
  /** Lo que viaja en el snapshot. */
  get list(): GrenadeState[] { return this.live.map(({ explodeTick, removeTick, bornTick, ...state }) => state); }
  clear() { this.live = []; this.pending = []; }
  remove(owner: string) { this.pending = this.pending.filter(p => p.owner !== owner); }
  /** Cada 20 s se recarga 1 taza, hasta el tope. */
  recharge(player: ArenaPlayer, tick: number) {
    const c = player.combat;
    if (!c.alive || c.mugs >= pickupConfig.mug.cap || tick < c.grenadeReadyTick) return;
    c.mugs++; c.grenadeReadyTick = c.mugs >= pickupConfig.mug.cap ? 0 : tick + ticks(pickupConfig.mug.rechargeSeconds);
  }
  /** G: empieza el lanzamiento si hay taza lista. La taza sale a los `releaseSeconds`, como el gesto de la mano. */
  request(player: ArenaPlayer, input: PlayerInput | undefined, tick: number, hunt?: PropHunt) {
    const c = player.combat;
    if (!input?.grenade || !c.alive || !player.connected || c.mugs <= 0 || this.pending.some(p => p.owner === player.id)) return;
    if (hunt && (player.role !== 'hunter' || hunt.state.phase !== 'hunting')) return;
    if (this.live.length + this.pending.length >= grenadeConfig.maxActive) return;
    // Con el inventario lleno empieza a correr la recarga de la siguiente taza.
    if (c.mugs >= pickupConfig.mug.cap) c.grenadeReadyTick = tick + ticks(pickupConfig.mug.rechargeSeconds);
    c.mugs--;
    c.protectedUntilTick = 0;
    this.pending.push({ owner: player.id, releaseTick: tick + ticks(grenadeConfig.releaseSeconds) });
  }
  step(players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt) {
    const byId = new Map(players.map(p => [p.id, p]));
    for (const throwing of this.pending.filter(p => tick >= p.releaseTick)) {
      const owner = byId.get(throwing.owner);
      if (owner?.combat.alive) this.release(owner, tick);
    }
    this.pending = this.pending.filter(p => tick < p.releaseTick);
    for (const g of this.live) {
      if (g.exploded) continue;
      this.move(g, solids);
      if (tick >= g.explodeTick || this.touchesPlayer(g, players, tick, hunt)) this.explode(g, players, solids, tick, hunt);
    }
    this.live = this.live.filter(g => tick < g.removeTick);
  }
  private release(owner: ArenaPlayer, tick: number) {
    const p = owner.state.position, eyeY = p.y + (owner.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset;
    const d = lookDirection(owner.yaw, owner.pitch - grenadeConfig.throwLift);
    const length = Math.hypot(d.x, d.y, d.z), v = grenadeConfig.throwSpeed, k = grenadeConfig.inheritVelocity;
    const position = { x: p.x + d.x * 0.4, y: eyeY + d.y * 0.4, z: p.z + d.z * 0.4 };
    this.live.push({
      id: this.nextId++, owner: owner.id, position, bounces: 0, exploded: false,
      velocity: { x: d.x / length * v + owner.state.velocity.x * k, y: d.y / length * v, z: d.z / length * v + owner.state.velocity.z * k },
      bornTick: tick, explodeTick: tick + ticks(grenadeConfig.fuseSeconds), removeTick: Number.MAX_SAFE_INTEGER
    });
  }
  /** Movimiento por eje contra los sólidos del mapa, con rebote y fricción. */
  private move(g: Live, solids: readonly BoxCollider[]) {
    const r = grenadeConfig.radius, v = g.velocity;
    v.y += grenadeConfig.gravity * dt;
    let bounced = false;
    for (const axis of ['x', 'y', 'z'] as const) {
      const delta = v[axis] * dt;
      const from = { x: g.position.x, y: g.position.y - r, z: g.position.z };
      const result = sweepAxis(from, r * 2, axis, delta, solids, r);
      g.position[axis] = axis === 'y' ? result.position.y + r : result.position[axis];
      if (!result.hit) continue;
      if (Math.abs(v[axis]) > 1.2) bounced = true;
      v[axis] *= -grenadeConfig.restitution;
      if (axis === 'y') { v.x *= grenadeConfig.friction; v.z *= grenadeConfig.friction; if (Math.abs(v.y) < 0.8) v.y = 0; }
    }
    if (bounced) g.bounces++;
  }
  private touchesPlayer(g: Live, players: readonly ArenaPlayer[], tick: number, hunt?: PropHunt) {
    const r = grenadeConfig.radius, p = g.position;
    return players.some(other => {
      if (!other.combat.alive || (hunt && other.role !== 'hidden')) return false;
      if (other.id === g.owner && tick - g.bornTick < ticks(0.4)) return false;
      const box = hitBox(other);
      return p.x > box.min.x - r && p.x < box.max.x + r && p.y > box.min.y - r && p.y < box.max.y + r && p.z > box.min.z - r && p.z < box.max.z + r;
    });
  }
  private explode(g: Live, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt) {
    g.exploded = true; g.velocity = { x: 0, y: 0, z: 0 }; g.removeTick = tick + ticks(grenadeConfig.lingerSeconds);
    const owner = players.find(p => p.id === g.owner), center = g.position, lifted = { x: center.x, y: center.y + 0.1, z: center.z };
    for (const target of players) {
      if (!target.combat.alive || (hunt && target.role !== 'hidden')) continue;
      const isOwner = target.id === g.owner;
      if (!hunt && !isOwner && tick < target.combat.protectedUntilTick) continue;
      const box = hitBox(target);
      const near = { x: Math.min(Math.max(center.x, box.min.x), box.max.x), y: Math.min(Math.max(center.y, box.min.y), box.max.y), z: Math.min(Math.max(center.z, box.min.z), box.max.z) };
      const distance = Math.hypot(near.x - center.x, near.y - center.y, near.z - center.z);
      if (distance > grenadeConfig.blastRadius) continue;
      const mid = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
      if (!this.sees(lifted, near, solids) && !this.sees(lifted, mid, solids)) continue;
      const falloff = 1 - distance / grenadeConfig.blastRadius;
      let damage = Math.round(grenadeConfig.minDamage + (grenadeConfig.maxDamage - grenadeConfig.minDamage) * falloff);
      if (isOwner) damage = Math.round(damage * grenadeConfig.selfDamageFactor);
      if (applyDamage(target, damage, tick, center) <= 0) continue;
      if (target.combat.health > 0) continue;
      target.combat.alive = false; target.combat.deaths++; target.combat.state = 'Empty';
      target.combat.lastElimination = owner ? { tick, byId: owner.id, byName: owner.name, cause: 'grenade' } : null;
      target.combat.respawnTick = tick + ticks(combatConfig.respawnSeconds);
      if (owner && !isOwner) { owner.combat.eliminations++; hunt?.found(target, owner, tick); }
    }
  }
  /** Hay línea libre entre las dos posiciones: ningún muro ni puerta en medio. */
  private sees(from: Vec, to: Vec, solids: readonly BoxCollider[]) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, length = Math.hypot(dx, dy, dz);
    if (length < 1e-6) return true;
    const direction = { x: dx / length, y: dy / length, z: dz / length };
    return !solids.some(solid => { const hit = rayBox(from, direction, solid, length); return hit !== null && hit < length - 0.15; });
  }
}
