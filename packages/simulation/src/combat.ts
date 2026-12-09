import { combatConfig, grenadeConfig, fpsConfig, movementConfig, networkConfig, regenConfig, weaponSlots, weaponStats } from '@office/game-config';
import { rayBox, lookDirection } from './geometry';
import { hitBox } from './hunt-rules';
import type { PropHunt } from './prop-hunt';
export { rayBox };
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, CombatState, PlayerInput } from '@office/protocol';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
export function createCombatState(tick = 0): CombatState {
  const first = weaponStats[weaponSlots[0]];
  return { health: combatConfig.maxHealth, armor: 0, mugs: 1, alive: true, ammo: first.magazineSize, weapon: first.id,
    stash: Object.fromEntries(weaponSlots.map((id) => [id, { ammo: weaponStats[id].magazineSize, reserve: weaponStats[id].reserveAmmo }])) as CombatState['stash'],
    reserve: first.reserveAmmo, state: 'Equipping', readyTick: tick + ticks(first.equipSeconds),
    respawnTick: 0, protectedUntilTick: tick + ticks(combatConfig.spawnProtectionSeconds), fireHeld: false, grenadeReadyTick: tick + ticks(grenadeConfig.cooldownSeconds),
    shots: 0, reloads: 0, eliminations: 0, deaths: 0, lastShot: null, lastElimination: null, lastDamage: null };
}
function beginReload(c: CombatState, tick: number) {
  const weapon = weaponStats[c.weapon];
  c.state = 'Reloading'; c.readyTick = tick + ticks(c.ammo === 0 ? weapon.reloadEmptySeconds : weapon.reloadSeconds); c.reloads++;
}
/** Aplica daño: primero se gasta la armadura y lo que sobra baja la vida. Devuelve el daño total absorbido (armadura + vida). */
export function applyDamage(target: ArenaPlayer, amount: number, tick: number, origin: { x: number; y: number; z: number }) {
  const c = target.combat, total = Math.min(amount, c.health + c.armor);
  if (total <= 0) return 0;
  const absorbed = Math.min(c.armor, total); c.armor -= absorbed; c.health -= total - absorbed;
  c.lastDamage = { tick, origin: { ...origin }, amount: total };
  return total;
}
/** Sin daño por 8 s la vida sube de a poco (5 por segundo). El chaleco no se recupera. */
export function regenerate(player: ArenaPlayer, tick: number, maxHealth: number = combatConfig.maxHealth) {
  const c = player.combat, since = c.lastDamage ? tick - c.lastDamage.tick : 0;
  if (!c.alive || !c.lastDamage || c.health >= maxHealth || since < ticks(regenConfig.delaySeconds)) return;
  if ((since - ticks(regenConfig.delaySeconds)) % Math.round(networkConfig.simulationHz / regenConfig.healthPerSecond) === 0) c.health = Math.min(maxHealth, c.health + 1);
}
/** Solo el mundo oficial invoca este paso. No recibe posicion, objetivo ni dano del cliente. */
export function stepCombat(player: ArenaPlayer, input: PlayerInput | undefined, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt) {
  const c = player.combat;
  if (!c.alive) return;
  // En Prop Hunt solo disparan los cazadores, y solo durante la cacería.
  if (hunt && (player.role !== 'hunter' || hunt.state.phase !== 'hunting')) { if (input) c.fireHeld = input.fire; return; }
  // Cambio de arma (teclas 1 a 5): no se puede en plena recarga. Cada arma conserva su munición.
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
    damage = applyDamage(target, w.damage, tick, origin);
    if (target.combat.health === 0) {
      target.combat.alive = false; target.combat.deaths++; target.combat.respawnTick = tick + ticks(combatConfig.respawnSeconds);
      target.combat.lastElimination = { tick, byId: player.id, byName: player.name, cause: 'shot' };
      target.combat.state = 'Empty'; player.combat.eliminations++;
      hunt?.found(target, player, tick);
    }
  }
  c.lastShot = { tick, origin, point: { x: origin.x+direction.x*distance, y: origin.y+direction.y*distance, z: origin.z+direction.z*distance }, targetId: target?.id ?? null, damage };
}
