import type { ArenaPlayer, PayrollState, PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { blastConfig, payrollConfig, pushConfig, songSecondsFor } from '@office/game-config/payroll';
import { nominaData } from '@office/game-config/nomina-data';
import { nominaObstaculos, obstaculoConfig } from '@office/game-config/nomina-obstaculos';
import { obstaculoToca } from './obstaculos';

const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);
/** Disparos que se conservan en el estado para que el cliente los dibuje. */
const shotMemoryTicks = ticks(8);
const pushMemoryTicks = ticks(pushConfig.memorySeconds);
const blastMemoryTicks = ticks(blastConfig.memorySeconds);
const hitMemoryTicks = ticks(obstaculoConfig.memorySeconds);

/**
 * A quién alcanzaría el empujón de `pusher`: el corredor más cercano al frente suyo y a su alcance. No cuenta quien ya cruzó la meta,
 * quien sigue detrás de la salida (ahí nadie corre peligro) ni quien ya no vive. Lo usa el servidor para empujar y el cliente para el aviso.
 */
export function findPushTarget<T extends Pick<ArenaPlayer, 'id' | 'state' | 'combat'>>(pusher: Pick<ArenaPlayer, 'id' | 'yaw' | 'state'>, players: readonly T[], crossed: readonly string[]): T | undefined {
  const fx = Math.sin(pusher.yaw), fz = Math.cos(pusher.yaw), minCos = Math.cos(pushConfig.coneDegrees * Math.PI / 180), me = pusher.state.position;
  let best: T | undefined, bestDistance: number = pushConfig.rangeMeters;
  for (const p of players) {
    const at = p.state.position;
    if (p.id === pusher.id || !p.combat.alive || crossed.includes(p.id) || at.z < nominaData.salidaZ || Math.abs(at.y - me.y) > pushConfig.heightMeters) continue;
    const dx = at.x - me.x, dz = at.z - me.z, distance = Math.hypot(dx, dz);
    if (distance > bestDistance) continue;
    // Casi encimados cuenta como al frente.
    if (distance > 0.05 && (dx * fx + dz * fz) / distance < minCos) continue;
    best = p; bestDistance = distance;
  }
  return best;
}

/**
 * «Corre por tu nómina»: Omino-Pal canta de espaldas (se puede correr), voltea y mira (a quien se mueve le dispara un
 * francotirador desde las bardas) y vuelve a dar la espalda. Cada vuelta canta más rápido. Si se acaba el tiempo, los francotiradores disparan a quien no cruzó.
 * Puro y determinista: no conoce relojes, conexiones ni gráficos.
 */
export class PayrollRun {
  private random: () => number;
  constructor(seed = 1) { let a = seed >>> 0; this.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** Cuánto se queda Omino-Pal de espaldas, callado, después de la canción antes de voltearse. */
  private turnDelayTicks() { return ticks(this.random() * payrollConfig.turnDelayMaxSeconds); }
  /** Cuánto vigila Omino-Pal esta vez: cambia en cada vuelta. */
  private watchTicks() { return ticks(payrollConfig.watchMinSeconds + this.random() * (payrollConfig.watchMaxSeconds - payrollConfig.watchMinSeconds)); }
  state: PayrollState = { phase: 'singing', phaseTick: 0, phaseEndsTick: 0, cycle: 1, songTicks: 0, closing: false, crossed: [], shots: [], pushes: [], blasts: [], hits: [], startTick: 0, round: 1, alive: 0 };
  /** Objetos armados esta ronda (posición en `nominaData.obstaculos`): solo el servidor lo sabe hasta que explotan. */
  private armed = new Set<number>();
  /** Cuántas personas empezaron la partida y en qué ronda cayó cada una (para el podio y los premios). */
  initial = 0; readonly out = new Map<string, number>();
  /** El tiempo se acabó (y no todos habían terminado antes). */
  timedOut = false;
  private readonly last = new Map<string, { x: number; y: number; z: number }>();
  /** Hacia dónde miraba cada quien cuando se acabó el margen; girar más que `lookDegrees` desde ahí cuenta como moverse. */
  private aim = new Map<string, { yaw: number; pitch: number }>();
  /** Condenados esperando su disparo: los francotiradores eliminan de uno en uno, no a todos a la vez. */
  private queue: string[] = [];
  private nextShotTick = 0;
  private lastShotTick = 0;

  /** Empieza la partida: ronda 1 con todas las personas. */
  start(tick: number, players: readonly ArenaPlayer[]) { this.initial = players.length; this.out.clear(); this.begin(tick, players, 1); }
  /** Pausa entre rondas: los sobrevivientes se preparan para la siguiente. */
  beginIntermission(tick: number) { const s = this.state; this.queue = []; s.phase = 'intermission'; s.phaseTick = tick; s.phaseEndsTick = tick + ticks(payrollConfig.intermissionSeconds); }
  /** Empieza una ronda con quienes siguen vivos (los demás ya miran con cámara libre). */
  begin(tick: number, players: readonly ArenaPlayer[], round: number) {
    const songTicks = ticks(songSecondsFor(1));
    this.state = { phase: 'singing', phaseTick: tick, phaseEndsTick: tick + songTicks + this.turnDelayTicks(), cycle: 1, songTicks, closing: false, crossed: [], shots: [], pushes: [], blasts: [], hits: [], startTick: tick, round, alive: players.length };
    // Se sortean los objetos que explotan esta ronda.
    const pool = nominaData.obstaculos.map((o, i) => (blastConfig.excluded as readonly string[]).includes(o.id) ? -1 : i).filter(i => i >= 0);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    this.armed = new Set(pool.slice(0, blastConfig.count));
    this.timedOut = false; this.queue = []; this.nextShotTick = 0; this.lastShotTick = 0; this.last.clear(); this.aim.clear();
    for (const p of players) { this.last.set(p.id, { ...p.state.position }); delete p.pushReadyTick; delete p.pushedTick; delete p.stun; }
  }

  /**
   * Obstáculos móviles de este paso: si el cuerpo de un corredor toca la zona peligrosa de uno, sale despedido (hacia atrás o de lado, nunca
   * hacia delante) y queda aturdido unos segundos, igual que con una explosión. Después tiene un respiro. Los bots también.
   */
  hazards(tick: number, players: readonly ArenaPlayer[]) {
    const s = this.state;
    s.hits = s.hits.filter(h => tick - h.tick < hitMemoryTicks);
    if (s.phase === 'intermission' || s.closing) return;
    const seconds = (tick - s.startTick) / networkConfig.simulationHz, stunTicks = ticks(obstaculoConfig.stunSeconds), shield = ticks(obstaculoConfig.shieldSeconds);
    for (const p of [...players].sort((a, b) => a.id.localeCompare(b.id))) {
      if (!this.running(p) || p.state.position.z < nominaData.salidaZ || (p.stun && p.lastProcessedSequence <= p.stun.to + shield)) continue;
      for (let i = 0; i < nominaObstaculos.length; i++) {
        const where = obstaculoToca(nominaObstaculos[i]!, seconds, p.state.position, p.state.crouched);
        if (!where) continue;
        const at = p.state.position, length = Math.hypot(at.x - where.x, at.z - where.z) || 1;
        let kx = (at.x - where.x) / length, kz = Math.min((at.z - where.z) / length, -obstaculoConfig.minBackward);
        const norm = Math.hypot(kx, kz); kx /= norm; kz /= norm;
        p.state = { ...p.state, velocity: { x: kx * obstaculoConfig.knockSpeed, y: p.state.velocity.y, z: kz * obstaculoConfig.knockSpeed }, stamina: Math.min(p.state.stamina ?? 1, 0.4), tired: true };
        p.stun = { from: p.lastProcessedSequence, to: p.lastProcessedSequence + stunTicks, seed: ((s.round * 7919 + i * 104729 + tick * 31) >>> 0) & 0x7fffffff };
        s.hits = [...s.hits, { obstacle: i, id: p.id, tick }].slice(-32);
        break;
      }
    }
  }

  /**
   * Explosiones de este paso: quien pasa cerca de un objeto armado lo hace explotar y queda aturdido (camina solo unos segundos).
   * Después de aturdirse tiene unos segundos de respiro. Cada objeto explota una sola vez por ronda.
   */
  blast(tick: number, players: readonly ArenaPlayer[]) {
    const s = this.state;
    s.blasts = s.blasts.filter(b => tick - b.tick < blastMemoryTicks);
    if (s.phase === 'intermission' || s.closing || this.armed.size === 0) return;
    const stunTicks = ticks(blastConfig.stunSeconds), shield = ticks(blastConfig.shieldSeconds);
    for (const p of [...players].sort((a, b) => a.id.localeCompare(b.id))) {
      if (!this.running(p) || p.state.position.z < nominaData.salidaZ || (p.stun && p.lastProcessedSequence <= p.stun.to + shield)) continue;
      const at = p.state.position;
      for (const index of this.armed) {
        const prop = nominaData.obstaculos[index]!;
        if (Math.hypot(prop.x - at.x, prop.z - at.z) > blastConfig.radiusMeters || at.y > blastConfig.heightMeters) continue;
        this.armed.delete(index);
        p.stun = { from: p.lastProcessedSequence, to: p.lastProcessedSequence + stunTicks, seed: ((s.round * 7919 + index * 104729 + tick * 31) >>> 0) & 0x7fffffff };
        s.blasts = [...s.blasts, { prop: index, id: p.id, tick }].slice(-64);
        break;
      }
    }
  }

  /**
   * Empujones de este paso: quien pidió empujar (tecla de usar) y tiene a alguien al alcance lo manda hacia atrás o de lado (nunca hacia delante)
   * y lo deja agotado. Quien lo recibe queda protegido unos segundos y quien empuja espera antes de volver a hacerlo.
   */
  push(tick: number, players: readonly ArenaPlayer[], inputs: ReadonlyMap<string, PlayerInput>) {
    const s = this.state;
    s.pushes = s.pushes.filter(p => tick - p.tick < pushMemoryTicks);
    if (s.phase === 'intermission' || s.closing) return;
    const shield = ticks(pushConfig.shieldSeconds), cooldown = ticks(pushConfig.cooldownSeconds);
    for (const pusher of [...players].sort((a, b) => a.id.localeCompare(b.id))) {
      if (!inputs.get(pusher.id)?.interact || !this.running(pusher) || (pusher.pushReadyTick ?? 0) > tick) continue;
      const target = findPushTarget(pusher, players.filter(p => this.running(p) && (p.pushedTick === undefined || tick >= p.pushedTick + shield)), s.crossed);
      if (!target) continue;
      const from = pusher.state.position, at = target.state.position, length = Math.hypot(at.x - from.x, at.z - from.z) || 1;
      // Siempre con algo de salida hacia atrás: el empujón estorba, no ayuda.
      let kx = (at.x - from.x) / length, kz = Math.min((at.z - from.z) / length, -pushConfig.minBackward);
      const norm = Math.hypot(kx, kz); kx /= norm; kz /= norm;
      target.state = { ...target.state, velocity: { x: kx * pushConfig.speed, y: target.state.velocity.y, z: kz * pushConfig.speed },
        stamina: Math.min(target.state.stamina ?? 1, pushConfig.staminaLeft), tired: true };
      target.pushedTick = tick; pusher.pushReadyTick = tick + cooldown;
      s.pushes = [...s.pushes, { by: pusher.id, to: target.id, tick }].slice(-32);
    }
  }
  remove(id: string) { this.last.delete(id); this.aim.delete(id); }

  /** Sigue corriendo: vivo, sin haber cruzado y sin tener ya su disparo en cola. */
  private running(p: ArenaPlayer) { return p.combat.alive && !this.state.crossed.includes(p.id) && !this.queue.includes(p.id); }
  private condemn(p: ArenaPlayer) { this.queue.push(p.id); }

  /** El cañón más cercano a la persona (en el plano): el que la ve primero. */
  private nearestCannon(p: ArenaPlayer) {
    let best = 0, bestDistance = Infinity;
    nominaData.canones.forEach((c, i) => { const d = Math.hypot(c[0] - p.state.position.x, c[2] - p.state.position.z); if (d < bestDistance) { bestDistance = d; best = i; } });
    return best;
  }
  private shoot(p: ArenaPlayer, tick: number) {
    const c = p.combat;
    c.health = 0; c.armor = 0; c.alive = false; c.deaths++; c.state = 'Empty'; c.respawnTick = tick + ticks(3600);
    this.out.set(p.id, this.state.round);
    c.lastElimination = { tick, byId: 'sniper', byName: 'Francotirador', cause: 'payroll' };
    this.state.shots.push({ id: p.id, tick, cannon: this.nearestCannon(p) });
  }

  /** Un paso. Devuelve true cuando la partida ya puede mostrar resultados. `endsTick` es el fin del tiempo total. */
  update(tick: number, players: readonly ArenaPlayer[], endsTick: number): boolean {
    const s = this.state, ordered = [...players].sort((a, b) => a.id.localeCompare(b.id));
    s.shots = s.shots.filter(shot => tick - shot.tick < shotMemoryTicks);
    // Cruzar la meta: de ahí en adelante nadie los vigila.
    for (const p of ordered) if (this.running(p) && p.state.position.z >= nominaData.metaZ) s.crossed.push(p.id);
    if (!s.closing) {
      if (tick >= endsTick) {
        // Se acabó el tiempo: Omino-Pal mira y dispara a todos los que faltan.
        s.closing = true; this.timedOut = true; s.phase = 'watching'; s.phaseTick = tick; s.phaseEndsTick = tick + ticks(payrollConfig.closeSeconds);
        // Los que van más cerca de la meta caen primero.
        for (const p of [...ordered].sort((a, b) => b.state.position.z - a.state.position.z || a.id.localeCompare(b.id))) if (this.running(p)) this.condemn(p);
      } else if (tick >= s.phaseEndsTick) this.nextPhase(tick);
      else if (s.phase === 'watching' && tick >= s.phaseTick + ticks(payrollConfig.graceSeconds)) {
        const limit = payrollConfig.stillMetersPerSecond / networkConfig.simulationHz, maxLook = payrollConfig.lookDegrees * Math.PI / 180;
        for (const p of ordered) {
          const before = this.last.get(p.id);
          // Detrás de la línea de salida nadie corre peligro: Omino-Pal solo vigila a quien ya salió.
          if (!this.running(p) || p.state.position.z < nominaData.salidaZ || !before) continue;
          // La mirada de referencia se toma al acabarse el margen: girar la cámara más que unos grados desde ahí también delata.
          const ref = this.aim.get(p.id) ?? { yaw: p.yaw, pitch: p.pitch }; this.aim.set(p.id, ref);
          const turned = Math.abs(Math.atan2(Math.sin(p.yaw - ref.yaw), Math.cos(p.yaw - ref.yaw))) > maxLook || Math.abs(p.pitch - ref.pitch) > maxLook;
          if (turned || Math.hypot(p.state.position.x - before.x, p.state.position.z - before.z) > limit || Math.abs(p.state.position.y - before.y) > 0.03) this.condemn(p);
        }
      }
    }
    // Un disparo a la vez; con muchos condenados la pausa se acorta para que no tarden demasiado.
    while (this.queue.length && !ordered.some(p => p.id === this.queue[0] && p.combat.alive)) this.queue.shift();
    if (this.queue.length && tick >= this.nextShotTick) {
      const victim = ordered.find(p => p.id === this.queue[0])!; this.queue.shift();
      this.shoot(victim, tick); this.lastShotTick = tick;
      this.nextShotTick = tick + ticks(Math.min(0.4, Math.max(0.12, 2.5 / (this.queue.length + 1))));
    }
    for (const p of ordered) this.last.set(p.id, { ...p.state.position });
    // Termina cuando ya no queda nadie corriendo ni en cola y se vio el último disparo.
    const resolved = this.queue.length === 0 && (s.closing || (ordered.length > 0 && !ordered.some(p => this.running(p))));
    return resolved && tick >= this.lastShotTick + ticks(payrollConfig.closeSeconds);
  }

  private nextPhase(tick: number) {
    const s = this.state;
    if (s.phase === 'singing') { this.aim.clear(); s.phase = 'watching'; s.phaseTick = tick; s.phaseEndsTick = tick + this.watchTicks(); }
    else if (s.phase === 'watching') { s.phase = 'returning'; s.phaseTick = tick; s.phaseEndsTick = tick + ticks(payrollConfig.returnSeconds); }
    else { s.cycle++; s.songTicks = ticks(songSecondsFor(s.cycle)); s.phase = 'singing'; s.phaseTick = tick; s.phaseEndsTick = tick + s.songTicks + this.turnDelayTicks(); }
  }
}
