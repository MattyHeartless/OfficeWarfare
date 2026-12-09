import { combatConfig, fpsConfig, movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, CombatState, PlayerInput } from '@office/protocol';
import type { Vec3 } from '@office/shared';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
export function createCombatState(tick = 0): CombatState {
  return { health: combatConfig.maxHealth, alive: true, ammo: combatConfig.weapon.magazineSize,
    reserve: combatConfig.weapon.reserveAmmo, state: 'Equipping', readyTick: tick + ticks(combatConfig.weapon.equipSeconds),
    respawnTick: 0, protectedUntilTick: tick + ticks(combatConfig.spawnProtectionSeconds), fireHeld: false,
    shots: 0, reloads: 0, eliminations: 0, deaths: 0, lastShot: null };
}
/** Interseccion rayo/caja: devuelve la entrada mas cercana o null. */
export function rayBox(origin: Vec3, direction: Vec3, box: BoxCollider, range: number): number | null {
  let near = 0, far = range;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(direction[axis]) < 1e-9) { if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis]) return null; continue; }
    const a = (box.min[axis] - origin[axis]) / direction[axis], b = (box.max[axis] - origin[axis]) / direction[axis];
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}
export function combatCollider(player: ArenaPlayer): BoxCollider {
  const p = player.state.position, r = movementConfig.radius;
  return { id: player.id, min: { x: p.x-r, y: p.y, z: p.z-r }, max: { x: p.x+r,
    y: p.y+(player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight), z: p.z+r } };
}
/** Solo el mundo oficial invoca este paso. No recibe posicion, objetivo ni dano del cliente. */
export function stepCombat(player: ArenaPlayer, input: PlayerInput | undefined, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number) {
  const c = player.combat, w = combatConfig.weapon;
  if (!c.alive) return;
  if (c.state === 'Reloading') {
    if (tick < c.readyTick) { if (input) c.fireHeld = input.fire; return; }
    const amount = Math.min(w.magazineSize - c.ammo, c.reserve); c.ammo += amount; c.reserve -= amount;
    c.state = 'Idle';
  }
  if (tick < c.readyTick) { if (input) c.fireHeld = input.fire; return; }
  c.state = c.ammo === 0 ? 'Empty' : input?.sprint && !input.aim ? 'Sprinting' : input?.aim ? 'Aiming' : 'Idle';
  if (!input || !player.connected) return;
  const pressed = input.fire && !c.fireHeld; c.fireHeld = input.fire;
  if (input.reload && c.ammo < w.magazineSize && c.reserve > 0) {
    c.state = 'Reloading'; c.readyTick = tick + ticks(w.reloadSeconds); c.reloads++; return;
  }
  if (!pressed || !c.ammo || c.state === 'Sprinting') return;
  c.protectedUntilTick = 0; c.ammo--; c.shots++; c.state = 'Firing'; c.readyTick = tick + ticks(1 / w.shotsPerSecond);
  const p = player.state.position;
  const origin = { x: p.x, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset, z: p.z };
  const direction = { x: Math.sin(player.yaw)*Math.cos(player.pitch), y: -Math.sin(player.pitch), z: Math.cos(player.yaw)*Math.cos(player.pitch) };
  let distance: number = w.range, target: ArenaPlayer | null = null;
  for (const solid of solids) { const hit = rayBox(origin, direction, solid, distance); if (hit !== null && hit < distance) distance = hit; }
  for (const other of players) {
    if (other.id === player.id || !other.connected || !other.combat.alive) continue;
    const hit = rayBox(origin, direction, combatCollider(other), distance);
    if (hit !== null && hit < distance) { distance = hit; target = other; }
  }
  let damage = 0;
  if (target && tick >= target.combat.protectedUntilTick) {
    damage = Math.min(w.damage, target.combat.health); target.combat.health -= damage;
    if (target.combat.health === 0) {
      target.combat.alive = false; target.combat.deaths++; target.combat.respawnTick = tick + ticks(combatConfig.respawnSeconds);
      target.combat.state = 'Empty'; player.combat.eliminations++;
    }
  }
  c.lastShot = { tick, origin, point: { x: origin.x+direction.x*distance, y: origin.y+direction.y*distance, z: origin.z+direction.z*distance }, targetId: target?.id ?? null, damage };
}
