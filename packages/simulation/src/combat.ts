import type { WaterVolume } from '@office/game-config/maps';
import { waterSurface } from './water';
import type { WaterBullet } from './water-bullets';
import { airTicks } from './water';
import type { WeaponStats } from '@office/game-config';
import { combatConfig, grenadeConfig, rocketConfig, fpsConfig, movementConfig, networkConfig, regenConfig, weaponSlots, weaponStats } from '@office/game-config';
import { rayBox, lookDirection } from './geometry';
import { hitBox, rayPlayer } from './hunt-rules';
import { cloneBox } from './clones';
import type { PropHunt } from './prop-hunt';
export { rayBox };
import type { BoxCollider } from '@office/game-config';
import type { ArenaPlayer, CombatState, PlayerInput } from '@office/protocol';
const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
export function createCombatState(tick = 0): CombatState {
  const first = weaponStats[weaponSlots[0]];
  return { health: combatConfig.maxHealth, hitTick: 0, air: airTicks(), armor: 0, mugs: 1, held: null, jugs: 0, wet: null, swingTick: 0, alive: true, ammo: first.magazineSize, weapon: first.id,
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
/** Algo que no es un jugador y recibe balazos (el helicóptero). */
export interface Vehicle { trace(origin: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }, max: number): number | null; damage(amount: number): boolean }
/** El golpe del teclado: alcanza a quien esté cerca, dentro del arco al frente y sin pared en medio. */
function resolveSwing(player: ArenaPlayer, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt, vehicle?: Vehicle | null) {
  const c = player.combat, w: WeaponStats = weaponStats[c.weapon], melee = w.melee;
  if (!melee) return;
  const p = player.state.position;
  const origin = { x: p.x, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset, z: p.z };
  const forward = lookDirection(player.yaw, 0), minDot = Math.cos(melee.arcDegrees * Math.PI / 360);
  const blocked = (to: { x: number; y: number; z: number }) => {
    const d = { x: to.x - origin.x, y: to.y - origin.y, z: to.z - origin.z }, length = Math.hypot(d.x, d.y, d.z) || 1;
    const direction = { x: d.x / length, y: d.y / length, z: d.z / length };
    return solids.some((solid) => { const hit = rayBox(origin, direction, solid, length); return hit !== null && hit < length - 0.05; });
  };
  let target: ArenaPlayer | null = null, decoy: number | null = null, best = Infinity, point = { x: 0, y: 0, z: 0 };
  // Los clones se golpean igual que una persona: quien pega no sabe cuál es cuál.
  const candidates = [
    ...players.filter((other) => other.id !== player.id && other.connected && other.combat.alive && (!hunt || other.role === 'hidden')).map((other) => ({ other, clone: null, box: hitBox(other), y: other.state.position.y })),
    ...(hunt?.state.clones ?? []).map((clone) => ({ other: null, clone: clone.id, box: cloneBox(clone), y: clone.position.y }))
  ];
  for (const { other, clone, box, y } of candidates) {
    const nx = Math.min(Math.max(p.x, box.min.x), box.max.x), nz = Math.min(Math.max(p.z, box.min.z), box.max.z);
    const reach = Math.hypot(nx - p.x, nz - p.z), cx = (box.min.x + box.max.x) / 2 - p.x, cz = (box.min.z + box.max.z) / 2 - p.z, flat = Math.hypot(cx, cz);
    if (reach > melee.range || reach >= best || Math.abs(y - p.y) > 1.5) continue;
    if (flat > 0.01 && (cx * forward.x + cz * forward.z) / flat < minDot) continue;
    const chest = { x: p.x + cx, y: Math.min(Math.max(origin.y - 0.3, box.min.y), box.max.y), z: p.z + cz };
    if (blocked(chest)) continue;
    target = other; decoy = clone; best = reach; point = chest;
  }
  if (decoy !== null) hunt?.breakClone(decoy);
  let hit = !!target || decoy !== null;
  if (!hit) {
    // Sin nadie al frente: ¿pegó en una pared o mueble?
    const direction = lookDirection(player.yaw, player.pitch);
    let distance: number = melee.range;
    for (const solid of solids) { const at = rayBox(origin, direction, solid, distance); if (at !== null && at < distance) { distance = at; hit = true; } }
    point = { x: origin.x + direction.x * distance, y: origin.y + direction.y * distance, z: origin.z + direction.z * distance };
  }
  // El golpe también abolla el helicóptero, si es lo que hay al frente.
  if (!target && vehicle && vehicle.trace(origin, lookDirection(player.yaw, player.pitch), melee.range) !== null) {
    hit = true;
    if (vehicle.damage(c.ammo > 0 ? w.damage : melee.emptyDamage)) c.hitTick = tick;
  }
  if (!hit) return;
  const damage = target ? strike(player, target, c.ammo > 0 ? w.damage : melee.emptyDamage, origin, tick, hunt) : 0;
  c.ammo = Math.max(0, c.ammo - melee.keysPerHit);
  c.lastShot = { tick, origin, point, targetId: target?.id ?? null, damage };
}
/** Daño de un jugador a otro por bala o golpe. Devuelve cuánto entró (0 si el otro está protegido). */
export function strike(player: ArenaPlayer | undefined, target: ArenaPlayer, amount: number, origin: { x: number; y: number; z: number }, tick: number, hunt?: PropHunt) {
  if (!hunt && tick < target.combat.protectedUntilTick) return 0;
  const damage = applyDamage(target, amount, tick, origin);
  if (damage > 0 && player) player.combat.hitTick = tick;
  if (target.combat.health === 0 && target.combat.alive) {
    target.combat.alive = false; target.combat.deaths++; target.combat.respawnTick = tick + ticks(combatConfig.respawnSeconds);
    target.combat.lastElimination = player ? { tick, byId: player.id, byName: player.name, cause: 'shot', weapon: player.combat.weapon } : null;
    target.combat.state = 'Empty';
    if (player) { player.combat.eliminations++; hunt?.found(target, player, tick); }
  }
  return damage;
}
/** Solo el mundo oficial invoca este paso. No recibe posicion, objetivo ni dano del cliente. */
export function stepCombat(player: ArenaPlayer, input: PlayerInput | undefined, players: readonly ArenaPlayer[], solids: readonly BoxCollider[], tick: number, hunt?: PropHunt,
  pools?: { water: readonly WaterVolume[]; launch(bullet: WaterBullet): void }, vehicle?: Vehicle | null, rocket?: (range: number) => void) {
  const c = player.combat;
  if (!c.alive) return;
  // En Prop Hunt solo disparan los cazadores, y solo durante la cacería.
  if (hunt && (player.role !== 'hunter' || hunt.state.phase !== 'hunting')) { if (input) c.fireHeld = input.fire; return; }
  if (c.swingTick && tick >= c.swingTick) { c.swingTick = 0; resolveSwing(player, players, solids, tick, hunt, vehicle); }
  // Cambio de arma (teclas 1 a 6): cambiar corta la recarga (las balas no entran). Cada arma conserva su munición.
  // Un arma fuera del equipo (o sin comprar) se ignora: la decisión es del servidor, no de la tecla.
  const usable = player.loadout ?? player.owned;
  // Si el arma en mano no es del equipo (al aparecer se parte de la pistola), se cambia a la primera.
  const wanted = usable && !usable.includes(c.weapon) ? usable[0] : input ? weaponSlots[input.slot - 1] : undefined;
  if (wanted && wanted !== c.weapon && (!usable || usable.includes(wanted))) {
    c.stash[c.weapon] = { ammo: c.ammo, reserve: c.reserve };
    const next = c.stash[wanted];
    c.weapon = wanted; c.ammo = next.ammo; c.reserve = next.reserve;
    c.state = 'Equipping'; c.readyTick = tick + ticks(weaponStats[wanted].equipSeconds); c.fireHeld = !!input?.fire; c.swingTick = 0; c.held = null;
    return;
  }
  // Con un arrojable en la mano el arma no dispara ni recarga.
  if (c.held) { if (input) c.fireHeld = input.fire; return; }
  const w: WeaponStats = weaponStats[c.weapon];
  if (c.state === 'Reloading') {
    if (tick < c.readyTick) { if (input) c.fireHeld = input.fire; return; }
    const amount = Math.min(w.magazineSize - c.ammo, c.reserve); c.ammo += amount; if (!hunt && !w.melee) c.reserve -= amount;
    c.state = 'Idle';
  }
  if (tick < c.readyTick) { if (input) c.fireHeld = input.fire; return; }
  c.state = c.ammo === 0 ? 'Empty' : input?.sprint && !input.aim ? 'Sprinting' : input?.aim ? 'Aiming' : 'Idle';
  // Tras la última bala se respeta su cadencia/animación y se recarga aunque se suelte el gatillo.
  if (c.ammo === 0 && c.reserve > 0 && player.connected && !w.melee) {
    if (input) c.fireHeld = input.fire;
    beginReload(c, tick); return;
  }
  if (!input || !player.connected) return;
  // La pistola dispara una vez por clic; el rifle sigue mientras se mantenga.
  const pressed = w.fireType === 'auto' ? input.fire : input.fire && !c.fireHeld; c.fireHeld = input.fire;
  if (input.reload && c.ammo < w.magazineSize && c.reserve > 0) {
    beginReload(c, tick); return;
  }
  if (w.melee) {
    if (!pressed || c.state === 'Sprinting') return;
    c.protectedUntilTick = 0; c.shots++; c.state = 'Firing'; c.readyTick = tick + ticks(1 / w.shotsPerSecond); c.swingTick = tick + ticks(w.melee.hitSeconds);
    return;
  }
  if (!pressed || !c.ammo || c.state === 'Sprinting') return;
  c.protectedUntilTick = 0; c.ammo--; c.shots++; c.state = 'Firing'; c.readyTick = tick + ticks(1 / w.shotsPerSecond);
  const p = player.state.position;
  const origin = { x: p.x, y: p.y + (player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset, z: p.z };
  const direction = lookDirection(player.yaw, player.pitch);
  let distance: number = w.range, target: ArenaPlayer | null = null;
  for (const solid of solids) { const hit = rayBox(origin, direction, solid, distance); if (hit !== null && hit < distance) distance = hit; }
  const end = () => ({ x: origin.x + direction.x * distance, y: origin.y + direction.y * distance, z: origin.z + direction.z * distance });
  // La bazooka no pega al instante: sale un cohete (`rocket.ts`). `point` queda a la salida para no marcar ni romper nada todavía.
  if (w.id === rocketConfig.weapon) {
    rocket?.(w.range);
    c.lastShot = { tick, origin, point: origin, targetId: null, damage: 0 };
    return;
  }
  // Solo frena si disparas sumergido: desde fuera, apuntar al agua pega al instante como siempre.
  if (pools && waterSurface(origin, pools.water) !== null) {
    pools.launch({ ownerId: player.id, damage: w.damage, origin, direction, position: origin, remaining: distance });
    c.lastShot = { tick, origin, point: end(), targetId: null, damage: 0, wet: true };
    return;
  }
  for (const other of players) {
    if (other.id === player.id || !other.connected || !other.combat.alive || (hunt && other.role !== 'hidden')) continue;
    const hit = rayPlayer(origin, direction, other, distance);
    if (hit !== null && hit < distance) { distance = hit; target = other; }
  }
  // El helicóptero y los clones de Prop Hunt también paran balas: gana lo que esté más cerca.
  const metal = vehicle?.trace(origin, direction, distance) ?? null;
  if (metal !== null) { distance = Math.min(distance, metal); target = null; }
  const decoy = hunt?.cloneOnRay(origin, direction, distance);
  if (decoy) { hunt!.breakClone(decoy.id); distance = decoy.distance; target = null; }
  else if (metal !== null && vehicle!.damage(w.damage)) c.hitTick = tick;
  const damage = target ? strike(player, target, w.damage, origin, tick, hunt) : 0;
  c.lastShot = { tick, origin, point: end(), targetId: target?.id ?? null, damage };
}
