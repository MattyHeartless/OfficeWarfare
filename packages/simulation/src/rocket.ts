import { combatConfig, fpsConfig, movementConfig, networkConfig, rocketConfig as config } from '@office/game-config';
import type { ArenaPlayer, RocketState } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { applyDamage } from './combat';
import { lookDirection, rayBox } from './geometry';
import { hitBox, rayPlayer } from './hunt-rules';
import type { MapRuntime } from './map-runtime';
import type { PropHunt } from './prop-hunt';

const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
interface Live extends RocketState { direction: Vec3; remaining: number; removeTick: number }

/** Cohetes de la bazooka. Vuelo, impacto y explosión se deciden solo aquí, en el servidor. */
export class RocketSystem {
  private live: Live[] = [];
  private nextId = 1;
  get list(): RocketState[] { return this.live.map(({ id, owner, position, velocity, exploded }) => ({ id, owner, position: { ...position }, velocity: { ...velocity }, exploded })); }
  clear() { this.live = []; }
  /** Sale desde los ojos, hacia donde mira quien dispara. */
  launch(player: ArenaPlayer, range: number) {
    if (this.live.length >= config.maxActive) return;
    const p = player.state.position, direction = lookDirection(player.yaw, player.pitch);
    const position = { x: p.x, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset, z: p.z };
    this.live.push({ id: this.nextId++, owner: player.id, position, direction, exploded: false, remaining: range, removeTick: Number.MAX_SAFE_INTEGER,
      velocity: { x: direction.x * config.speed, y: direction.y * config.speed, z: direction.z * config.speed } });
  }
  step(players: readonly ArenaPlayer[], environment: MapRuntime, tick: number, hunt?: PropHunt) {
    for (const rocket of this.live) {
      if (rocket.exploded) continue;
      const travel = Math.min(config.speed * fpsConfig.stepSeconds, rocket.remaining);
      let nearest = travel, hit = false, direct: ArenaPlayer | null = null, metal = false;
      for (const solid of environment.solids(tick)) { const at = rayBox(rocket.position, rocket.direction, solid, nearest); if (at !== null && at <= nearest) { nearest = at; hit = true; } }
      for (const other of players) {
        if (other.id === rocket.owner || !other.connected || !other.combat.alive || (hunt && other.role !== 'hidden')) continue;
        const at = rayPlayer(rocket.position, rocket.direction, other, nearest);
        if (at !== null && at <= nearest) { nearest = at; direct = other; hit = true; }
      }
      // El helicóptero estacionado también es un sólido: por eso basta con que esté a la misma distancia.
      const fuselage = environment.vehicle(rocket.owner, tick)?.trace(rocket.position, rocket.direction, nearest) ?? null;
      if (fuselage !== null && fuselage <= nearest + 0.02) { nearest = Math.min(nearest, fuselage); metal = true; hit = true; direct = null; }
      const { position: p, direction: d } = rocket;
      rocket.position = { x: p.x + d.x * nearest, y: p.y + d.y * nearest, z: p.z + d.z * nearest };
      rocket.remaining -= nearest;
      if (hit || rocket.remaining <= 1e-6) this.explode(rocket, players, environment, tick, direct, metal, hunt);
    }
    this.live = this.live.filter((rocket) => tick < rocket.removeTick);
  }
  private explode(rocket: Live, players: readonly ArenaPlayer[], environment: MapRuntime, tick: number, direct: ArenaPlayer | null, metal: boolean, hunt?: PropHunt) {
    rocket.exploded = true; rocket.velocity = { x: 0, y: 0, z: 0 }; rocket.removeTick = tick + ticks(config.lingerSeconds);
    const at = rocket.position, d = rocket.direction;
    // Un paso atrás del punto de impacto, para que la pared que se golpeó no tape la explosión.
    const center = { x: at.x - d.x * 0.15, y: at.y - d.y * 0.15, z: at.z - d.z * 0.15 };
    environment.blast(at, config.blastRadius * 0.6);
    const solids = environment.solids(tick), owner = players.find((p) => p.id === rocket.owner);
    const heli = metal ? environment.vehicle(rocket.owner, tick)?.damage(config.vehicleDamage) : environment.blastHeli(center, config.blastRadius, config.vehicleSplash, rocket.owner, tick);
    if (heli && owner) owner.combat.hitTick = tick;
    for (const target of players) {
      if (!target.connected || !target.combat.alive || (hunt && target.role !== 'hidden')) continue;
      const isOwner = target.id === rocket.owner;
      if (!hunt && !isOwner && tick < target.combat.protectedUntilTick) continue;
      const box = hitBox(target), clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
      const near = { x: clamp(center.x, box.min.x, box.max.x), y: clamp(center.y, box.min.y, box.max.y), z: clamp(center.z, box.min.z, box.max.z) };
      const mid = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
      const distance = Math.hypot(near.x - center.x, near.y - center.y, near.z - center.z);
      const sees = (to: Vec3) => {
        const v = { x: to.x - center.x, y: to.y - center.y, z: to.z - center.z }, length = Math.hypot(v.x, v.y, v.z);
        if (length < 0.2) return true;
        return !solids.some((solid) => { const h = rayBox(center, { x: v.x / length, y: v.y / length, z: v.z / length }, solid, length); return h !== null && h < length - 0.15; });
      };
      let damage = 0;
      if (target === direct) damage = 150;
      else if (distance <= config.blastRadius && (sees(near) || sees(mid))) damage = Math.round(config.minDamage + (config.maxDamage - config.minDamage) * (1 - distance / config.blastRadius));
      if (isOwner) damage = Math.round(damage * config.selfDamageFactor);
      if (damage <= 0 || applyDamage(target, damage, tick, center) <= 0) continue;
      if (owner && !isOwner) owner.combat.hitTick = tick;
      if (target.combat.health > 0) continue;
      target.combat.alive = false; target.combat.deaths++; target.combat.state = 'Empty';
      target.combat.lastElimination = owner ? { tick, byId: owner.id, byName: owner.name, cause: 'shot', weapon: config.weapon } : null;
      target.combat.respawnTick = tick + ticks(combatConfig.respawnSeconds);
      if (owner && !isOwner) { owner.combat.eliminations++; hunt?.found(target, owner, tick); }
    }
  }
}
