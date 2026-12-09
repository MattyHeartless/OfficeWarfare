import { combatConfig, fpsConfig, movementConfig, networkConfig, weaponSlots, weaponStats } from '@office/game-config';
import { rayBox, lookDirection } from './geometry';
import { hitBox } from './hunt-rules';
import type { PropHunt } from './prop-hunt';
export { rayBox };
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, CombatState, PlayerInput } from '@office/protocol';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
export function createCombatState(tick = 0): CombatState {
  const first = weaponStats[weaponSlots[0]];
  return { health: combatConfig.maxHealth, alive: true, ammo: first.magazineSize, weapon: first.id,
    stash: { 'ow-2000': { ammo: weaponStats['ow-2000'].magazineSize, reserve: weaponStats['ow-2000'].reserveAmmo }, 'ow-m4': { ammo: weaponStats['ow-m4'].magazineSize, reserve: weaponStats['ow-m4'].reserveAmmo } },
    reserve: first.reserveAmmo, state: 'Equipping', readyTick: tick + ticks(first.equipSeconds),
    respawnTick: 0, protectedUntilTick: tick + ticks(combatConfig.spawnProtectionSeconds), fireHeld: false, grenadeReadyTick: 0,
    shots: 0, reloads: 0, eliminations: 0, deaths: 0, lastShot: null, lastElimination: null, lastDamage: null };
}
function beginReload(c: CombatState, tick: number) {
  const weapon = weaponStats[c.weapon];
  c.state = 'Reloading'; c.readyTick = tick + ticks(c.ammo === 0 ? weapon.reloadEmptySeconds : weapon.reloadSeconds); c.reloads++;
}
/** Solo el mundo oficial invoca este paso. No recibe posicion, objetivo ni dano del cliente. */
export function stepCombat(player: ArenaPlayer, input: PlayerInput | undefined, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt) {
  const c = player.combat;
  if (!c.alive) return;
  // En Prop Hunt solo disparan los cazadores, y solo durante la cacería.
  if (hunt && (player.role !== 'hunter' || hunt.state.phase !== 'hunting')) { if (input) c.fireHeld = input.fire; return; }
  // Cambio de arma (teclas 1 y 2): no se puede en plena recarga. Cada arma conserva su munición.
  const wanted = input ? weaponSlots[input.slot - 1] : undefined;
  if (input && wanted && wanted !== c.weapon && c.state !== 'Reloading') {
    c.stash[c.weapon] = { ammo: c.ammo, reserve: c.reserve };
    const next = c.stash[wanted];
    c.weapon = wanted; c.ammo = next.ammo; c.reserve = next.reserve;
    c.state = 'Equipping'; c.readyTick = tick + ticks(weaponStats[wanted].equipSeconds); c.fireHeld = input.fire;
    return;
  }
  const w = weaponStats[c.weapon];
  if (c.state === 'Reloading') {
    if (tick < c.readyTick) { if (input) c.fireHeld = input.fire; return; }
    const amount = Math.min(w.magazineSize - c.ammo, c.reserve); c.ammo += amount; if (!hunt) c.reserve -= amount;
    c.state = 'Idle';
  }
  if (tick < c.readyTick) { if (input) c.fireHeld = input.fire; return; }
  c.state = c.ammo === 0 ? 'Empty' : input?.sprint && !input.aim ? 'Sprinting' : input?.aim ? 'Aiming' : 'Idle';
  // Tras la última bala se respeta su cadencia/animación y se recarga aunque se suelte el gatillo.
  if (c.ammo === 0 && c.reserve > 0 && player.connected) {
    if (input) c.fireHeld = input.fire;
    beginReload(c, tick); return;
  }
  if (!input || !player.connected) return;
  // La pistola dispara una vez por clic; el rifle sigue mientras se mantenga.
  const pressed = w.fireType === 'auto' ? input.fire : input.fire && !c.fireHeld; c.fireHeld = input.fire;
  if (input.reload && c.ammo < w.magazineSize && c.reserve > 0) {
    beginReload(c, tick); return;
  }
  if (!pressed || !c.ammo || c.state === 'Sprinting') return;
  c.protectedUntilTick = 0; c.ammo--; c.shots++; c.state = 'Firing'; c.readyTick = tick + ticks(1 / w.shotsPerSecond);
  const p = player.state.position;
  const origin = { x: p.x, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset, z: p.z };
  const direction = lookDirection(player.yaw, player.pitch);
  let distance: number = w.range, target: ArenaPlayer | null = null;
  for (const solid of solids) { const hit = rayBox(origin, direction, solid, distance); if (hit !== null && hit < distance) distance = hit; }
  for (const other of players) {
    if (other.id === player.id || !other.connected || !other.combat.alive || (hunt && other.role !== 'hidden')) continue;
    const hit = rayBox(origin, direction, hitBox(other), distance);
    if (hit !== null && hit < distance) { distance = hit; target = other; }
  }
  let damage = 0;
  if (target && (hunt || tick >= target.combat.protectedUntilTick)) {
    damage = Math.min(w.damage, target.combat.health); target.combat.health -= damage;
    if (damage > 0) target.combat.lastDamage = { tick, origin: { ...origin }, amount: damage };
    if (target.combat.health === 0) {
      target.combat.alive = false; target.combat.deaths++; target.combat.respawnTick = tick + ticks(combatConfig.respawnSeconds);
      target.combat.lastElimination = { tick, byId: player.id, byName: player.name, cause: 'shot' };
      target.combat.state = 'Empty'; player.combat.eliminations++;
      hunt?.found(target, player, tick);
    }
  }
  c.lastShot = { tick, origin, point: { x: origin.x+direction.x*distance, y: origin.y+direction.y*distance, z: origin.z+direction.z*distance }, targetId: target?.id ?? null, damage };
}
