import { fpsConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { huntConfig as config, defaultHuntSettings } from '@office/game-config/prop-hunt';
import type { HuntSettings } from '@office/game-config/prop-hunt';
import type { ArenaPlayer, HuntState, PlayerInput } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { canOccupy } from './collision';
import { createCombatState } from './combat';
import { cloneBox, cloneColliders, cloneOnRay } from './clones';
import { noiseOffset } from './hunt-noise';
import { createMovementState } from './movement';
import { aimedProp, maxHealthOf } from './hunt-rules';
import { propBody, propHalf, seededRandom } from './prop-layout';
import type { MapId } from '@office/game-config/maps';

const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);

/** Rondas, disfraces e infección. Sin relojes ni azar externo: todo sale de la semilla inicial. */
export class PropHunt {
  readonly state: HuntState;
  private held = new Map<string, { transform: boolean; revert: boolean; freeze: boolean; clone: boolean }>();
  private nextClone = 1;
  private settings: HuntSettings = { ...defaultHuntSettings };
  private hunterTurns = new Map<string, number>();

  /** Con sala de espera, cada ronda la inicia el anfitrión. */
  /** De qué mapa salen los objetos que se pueden imitar. */
  mapId: MapId = 'office-tower-props';
  constructor(private readonly baseSeed: number, private readonly manual = false, private readonly placePlayers?: (tick: number, players: readonly ArenaPlayer[]) => void) {
    this.state = { phase: 'waiting', seed: baseSeed >>> 0, round: 0, endsTick: 0, winner: null, lastFound: null, clones: [] };
  }

  join(player: ArenaPlayer) {
    // Quien llega con la cacería empezada entra cazando.
    player.role = this.state.phase === 'hunting' || this.state.phase === 'ended' ? 'hunter' : 'hidden';
    player.disguise = null; player.changes = 0; player.clonesUsed = 0; player.noiseTick = 0; player.found = false;
  }
  remove(id: string) { this.held.delete(id); this.hunterTurns.delete(id); this.removeClonesOf(id); }
  private removeClonesOf(owner: string) { this.state.clones = this.state.clones.filter((c) => c.owner !== owner); }
  /** Un disparo, golpe o explosión deshace el clon: no da puntos ni cuenta como hallazgo. */
  breakClone(id: number) { this.state.clones = this.state.clones.filter((c) => c.id !== id); }
  cloneOnRay(origin: Vec3, direction: Vec3, length: number) { return cloneOnRay(this.state.clones, origin, direction, length); }
  /** Al empezar una partida nueva: tiempos elegidos y turnos de cazador en cero. */
  /** Hallazgos y rondas aguantadas de cada quien en la partida, para las monedas. */
  readonly tally = new Map<string, { finds: number; survived: number }>();
  private count(id: string, key: 'finds' | 'survived') { const entry = this.tally.get(id) ?? { finds: 0, survived: 0 }; entry[key]++; this.tally.set(id, entry); }
  newMatch(settings: HuntSettings) { this.settings = { ...settings }; this.hunterTurns.clear(); this.tally.clear(); }

  /** Vuelve a la espera sin repartir roles. */
  reset(players: readonly ArenaPlayer[]) {
    Object.assign(this.state, { phase: 'waiting', endsTick: 0, winner: null, lastFound: null, clones: [] });
    for (const p of players) this.join(p);
  }

  startRound(tick: number, players: ArenaPlayer[], spawns: readonly Vec3[]) {
    const s = this.state;
    s.round++;
    s.seed = (this.baseSeed + Math.imul(s.round, 0x9e3779b1)) >>> 0;
    s.phase = 'hiding'; s.endsTick = tick + ticks(this.settings.hideSeconds); s.winner = null; s.lastFound = null; s.clones = [];
    const random = seededRandom(s.seed ^ 0x5bf03635);
    // Al azar, pero primero quienes menos veces han empezado cazando.
    const turns = (p: ArenaPlayer) => this.hunterTurns.get(p.id) ?? 0;
    const order = [...players].sort((a, b) => a.id.localeCompare(b.id)).map(p => ({ p, key: random() })).sort((a, b) => turns(a.p) - turns(b.p) || a.key - b.key);
    const hunters = Math.max(1, Math.ceil(players.length / config.playersPerHunter));
    order.forEach(({ p }, index) => {
      const { eliminations, deaths, shots, reloads } = p.combat;
      p.combat = { ...createCombatState(tick), eliminations, deaths, shots, reloads };
      p.role = index < hunters ? 'hunter' : 'hidden';
      if (p.role === 'hunter') this.hunterTurns.set(p.id, turns(p) + 1);
      p.disguise = null; p.changes = 0; p.clonesUsed = 0; p.noiseTick = 0; p.found = false;
      p.state = createMovementState(spawns[p.slot % spawns.length]!);
    });
    this.placePlayers?.(tick, players);
  }

  /** Devuelve true cuando la ronda terminó y hay que volver a la sala de espera. */
  update(tick: number, players: ArenaPlayer[], spawns: readonly Vec3[]): boolean {
    const s = this.state, connected = players.filter(p => p.connected).length;
    if (s.phase === 'waiting') {
      if (connected < config.minPlayers) s.endsTick = 0;
      else if (!s.endsTick) s.endsTick = tick + ticks(config.startSeconds);
      else if (tick >= s.endsTick) this.startRound(tick, players, spawns);
      return false;
    }
    if (s.phase === 'ended') {
      if (tick < s.endsTick) return false;
      if (this.manual) return true;
      if (connected >= config.minPlayers) this.startRound(tick, players, spawns);
      else this.reset(players);
      return false;
    }
    const hidden = players.filter(p => p.role === 'hidden'), hunters = players.filter(p => p.role === 'hunter');
    const end = (winner: 'hunters' | 'hidden') => { s.phase = 'ended'; s.winner = winner; s.endsTick = tick + ticks(config.endSeconds); return false; };
    if (!hunters.length) return end('hidden');
    if (!hidden.length) return end('hunters');
    if (s.phase === 'hiding') {
      if (tick >= s.endsTick) { s.phase = 'hunting'; s.endsTick = tick + ticks(this.settings.huntSeconds); }
      return false;
    }
    const total = ticks(this.settings.huntSeconds), elapsed = tick - (s.endsTick - total);
    // Puntos por aguantar, repartidos a lo largo de la cacería.
    const gained = Math.floor(config.survivalPoints * Math.min(total, elapsed) / total) - Math.floor(config.survivalPoints * Math.max(0, elapsed - 1) / total);
    if (gained > 0) for (const p of hidden) if (p.connected) p.points = (p.points ?? 0) + gained;
    if (tick >= s.endsTick) {
      for (const p of hidden) if (p.connected) { p.points = (p.points ?? 0) + config.survivorBonus; this.count(p.id, 'survived'); }
      return end('hidden');
    }
    const every = ticks(config.noiseSeconds);
    for (const p of hidden) { const since = elapsed - noiseOffset(players, p.id); if (since > 0 && since % every === 0) p.noiseTick = tick; }
    return false;
  }

  /** Transformarse, volver a ser godín, quedarse quieto y girar. */
  use(player: ArenaPlayer, input: PlayerInput, solids: readonly BoxCollider[]) {
    const before = this.held.get(player.id) ?? { transform: false, revert: false, freeze: false, clone: false };
    this.held.set(player.id, { transform: input.transform, revert: input.revert, freeze: input.freeze, clone: input.clone });
    if (player.role !== 'hidden' || !player.combat.alive || this.state.phase === 'ended') return;
    const fraction = player.combat.health / maxHealthOf(player);
    const heal = () => { player.combat.health = Math.max(1, Math.round(maxHealthOf(player) * fraction)); };
    const limited = this.state.phase === 'hunting';
    if (input.transform && !before.transform) {
      const target = aimedProp(player, input.yaw, input.pitch, this.state.seed, solids, this.mapId);
      if (!target || (limited && (player.changes ?? 0) >= config.maxChanges)) return;
      const { height } = propBody(target.prop), half = propHalf(target.prop, target.yaw);
      const lifted = { ...player.state.position, y: player.state.position.y + fpsConfig.groundTolerance * 2 };
      // El objeto choca con su tamaño real; si al transformarte quedaría dentro de algo, te acomoda en el hueco libre más cercano.
      const spot = [[0, 0], ...[0.3, 0.6, 0.9, 1.2].flatMap(d => Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * d, Math.sin(i * Math.PI / 4) * d] as const))]
        .map(([dx, dz]) => ({ ...lifted, x: lifted.x + dx!, z: lifted.z + dz! })).find(point => canOccupy(point, height, solids, half));
      if (!spot) return;
      player.disguise = { prop: target.prop, yaw: target.yaw, frozen: false };
      player.state = { ...player.state, position: spot, crouched: false };
      if (limited) player.changes = (player.changes ?? 0) + 1;
      heal(); return;
    }
    if (!player.disguise) return;
    if (input.revert && !before.revert) {
      if (!canOccupy(player.state.position, 1.8, solids)) return;
      player.disguise = null; heal(); return;
    }
    if (input.freeze && !before.freeze) player.disguise.frozen = !player.disguise.frozen;
    if (input.clone && !before.clone) this.leaveClone(player);
    if (input.turn) {
      const yaw = player.disguise.yaw + input.turn * config.turnRadiansPerSecond * fpsConfig.stepSeconds;
      const next = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      // No gira si al hacerlo el objeto largo quedaría dentro de una pared u otro objeto.
      if (canOccupy(player.state.position, propBody(player.disguise.prop).height, solids, propHalf(player.disguise.prop, next))) player.disguise.yaw = next;
    }
  }

  /** Deja una copia del disfraz donde estás. No se encima con otro clon y cada ronda hay un tope. */
  private leaveClone(player: ArenaPlayer) {
    const disguise = player.disguise;
    if (!disguise || (player.clonesUsed ?? 0) >= config.maxClones) return;
    const clone = { id: this.nextClone, owner: player.id, prop: disguise.prop, yaw: disguise.yaw, position: { ...player.state.position } };
    const box = cloneBox(clone);
    if (cloneColliders(this.state.clones, box).length < this.state.clones.length) return;
    this.nextClone++;
    this.state.clones = [...this.state.clones, clone];
    player.clonesUsed = (player.clonesUsed ?? 0) + 1;
  }

  /** Un escondido hallado se vuelve cazador tras unos segundos. */
  found(target: ArenaPlayer, hunter: ArenaPlayer, tick: number) {
    hunter.points = (hunter.points ?? 0) + config.findPoints; this.count(hunter.id, 'finds');
    target.role = 'hunter'; target.disguise = null; target.found = true;
    this.removeClonesOf(target.id);
    target.combat.respawnTick = tick + ticks(config.foundSeconds);
    this.state.lastFound = target.name;
  }

}
