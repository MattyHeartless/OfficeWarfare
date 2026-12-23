import { heliConfig as config, movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { HeliState, ArenaPlayer, PlayerInput } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { canOccupy } from './collision';
import { lookDirection, rayBox } from './geometry';

/** El helicóptero del mapa. Todo lo decide el servidor: quién lo pilota, por dónde vuela y a quién le pega. */
export interface HeliSpawn { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }
export const createHeliState = (spawn: HeliSpawn): HeliState => ({ x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw, vx: 0, vy: 0, vz: 0, rotor: 0, landed: true, pitch: 0, roll: 0, turn: 0, wreck: 0, health: config.health, by: null, last: null, pilot: null, idleTick: 0, shot: null });

const forward = (yaw: number) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

/** Cajas del fuselaje (de la cola al morro). Sirven para chocar y, estacionado, para que no se le atraviese. */
export function heliBoxes(heli: { x: number; y: number; z: number; yaw: number }): BoxCollider[] {
  const f = forward(heli.yaw), h = config.halfWidth;
  return config.body.map((offset, i) => {
    const x = heli.x + f.x * offset, z = heli.z + f.z * offset;
    return { id: `heli-${i}`, min: { x: x - h, y: heli.y, z: z - h }, max: { x: x + h, y: heli.y + config.height, z: z + h } };
  });
}
/**
 * Fuselaje que reciben balas, golpes y cohetes, medido sobre el modelo del Mi-24: [medio ancho, abajo, arriba, cola, morro].
 * Las cajas de `heliBoxes` son más gruesas y solo sirven para chocar y para explosiones. El rotor no cuenta.
 */
const hull: readonly (readonly [number, number, number, number, number])[] = [
  [0.5, 0.75, 2.1, 6, 6.95], [0.85, 0.75, 3, 4, 6], [1.15, 0.8, 3.6, 1, 4], [1.05, 0.85, 3.85, -4, 1],
  [3.6, 0.75, 2.25, -1, 2], [1.3, 0.8, 1.3, 3.7, 7.55], [0.85, 1.55, 3.3, -6, -4], [0.45, 1.85, 2.9, -8.1, -6],
  [0.25, 2.2, 4.45, -9.9, -8.1], [1.15, 2.9, 3.15, -10, -8], [0.7, 0, 0.8, 4, 5.8], [2.1, 0, 0.75, -1, 1]
];
/** Distancia a la que un rayo toca el fuselaje, con el aparato girado e inclinado como se ve (null si pasa de largo). */
export function rayHeli(heli: Pick<HeliState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll'>, origin: Vec3, direction: Vec3, range: number): number | null {
  const local = (x: number, y: number, z: number): Vec3 => {
    const cy = Math.cos(heli.yaw), sy = Math.sin(heli.yaw), cp = Math.cos(heli.pitch), sp = Math.sin(heli.pitch), cr = Math.cos(heli.roll), sr = Math.sin(heli.roll);
    const x1 = x * cy - z * sy, z1 = x * sy + z * cy, y2 = y * cp + z1 * sp;
    return { x: x1 * cr + y2 * sr, y: -x1 * sr + y2 * cr, z: -y * sp + z1 * cp };
  };
  const from = local(origin.x - heli.x, origin.y - heli.y, origin.z - heli.z), to = local(direction.x, direction.y, direction.z);
  let nearest: number | null = null;
  for (const [half, low, high, back, front] of hull) {
    const hit = rayBox(from, to, { id: 'heli', min: { x: -half, y: low, z: back }, max: { x: half, y: high, z: front } }, nearest ?? range);
    if (hit !== null) nearest = hit;
  }
  return nearest;
}
const overlap = (a: BoxCollider, b: BoxCollider) => a.min.x < b.max.x && a.max.x > b.min.x && a.min.y < b.max.y && a.max.y > b.min.y && a.min.z < b.max.z && a.max.z > b.min.z;
function collides(heli: { x: number; y: number; z: number; yaw: number }, solids: readonly BoxCollider[]) {
  return heliBoxes(heli).some(box => solids.some(s => overlap(box, s)));
}
/** ¿Está lo bastante cerca para subirse? */
export function canBoard(heli: HeliState, position: Vec3) {
  if (heli.pilot || heli.wreck || heli.health === 0 || Math.abs(position.y - heli.y) > 2) return false;
  const f = forward(heli.yaw), dx = position.x - heli.x, dz = position.z - heli.z;
  const along = Math.max(config.body[0]!, Math.min(config.body[config.body.length - 1]!, dx * f.x + dz * f.z));
  return Math.hypot(dx - f.x * along, dz - f.z * along) < config.boardReach;
}
/** Asiento del piloto: la cabina del morro. */
export const heliSeat = (heli: HeliState): Vec3 => { const f = forward(heli.yaw); return { x: heli.x + f.x * config.seat.forward, y: heli.y + config.seat.up, z: heli.z + f.z * config.seat.forward }; };
/** Cámara del piloto: atrás y arriba, mirando hacia donde apunta el ratón. La usan el servidor (para apuntar) y el cliente. */
export function heliCamera(heli: { x: number; y: number; z: number }, yaw: number, pitch: number): Vec3 {
  const d = lookDirection(yaw, pitch), c = config.camera;
  return { x: heli.x - d.x * c.distance, y: Math.max(0.5, heli.y + c.height - d.y * c.distance), z: heli.z - d.z * c.distance };
}
/** Boca de una metralleta, girada igual que el modelo (alabeo, inclinación y rumbo). `barrel` 1 = izquierda, -1 = derecha. */
export function heliMuzzle(pose: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }, barrel: 1 | -1): Vec3 {
  const { side, up, forward: ahead } = config.gun, sx = side * barrel;
  const cr = Math.cos(pose.roll), sr = Math.sin(pose.roll), cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch), cy = Math.cos(pose.yaw), sn = Math.sin(pose.yaw);
  const x = sx * cr - up * sr, rolled = sx * sr + up * cr;
  const y = rolled * cp - ahead * sp, z = rolled * sp + ahead * cp;
  return { x: pose.x + x * cy + z * sn, y: pose.y + y, z: pose.z - x * sn + z * cy };
}
/** Sitio libre al lado del helicóptero para bajarse o saltar. */
export function exitSpot(heli: HeliState, solids: readonly BoxCollider[]): Vec3 | null {
  const f = forward(heli.yaw), side = { x: f.z, z: -f.x }, all = [...solids, ...heliBoxes(heli)];
  for (const distance of [2.4, 3.2, 4.2]) for (const along of [3.5, 0, -3.5]) for (const s of [1, -1]) {
    const p = { x: heli.x + f.x * along + side.x * distance * s, y: heli.y + 0.05, z: heli.z + f.z * along + side.z * distance * s };
    if (canOccupy(p, movementConfig.standingHeight, all)) return p;
  }
  return null;
}
/**
 * Avanza el aparato un paso, sin atravesar nada. `solids` no incluye al propio helicóptero.
 * Vuelo tipo Battlefield: W/Espacio y S/C mueven el colectivo (subir y bajar), el ratón gira e inclina, A/D ladean.
 */
export function flyHeli(heli: HeliState, input: PlayerInput | undefined, solids: readonly BoxCollider[], dt: number) {
  heli.rotor = heli.pilot && heli.health !== 0 ? Math.min(1, heli.rotor + dt / config.spoolSeconds) : Math.max(0, heli.rotor - dt / config.stopSeconds);
  // Sin blindaje el motor muere: ya no responde y cae.
  const powered = !!heli.pilot && heli.rotor >= 1 && heli.health !== 0;
  if (heli.health === 0 && !heli.landed) heli.yaw += 2.2 * dt;
  const toward = (value: number, target: number, rate: number) => value + Math.max(-rate * dt, Math.min(rate * dt, target - value));
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  const { flight, tilt } = config;
  const collective = powered && input ? clamp((input.jump ? 1 : 0) - (input.crouch ? 1 : 0) + input.moveZ, -1, 1) : 0;
  const moving = powered && input && (!heli.landed || collective > 0) ? input : null;
  // Con «apuntar» (clic derecho) el aparato sigue como iba y el ratón solo mueve la mira.
  const hold = !!moving?.aim;
  // La cola gira el morro hacia donde miras; tarda en arrancar y en frenar.
  const error = moving && !hold ? Math.atan2(Math.sin(moving.yaw - heli.yaw), Math.cos(moving.yaw - heli.yaw)) : 0;
  heli.turn = toward(heli.turn, clamp(error * flight.turnGain, -config.turnRate, config.turnRate), flight.turnAccel);
  if (heli.turn && !heli.landed) {
    const yaw = heli.yaw + heli.turn * dt;
    if (!collides({ ...heli, yaw }, solids)) heli.yaw = yaw; else heli.turn = 0;
  }
  if (heli.landed) heli.turn = 0;
  // El morro sigue al ratón, dentro de sus límites; posado o apagado, se endereza.
  const wanted = moving ? clamp(moving.pitch * tilt.gain, -tilt.up, tilt.down) : 0;
  if (!hold) heli.pitch = toward(heli.pitch, Math.abs(wanted) < tilt.still ? 0 : wanted, tilt.rate);
  // Alabea al ladear (A/D) y en los giros. La derecha del aparato es (cos, -sin), igual que al caminar.
  heli.roll = toward(heli.roll, moving ? -clamp(moving.moveX + heli.turn / config.turnRate * 0.35, -1, 1) * tilt.bank : 0, tilt.bankRate);
  const f = forward(heli.yaw), flying = powered && !heli.landed;
  // Empuje del rotor: sostiene el peso y compensa hasta `assist` de inclinación; más inclinado, pierde altura.
  const level = Math.cos(heli.pitch) * Math.cos(heli.roll);
  const thrust = flight.gravity / Math.max(level, Math.cos(flight.assist));
  // Velocidad vista desde el aparato (adelante y derecha): el aire frena cada lado distinto.
  let ahead = heli.vx * f.x + heli.vz * f.z, across = heli.vx * f.z - heli.vz * f.x;
  const drag = (speed: number, linear: number) => speed * (linear + flight.drag.square * Math.abs(speed));
  ahead += ((flying ? thrust * Math.sin(heli.pitch) : 0) - drag(ahead, flight.drag.forward)) * dt;
  across += ((flying ? -thrust * Math.sin(heli.roll) : 0) - drag(across, flight.drag.side)) * dt;
  heli.vx = f.x * ahead + f.z * across;
  heli.vz = f.z * ahead - f.x * across;
  if (!powered) heli.vy = Math.max(-config.fallSpeed, heli.vy - flight.gravity * dt);
  else if (heli.landed && collective <= 0) heli.vy = 0;
  else {
    heli.vy += (thrust * level - flight.gravity + collective * flight.lift - heli.vy * flight.lift / flight.climbSpeed) * dt;
    // Efecto suelo: cerca del piso el aire hace colchón y se baja más suave.
    if (heli.vy < -2 && collides({ ...heli, y: heli.y - flight.groundEffect }, solids)) heli.vy = toward(heli.vy, -2, flight.lift);
  }
  const limit = config.limits;
  const move = (axis: 'x' | 'y' | 'z', delta: number) => {
    const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.1)), step = delta / steps;
    for (let i = 0; i < steps; i++) {
      const next = { ...heli, [axis]: heli[axis] + step };
      const out = axis === 'y' ? next.y < 0 || next.y > limit.ceiling : Math.abs(next[axis]) > limit[axis];
      if (out || collides(next, solids)) return true;
      heli[axis] = next[axis];
    }
    return false;
  };
  if (move('x', heli.vx * dt)) heli.vx = 0;
  if (move('z', heli.vz * dt)) heli.vz = 0;
  const falling = heli.vy <= 0;
  if (move('y', heli.vy * dt)) { if (falling) { heli.landed = true; heli.vx = heli.vz = 0; } heli.vy = 0; }
  else if (Math.abs(heli.vy) > 0.01) heli.landed = false;
}
export interface HeliWorld {
  readonly solids: readonly BoxCollider[];
  hitBox(player: ArenaPlayer): BoxCollider;
  rayPlayer(origin: Vec3, direction: Vec3, player: ArenaPlayer, range: number): number | null;
  strike(attacker: ArenaPlayer | undefined, target: ArenaPlayer, amount: number, origin: Vec3): number;
  shatter(from: Vec3, to: Vec3): void;
  /** Quién trae la llave: solo esa persona enciende. Sin definir, el mapa no pide llave. */
  readonly keyHolder?: string | null | undefined;
}
function shoot(heli: HeliState, pilot: ArenaPlayer, input: PlayerInput, players: readonly ArenaPlayer[], world: HeliWorld, tick: number) {
  if (!input.fire || heli.rotor < 1 || tick - (heli.shot?.tick ?? -config.gun.everyTicks) < config.gun.everyTicks) return;
  const targets = players.filter(p => p.id !== pilot.id && p.connected && p.combat.alive);
  const trace = (from: Vec3, d: Vec3, range: number) => {
    let distance = range, target: ArenaPlayer | null = null;
    for (const solid of world.solids) { const hit = rayBox(from, d, solid, distance); if (hit !== null && hit < distance) distance = hit; }
    for (const other of targets) { const hit = world.rayPlayer(from, d, other, distance); if (hit !== null && hit < distance) { distance = hit; target = other; } }
    return { target, point: { x: from.x + d.x * distance, y: from.y + d.y * distance, z: from.z + d.z * distance } };
  };
  const barrel = heli.shot && !heli.shot.left ? -1 : 1, from = heliMuzzle(heli, barrel), f = forward(heli.yaw);
  // Primero, qué marca la mira: se mira desde la cámara, pero solo de los cañones en adelante (algo detrás del aparato no desvía las balas).
  const eye = heliCamera(heli, input.yaw, input.pitch), look = lookDirection(input.yaw, input.pitch);
  const skip = Math.max(0, (from.x - eye.x) * look.x + (from.y - eye.y) * look.y + (from.z - eye.z) * look.z);
  const aim = trace({ x: eye.x + look.x * skip, y: eye.y + look.y * skip, z: eye.z + look.z * skip }, look, config.gun.range).point;
  // Después, la bala sale recta del cañón hacia ese punto.
  const dx = aim.x - from.x, dy = aim.y - from.y, dz = aim.z - from.z, length = Math.hypot(dx, dy, dz);
  // Los cañones no giran más allá de su arco: nada de disparar hacia atrás.
  if (length < 1 || (dx * f.x + dz * f.z) / Math.max(1e-6, Math.hypot(dx, dz)) < Math.cos(config.gun.arc)) return;
  const end = trace(from, { x: dx / length, y: dy / length, z: dz / length }, config.gun.range);
  if (end.target) world.strike(pilot, end.target, config.gun.damage, from);
  world.shatter(from, end.point);
  pilot.combat.protectedUntilTick = 0;
  heli.shot = { tick, left: barrel === 1, from, to: end.point };
}
/** Daño al blindaje: al llegar a cero queda derribado y explota al tocar el suelo (o en el acto, si ya estaba posado). */
export function damageHeli(heli: HeliState, amount: number, by: string, tick: number) {
  if (heli.wreck || !heli.health || amount <= 0) return false;
  heli.health = Math.max(0, heli.health - Math.round(amount)); heli.idleTick = tick;
  if (!heli.health) heli.by = by;
  return true;
}
/** Explota: daña a quien esté cerca y a la vista (menos a quien saltó de él). */
function explode(heli: HeliState, players: readonly ArenaPlayer[], world: HeliWorld, tick: number) {
  heli.wreck = tick; heli.rotor = 0; heli.vx = heli.vy = heli.vz = 0;
  const { radius, damage } = config.crash, center = { x: heli.x, y: heli.y + 1.8, z: heli.z };
  const attacker = players.find(p => p.id === heli.by), owner = attacker ?? players.find(p => p.id === heli.last);
  // Quien siga dentro muere con el aparato.
  const inside = players.find(p => p.id === heli.pilot);
  heli.pilot = null;
  if (inside?.combat.alive) { inside.combat.protectedUntilTick = 0; world.strike(attacker === inside ? undefined : attacker, inside, 1000, center); }
  if (!owner) return;
  for (const target of players) {
    if (target === owner || target === inside || !target.connected || !target.combat.alive) continue;
    const box = world.hitBox(target);
    const dx = (box.min.x + box.max.x) / 2 - center.x, dy = (box.min.y + box.max.y) / 2 - center.y, dz = (box.min.z + box.max.z) / 2 - center.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance >= radius) continue;
    const direction = { x: dx / distance, y: dy / distance, z: dz / distance };
    if (world.solids.some(solid => { const hit = rayBox(center, direction, solid, distance); return hit !== null && hit > 0.3; })) continue;
    world.strike(owner, target, Math.round(damage * (1 - distance / radius)), center);
  }
}
/** Un paso del servidor: subir, volar, disparar y bajar. */
export function stepHeli(heli: HeliState, spawn: HeliSpawn, players: readonly ArenaPlayer[], inputs: ReadonlyMap<string, PlayerInput>, world: HeliWorld, tick: number) {
  if (heli.wreck) { if (tick - heli.wreck >= config.crash.respawnSeconds * networkConfig.simulationHz) Object.assign(heli, createHeliState(spawn)); return; }
  let pilot = players.find(p => p.id === heli.pilot);
  if (heli.pilot && (!pilot || !pilot.connected || !pilot.combat.alive)) { heli.pilot = null; heli.idleTick = tick; pilot = undefined; }
  let boarded = false;
  if (!heli.pilot) for (const player of players) {
    if ((world.keyHolder !== undefined && world.keyHolder !== player.id) || !inputs.get(player.id)?.interact || !player.connected || !player.combat.alive || player.disguise || !canBoard(heli, player.state.position)) continue;
    heli.pilot = player.id; pilot = player; boarded = true; break;
  }
  const input = pilot ? inputs.get(pilot.id) : undefined;
  // Se puede bajar en cualquier momento: en el aire se salta, el aparato se apaga y cae.
  if (pilot && input?.interact && !boarded) {
    const spot = exitSpot(heli, world.solids);
    if (spot) {
      pilot.state = { ...pilot.state, position: spot, velocity: { x: heli.vx, y: Math.min(0, heli.vy), z: heli.vz }, grounded: heli.landed };
      heli.pilot = null; heli.idleTick = tick; pilot = undefined;
    }
  }
  const falling = -heli.vy;
  flyHeli(heli, pilot ? input : undefined, world.solids, 1 / networkConfig.simulationHz);
  if (pilot) heli.last = pilot.id;
  if (heli.landed && (heli.health === 0 || (!pilot && falling > config.crash.speed))) { explode(heli, players, world, tick); return; }
  if (pilot) {
    pilot.state = { ...pilot.state, position: heliSeat(heli), velocity: { x: 0, y: 0, z: 0 }, grounded: true, crouched: false };
    if (input) shoot(heli, pilot, input, players, world, tick);
    return;
  }
  // Abandonado lejos de su sitio: regresa al helipuerto.
  // También se repara solo, si nadie lo toca un rato.
  const away = Math.hypot(heli.x - spawn.x, heli.y - spawn.y, heli.z - spawn.z) > 1 || heli.health! < config.health;
  if (away && tick - heli.idleTick > config.returnSeconds * networkConfig.simulationHz) Object.assign(heli, createHeliState(spawn));
}
