import { combatConfig, fpsConfig, grenadeConfig, jugConfig, pickupConfig, movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, GrenadeState, PlayerInput } from '@office/protocol';
import { sweepAxis } from './collision';
import { lookDirection, rayBox } from './geometry';
import { hitBox } from './hunt-rules';
import { applyDamage } from './combat';
import { cloneBox } from './clones';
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
  private pending: { owner: string; releaseTick: number; kind: 'mug' | 'jug' }[] = [];
  private nextId = 1;
  /** Lo que viaja en el snapshot. */
  get list(): GrenadeState[] { return this.live.map(({ explodeTick, removeTick, bornTick, ...state }) => state); }
  clear() { this.live = []; this.pending = []; }
  ownerOf(id: number) { return this.live.find(g => g.id === id)?.owner; }
  remove(owner: string) { this.pending = this.pending.filter(p => p.owner !== owner); }
  /** Cada 20 s se recarga 1 taza, hasta el tope. */
  recharge(player: ArenaPlayer, tick: number) {
    const c = player.combat;
    if (!c.alive || c.mugs >= pickupConfig.mug.cap || tick < c.grenadeReadyTick) return;
    c.mugs++; c.grenadeReadyTick = c.mugs >= pickupConfig.mug.cap ? 0 : tick + ticks(pickupConfig.mug.rechargeSeconds);
  }
  /**
   * G o H ponen el arrojable en la mano (otra vez, o un número de arma, lo guardan); el clic lo lanza.
   * Sale a los `releaseSeconds`, como el gesto de la mano. Va antes del combate para que ese clic no dispare el arma.
   */
  request(player: ArenaPlayer, input: PlayerInput | undefined, tick: number, hunt?: PropHunt) {
    const c = player.combat;
    if (!c.alive || !player.connected || (hunt && (player.role !== 'hunter' || hunt.state.phase !== 'hunting'))) { c.held = null; return; }
    if (!input) return;
    const stock = (kind: 'mug' | 'jug') => kind === 'mug' ? c.mugs : c.jugs;
    const pick = input.grenade ? 'mug' as const : input.jug ? 'jug' as const : null;
    if (input.draw) c.held = null;
    if (pick) {
      const next = c.held === pick ? null : stock(pick) > 0 ? pick : c.held;
      // Sacar un arrojable interrumpe la recarga y el golpe.
      if (next && !c.held) { c.state = 'Idle'; c.readyTick = tick; c.swingTick = 0; }
      c.held = next;
    }
    const kind = c.held;
    if (!kind || pick || !input.fire || c.fireHeld || this.pending.some(p => p.owner === player.id)) return;
    if (this.live.length + this.pending.length >= grenadeConfig.maxActive) return;
    // Con el inventario lleno empieza a correr la recarga de la siguiente taza.
    if (kind === 'mug') { if (c.mugs >= pickupConfig.mug.cap) c.grenadeReadyTick = tick + ticks(pickupConfig.mug.rechargeSeconds); c.mugs--; }
    else c.jugs--;
    c.held = null; c.protectedUntilTick = 0;
    // El arma vuelve a la mano poco después del lanzamiento.
    c.state = 'Equipping'; c.readyTick = tick + ticks(grenadeConfig.releaseSeconds + 0.2);
    this.pending.push({ owner: player.id, releaseTick: tick + ticks(grenadeConfig.releaseSeconds), kind });
  }
  step(players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt) {
    const byId = new Map(players.map(p => [p.id, p]));
    for (const throwing of this.pending.filter(p => tick >= p.releaseTick)) {
      const owner = byId.get(throwing.owner);
      if (owner?.combat.alive) this.release(owner, solids, tick, throwing.kind);
    }
    this.pending = this.pending.filter(p => tick < p.releaseTick);
    for (const g of this.live) {
      if (g.exploded) continue;
      this.move(g, solids);
      if (tick >= g.explodeTick || this.touchesPlayer(g, players, tick, hunt)) this.explode(g, players, solids, tick, hunt);
    }
    this.live = this.live.filter(g => tick < g.removeTick);
  }
  private release(owner: ArenaPlayer, solids: readonly BoxCollider[], tick: number, kind: 'mug' | 'jug') {
    const p = owner.state.position, eyeY = p.y + (owner.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset;
    const d = lookDirection(owner.yaw, owner.pitch - grenadeConfig.throwLift);
    const v = grenadeConfig.throwSpeed, k = grenadeConfig.inheritVelocity;
    // Sale de la mano derecha (no del centro de la vista) y cruza hacia donde apunta la mira.
    const look = lookDirection(owner.yaw, owner.pitch), eye = { x: p.x, y: eyeY, z: p.z };
    let position = { x: p.x + look.x * 0.55 + Math.cos(owner.yaw) * 0.17, y: eyeY + look.y * 0.55 - 0.12, z: p.z + look.z * 0.55 - Math.sin(owner.yaw) * 0.17 };
    // Pegado a una pared, la mano quedaría del otro lado: sale junto a la cara.
    const reach = Math.hypot(position.x - eye.x, position.y - eye.y, position.z - eye.z);
    const toward = { x: (position.x - eye.x) / reach, y: (position.y - eye.y) / reach, z: (position.z - eye.z) / reach };
    if (solids.some((solid) => rayBox(eye, toward, solid, reach + grenadeConfig.radius) !== null)) position = { x: p.x + look.x * 0.2, y: eyeY + look.y * 0.2, z: p.z + look.z * 0.2 };
    const aim = { x: eye.x + d.x * 8 - position.x, y: eye.y + d.y * 8 - position.y, z: eye.z + d.z * 8 - position.z };
    const length = Math.hypot(aim.x, aim.y, aim.z);
    this.live.push({
      id: this.nextId++, owner: owner.id, position, bounces: 0, exploded: false, kind,
      velocity: { x: aim.x / length * v + owner.state.velocity.x * k, y: aim.y / length * v, z: aim.z / length * v + owner.state.velocity.z * k },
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
    const touches = (box: BoxCollider) => p.x > box.min.x - r && p.x < box.max.x + r && p.y > box.min.y - r && p.y < box.max.y + r && p.z > box.min.z - r && p.z < box.max.z + r;
    if (g.kind === 'mug' && hunt?.state.clones.some((clone) => touches(cloneBox(clone)))) return true;
    return players.some(other => {
      if (!other.combat.alive || (hunt && other.role !== 'hidden')) return false;
      if (other.id === g.owner && tick - g.bornTick < ticks(0.4)) return false;
      return touches(hitBox(other));
    });
  }
  private explode(g: Live, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt) {
    g.exploded = true; g.velocity = { x: 0, y: 0, z: 0 }; g.removeTick = tick + ticks(grenadeConfig.lingerSeconds);
    const owner = players.find(p => p.id === g.owner), center = g.position, lifted = { x: center.x, y: center.y + 0.1, z: center.z };
    // El garrafón no hace daño: moja (más fuerte cuanto más cerca) a quien lo vea sin pared en medio, incluido quien lo lanzó.
    if (g.kind === 'jug') {
      for (const target of players) {
        if (!target.combat.alive) continue;
        const p = target.state.position, head = { x: p.x, y: p.y + 1.5, z: p.z };
        const distance = Math.hypot(head.x - center.x, p.y + 0.9 - center.y, head.z - center.z);
        if (distance > jugConfig.blastRadius || !this.sees(lifted, head, solids)) continue;
        target.combat.wet = { tick, strength: Math.round(Math.min(1, 1.35 - distance / jugConfig.blastRadius) * 100) / 100 };
      }
      return;
    }
    for (const clone of hunt?.state.clones ?? []) {
      const box = cloneBox(clone);
      const near = { x: Math.min(Math.max(center.x, box.min.x), box.max.x), y: Math.min(Math.max(center.y, box.min.y), box.max.y), z: Math.min(Math.max(center.z, box.min.z), box.max.z) };
      if (Math.hypot(near.x - center.x, near.y - center.y, near.z - center.z) <= grenadeConfig.blastRadius && this.sees(lifted, near, solids)) hunt!.breakClone(clone.id);
    }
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
      if (owner && !isOwner) owner.combat.hitTick = tick;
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
