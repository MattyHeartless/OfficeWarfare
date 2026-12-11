import { strike } from './combat';
import { stepWaterBullets } from './water-bullets';
import type { WaterBullet } from './water-bullets';
import { combatConfig, waterConfig } from '@office/game-config';
import { airTicks, headUnderWater } from './water';
import { cleanLoadout, meleeWeapons, weaponSlots } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import type { MatchSummary } from '@office/game-config';
import { defaultCharacterLook } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import { movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { maps, isArena, isHuntMap, isBalneario } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { MapRuntime } from './map-runtime';
import { neutralInput } from '@office/protocol';
import type { ArenaPlayer, LobbyState, PlayerInput } from '@office/protocol';
import { huntConfig, defaultHuntSettings } from '@office/game-config/prop-hunt';
import type { HuntSettings } from '@office/game-config/prop-hunt';
import { createMovementState } from './movement';
import { bodyHeight, movePlayer } from './hunt-rules';
import { PropHunt } from './prop-hunt';
import { propHalf } from './prop-layout';
import { canOccupy } from './collision';
import { createCombatState, stepCombat, regenerate } from './combat';
import { GrenadeSystem } from './grenade';
import { PickupSystem, pickupSpots } from './pickups';
import { defaultFfaSettings, ffaConfig, ffaMaps, huntMaps } from '@office/game-config/ffa';
import type { FfaSettings, FfaSettingsChange } from '@office/game-config/ffa';
import type { Vec3 } from '@office/shared';
import { SpawnSelector } from './spawn-selector';
export function playerCollider(player: Pick<ArenaPlayer, 'id' | 'state' | 'disguise'>): BoxCollider {
  const p = player.state.position, h = player.disguise ? propHalf(player.disguise.prop, player.disguise.yaw) : { x: movementConfig.radius, z: movementConfig.radius };
  return { id: `player-${player.id}`, min: { x: p.x - h.x, y: p.y, z: p.z - h.z }, max: { x: p.x + h.x, y: p.y + bodyHeight(player), z: p.z + h.z } };
}
/** Mundo puro por sala. No posee relojes, conexiones ni objetos gráficos. */
export class ArenaSimulation {
  readonly players = new Map<string, ArenaPlayer>();
  tick = 0;
  map;
  environment: MapRuntime;
  /** Resumen de la partida que acaba de terminar; la sala lo recoge para dar monedas y lo borra. */
  matchSummary: MatchSummary | null = null;
  private departed: NonNullable<NonNullable<LobbyState['ffa']>['result']>['ranking'] = [];
  hunt: PropHunt | undefined;
  readonly lobby: LobbyState | undefined;
  readonly grenades = new GrenadeSystem();
  private waterBullets: WaterBullet[] = [];
  readonly vests: PickupSystem; readonly mugs: PickupSystem; readonly medkits: PickupSystem; readonly jugs: PickupSystem;
  private readonly spawnSelector: SpawnSelector;
  private readonly lastSpawns = new Map<string, Vec3>();
  private readonly seed: number;
  private readonly withLobby: boolean;
  private newHunt(mapId: MapId) {
    const hunt = new PropHunt(this.seed, this.withLobby, (tick, players) => this.placePlayers(players, tick));
    hunt.mapId = mapId; return hunt;
  }
  constructor(id: MapId = 'corporate-floor-practice', seed = 1, withLobby = false) {
    this.spawnSelector = new SpawnSelector(seed);
    this.vests = new PickupSystem('vest', seed); this.mugs = new PickupSystem('mug', seed); this.medkits = new PickupSystem('medkit', seed); this.jugs = new PickupSystem('jug', seed);
    this.map = maps[id]; this.environment = new MapRuntime(id); this.resetVests();
    if (withLobby) this.lobby = { phase: 'lobby', host: '', ready: [], round: 0, settings: { ...defaultHuntSettings }, maxPlayers: networkConfig.defaultPlayers };
    this.seed = seed; this.withLobby = withLobby;
    if (isHuntMap(id)) { this.hunt = this.newHunt(id); this.environment.seed = this.hunt.state.seed; }
    if (this.lobby && !this.hunt) this.lobby.ffa = { settings: { ...defaultFfaSettings, mapId: ffaMaps.find(m => m === id) ?? 'office-tower' }, revision: 0, loaded: [], deadlineTick: 0, endsTick: 0, result: null };
  }
  setFfaSettings(id: string, settings: FfaSettingsChange) {
    if (!this.lobby?.ffa || this.lobby.phase !== 'lobby' || this.lobby.host !== id) return;
    const current = this.lobby.ffa.settings;
    this.lobby.ffa.settings = { mapId: settings.mapId ?? current.mapId, durationSeconds: settings.durationSeconds ?? current.durationSeconds, eliminationLimit: settings.eliminationLimit ?? current.eliminationLimit, meleeOnly: settings.meleeOnly ?? current.meleeOnly }; this.lobby.ready = [];
    for (const player of this.players.values()) this.lockLoadout(player);
  }
  /** «Solo cuerpo a cuerpo»: todos con todas las armas de golpe y ninguna de fuego, sin importar lo comprado. Lo que cada quien había elegido se guarda y vuelve al apagar la opción. */
  private readonly picks = new Map<string, WeaponId[] | undefined>();
  private lockLoadout(player: ArenaPlayer, chosen?: WeaponId[]) {
    if (this.lobby?.ffa?.settings.meleeOnly) {
      if (chosen) this.picks.set(player.id, chosen); else if (!this.picks.has(player.id)) this.picks.set(player.id, player.loadout);
      player.loadout = [...meleeWeapons];
    } else if (this.picks.has(player.id)) {
      const back = this.picks.get(player.id); this.picks.delete(player.id);
      if (back) player.loadout = back; else delete player.loadout;
    }
  }
  /** Prop Hunt: quien creó la sala cambia de mapa en la sala de espera; todos lo cargan antes de empezar. */
  setHuntMap(id: string, mapId: typeof huntMaps[number]) {
    if (!this.hunt || !this.lobby || this.lobby.phase !== 'lobby' || this.lobby.host !== id || this.map.id === mapId) return;
    this.map = maps[mapId]; this.hunt.mapId = mapId; this.lobby.ready = [];
    this.resetPlayers(); this.environment.seed = this.hunt.state.seed;
  }
  /** Quien creó la sala cambia entre Todos contra todos y Prop Hunt, conservando el lugar (edificio o balneario). */
  setMode(id: string, mode: 'ffa' | 'prop-hunt') {
    const lobby = this.lobby;
    if (!lobby || lobby.phase !== 'lobby' || lobby.host !== id || (mode === 'prop-hunt') === !!this.hunt) return;
    const balneario = isBalneario(this.hunt ? this.map.id : lobby.ffa?.settings.mapId ?? this.map.id);
    lobby.ready = [];
    for (const player of this.players.values()) { delete player.role; delete player.disguise; delete player.changes; delete player.noiseTick; delete player.found; }
    if (mode === 'prop-hunt') {
      this.map = maps[balneario ? 'balneario-props' : 'office-tower-props'];
      delete lobby.ffa; this.hunt = this.newHunt(this.map.id);
    } else {
      const mapId = balneario ? 'balneario' : 'office-tower';
      this.map = maps[mapId]; this.hunt = undefined;
      lobby.ffa = { settings: { ...defaultFfaSettings, mapId }, revision: 0, loaded: [], deadlineTick: 0, endsTick: 0, result: null };
    }
    this.resetPlayers();
    if (this.hunt) { this.hunt.reset([...this.players.values()]); this.environment.seed = this.hunt.state.seed; }
  }
  loaded(id: string, mapId: FfaSettings['mapId'], revision: number) {
    const ffa = this.lobby?.ffa;
    if (!ffa || this.lobby?.phase !== 'loading' || this.map.id !== mapId || ffa.revision !== revision || !this.players.get(id)?.connected) return;
    if (!ffa.loaded.includes(id)) ffa.loaded.push(id);
  }
  /** En Prop Hunt no hay chalecos. */
  private resetVests() {
    const none = !!this.hunt || isHuntMap(this.map.id);
    for (const system of [this.vests, this.mugs, this.medkits, this.jugs]) system.reset(none ? [] : pickupSpots(system.kind, this.map.spawns, isArena(this.map.id)));
  }
  private resetPlayers() {
    this.environment = new MapRuntime(this.map.id); this.grenades.clear(); this.resetVests();
    for (const p of this.players.values()) {
      p.combat = createCombatState(this.tick); p.points = 0;
      p.state = createMovementState(this.map.spawns[p.slot % this.map.spawns.length]!);
      p.yaw = this.map.spawnYaw; p.pitch = 0;
    }
    this.placePlayers([...this.players.values()], this.tick);
  }
  private chooseSpawn(solids: readonly BoxCollider[], others: readonly ArenaPlayer[], id: string): Vec3 | undefined {
    // El piso de práctica conserva sus posiciones de prueba. El edificio reparte entre sus seis pisos.
    const pick = (points: readonly Vec3[]) => !isArena(this.map.id) ? points.find(p => canOccupy(p, movementConfig.standingHeight, solids))
      : this.spawnSelector.pick(points, solids, others.map(p => p.state.position), this.lastSpawns.get(id));
    // Con más personas que puntos de aparición, se usan huecos libres junto a ellos.
    return pick(this.map.spawns) ?? pick(this.besideSpawns(solids));
  }
  /** Lugares con piso alrededor de cada punto de aparición. */
  private besideSpawns(solids: readonly BoxCollider[]): Vec3[] {
    return [0.9, 1.8, 2.7].flatMap(r => this.map.spawns.flatMap(s => [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]
      .map(([x, z]) => ({ x: s.x + x!, y: s.y, z: s.z + z! }))))
      .filter(p => canOccupy(p, movementConfig.standingHeight, solids) && !canOccupy({ ...p, y: p.y - 0.3 }, movementConfig.standingHeight, solids));
  }
  private placePlayers(players: readonly ArenaPlayer[], tick: number) {
    // El piso de práctica usa un punto por persona; solo hace falta repartir si no alcanzan.
    if (!isArena(this.map.id) && players.length <= this.map.spawns.length) return;
    if (this.hunt) this.environment.seed = this.hunt.state.seed;
    const placed: ArenaPlayer[] = [], plan: { player: ArenaPlayer; position: Vec3 }[] = [];
    for (const player of [...players].sort((a, b) => a.slot - b.slot)) {
      const solids = [...this.environment.solids(tick), ...placed.map(playerCollider)];
      const position = this.chooseSpawn(solids, placed, player.id);
      if (!position) throw new Error('No hay un punto de aparición libre en el mapa.');
      plan.push({ player, position }); placed.push({ ...player, state: createMovementState(position) });
    }
    for (const { player, position } of plan) {
      player.state = createMovementState(position); player.yaw = this.map.spawnYaw; player.pitch = 0;
      this.lastSpawns.set(player.id, { ...position });
    }
  }
  private finishFfa(reason: NonNullable<NonNullable<LobbyState['ffa']>['result']>['reason']) {
    const lobby = this.lobby, ffa = lobby?.ffa;
    if (!lobby || !ffa || lobby.phase === 'results') return;
    const ranking = [...this.departed, ...[...this.players.values()].map(p => ({ id: p.id, name: p.name, eliminations: p.combat.eliminations, deaths: p.combat.deaths }))]
      .sort((a, b) => b.eliminations - a.eliminations || a.deaths - b.deaths || a.id.localeCompare(b.id));
    const eligible = ranking.filter(p => this.players.has(p.id));
    const winners = reason === 'players' || reason === 'loading' ? [] : eligible.filter(p => p.eliminations === eligible[0]?.eliminations).map(p => p.id);
    ffa.result = { reason, winners, ranking: ranking.slice(0, 128) }; lobby.phase = 'results'; this.grenades.clear();
    if (reason !== 'loading') this.matchSummary = { mode: 'ffa', completed: reason !== 'players', players: [...this.players.values()].map(p => ({
      id: p.id, eliminations: p.combat.eliminations, finds: 0, survived: 0, winner: p.combat.eliminations > 0 && winners.includes(p.id) })) };
  }
  private ffaLimit() {
    const ffa = this.lobby?.ffa;
    if (ffa && [...this.players.values()].some(p => p.combat.eliminations >= ffa.settings.eliminationLimit)) { this.finishFfa('limit'); return true; }
    return false;
  }
  /** Lo que el jugador tiene (sin definir = todo) y, de entrada, un equipo con eso. */
  setOwned(id: string, owned?: WeaponId[]) {
    const player = this.players.get(id);
    if (!player) return;
    if (owned) player.owned = owned;
    const available = owned ?? weaponSlots;
    player.loadout = cleanLoadout(available, available); this.lockLoadout(player, player.loadout);
  }
  setLoadout(id: string, weapons: readonly WeaponId[]) {
    const player = this.players.get(id);
    if (!player || this.lobby?.phase !== 'lobby') return;
    const chosen = cleanLoadout(weapons, player.owned ?? weaponSlots);
    if (this.lobby?.ffa?.settings.meleeOnly) this.lockLoadout(player, chosen); else player.loadout = chosen;
  }
  setReady(id: string, ready: boolean) {
    const lobby = this.lobby;
    if (!lobby || lobby.phase !== 'lobby' || !this.players.has(id)) return;
    lobby.ready = lobby.ready.filter(other => other !== id);
    if (ready) lobby.ready.push(id);
  }
  setSettings(id: string, settings: HuntSettings) {
    if (this.lobby?.phase === 'lobby' && id === this.lobby.host) this.lobby.settings = { ...settings };
  }
  /** Del podio de regreso a la sala de espera. */
  again(id: string) {
    if (this.lobby?.phase === 'results' && id === this.lobby.host) { this.lobby.phase = 'lobby'; this.lobby.ready = []; }
  }
  /** Cupo de la sala: solo quien la creó, antes de empezar y nunca menos de quienes ya están. */
  setMaxPlayers(id: string, maxPlayers: number) {
    if (this.lobby?.phase === 'lobby' && id === this.lobby.host && maxPlayers >= this.players.size && maxPlayers <= networkConfig.maxPlayers) this.lobby.maxPlayers = maxPlayers;
  }
  /** Por qué no se puede empezar todavía; null si ya se puede. */
  startBlocker(): 'players' | 'ready' | null {
    const connected = [...this.players.values()].filter(p => p.connected);
    if (connected.length < (this.hunt ? huntConfig.minPlayers : ffaConfig.minPlayers)) return 'players';
    return connected.some(p => p.id !== this.lobby?.host && !this.lobby?.ready.includes(p.id)) ? 'ready' : null;
  }
  /** Solo quien creó la sala, y con todos listos. */
  start(id: string): boolean {
    const lobby = this.lobby;
    if (!lobby || lobby.phase !== 'lobby' || id !== lobby.host || this.startBlocker()) return false;
    if (lobby.ffa) {
      const ffa = lobby.ffa;
      this.map = maps[ffa.settings.mapId]; this.resetPlayers(); this.departed = [];
      ffa.revision++; ffa.loaded = []; ffa.result = null; ffa.endsTick = 0;
      ffa.deadlineTick = this.tick + ffaConfig.loadingSeconds * networkConfig.simulationHz;
      lobby.phase = 'loading'; lobby.ready = []; lobby.round = 1; return true;
    }
    lobby.phase = 'playing'; lobby.ready = []; lobby.round = 1; this.grenades.clear();
    this.hunt?.newMatch(lobby.settings);
    const players = [...this.players.values()];
    for (const player of players) {
      player.combat = createCombatState(this.tick); player.points = 0;
      player.state = createMovementState(this.map.spawns[player.slot % this.map.spawns.length]!);
      player.yaw = this.map.spawnYaw; player.pitch = 0;
    }
    if (this.hunt) { this.hunt.startRound(this.tick, players, this.map.spawns); this.environment.seed = this.hunt.state.seed; }
    return true;
  }
  addPlayer(id: string, name: string, appearance: CharacterLook = defaultCharacterLook): ArenaPlayer {
    if (this.players.has(id)) throw new Error('El jugador ya pertenece a la sala.');
    const occupied = new Set([...this.players.values()].map((p) => p.slot));
    const slot = Array.from({ length: networkConfig.maxPlayers }, (_, index) => index).find((index) => !occupied.has(index)) ?? -1;
    const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.combat.alive).map(playerCollider)];
    const activeHunt = !!this.hunt && this.hunt.state.phase !== 'waiting';
    // Entrar con la partida en marcha: se aparece como al revivir, lejos de los demás.
    const activeMatch = activeHunt || (!!this.lobby?.ffa && this.lobby.phase !== 'lobby');
    const spawn = activeMatch ? this.chooseSpawn(solids, [...this.players.values()].filter(p => p.combat.alive), id)
      : this.map.spawns.find((point) => canOccupy(point, movementConfig.standingHeight, solids)) ?? this.besideSpawns(solids).find((point) => canOccupy(point, movementConfig.standingHeight, solids));
    if (slot < 0 || !spawn || this.players.size >= (this.lobby?.maxPlayers ?? networkConfig.defaultPlayers)) throw new Error('La sala está llena.');
    const player: ArenaPlayer = { id, name, appearance: structuredClone(appearance), slot, connected: true, yaw: this.map.spawnYaw, pitch: 0, lastProcessedSequence: -1, state: createMovementState(spawn), combat: createCombatState(this.tick) };
    this.hunt?.join(player);
    if (this.lobby && !this.lobby.host) this.lobby.host = id;
    this.players.set(id, player); this.lockLoadout(player); if (activeMatch) this.lastSpawns.set(id, { ...spawn });
    // Quien llega mientras otros cargan el mapa les da otra vez el plazo completo.
    if (this.lobby?.ffa && this.lobby.phase === 'loading') this.lobby.ffa.deadlineTick = this.tick + ffaConfig.loadingSeconds * networkConfig.simulationHz;
    return player;
  }
  removePlayer(id: string) {
    const leaving = this.players.get(id);
    if (leaving && this.lobby?.ffa && this.lobby.phase !== 'lobby' && this.lobby.phase !== 'results') this.departed.push({ id, name: leaving.name, eliminations: leaving.combat.eliminations, deaths: leaving.combat.deaths });
    this.players.delete(id); this.picks.delete(id); this.lastSpawns.delete(id); this.environment.remove(id); this.hunt?.remove(id); this.grenades.remove(id);
    if (!this.lobby) return;
    this.lobby.ready = this.lobby.ready.filter(other => other !== id);
    if (this.lobby.host === id) this.lobby.host = [...this.players.values()].find(p => p.connected)?.id ?? this.players.keys().next().value ?? '';
  }
  setConnected(id: string, connected: boolean, discardThrough?: number) {
    const player = this.players.get(id);
    if (!connected && this.lobby?.ffa) this.lobby.ffa.loaded = this.lobby.ffa.loaded.filter(p => p !== id);
    if (player) { player.connected = connected; if (discardThrough !== undefined) player.lastProcessedSequence = Math.max(player.lastProcessedSequence, discardThrough); }
  }
  step(inputs: ReadonlyMap<string, PlayerInput>) {
    this.tick++;
    const lobby = this.lobby, ffa = lobby?.ffa;
    if (lobby && ffa && lobby.phase !== 'lobby' && lobby.phase !== 'results') {
      // Los jugadores desconectados conservan su plaza hasta vencer el plazo de reconexión.
      if (this.players.size < ffaConfig.minPlayers) this.finishFfa('players');
      else if (lobby.phase === 'loading') {
        if ([...this.players.values()].every(p => p.connected && ffa.loaded.includes(p.id))) {
          lobby.phase = 'countdown'; ffa.deadlineTick = this.tick + ffaConfig.countdownSeconds * networkConfig.simulationHz;
        } else if (this.tick >= ffa.deadlineTick) this.finishFfa('loading');
      } else if (lobby.phase === 'countdown' && [...this.players.values()].some(p => !p.connected)) {
        lobby.phase = 'loading'; ffa.deadlineTick = this.tick + ffaConfig.loadingSeconds * networkConfig.simulationHz;
      } else if (lobby.phase === 'countdown' && this.tick >= ffa.deadlineTick) {
        this.resetPlayers(); lobby.phase = 'playing'; ffa.endsTick = this.tick + ffa.settings.durationSeconds * networkConfig.simulationHz;
      } else if (lobby.phase === 'playing' && this.tick >= ffa.endsTick) this.finishFfa('time');
    }
    // En la sala de espera y en el podio nadie se mueve ni dispara.
    if (this.lobby && this.lobby.phase !== 'playing') {
      for (const [id, input] of inputs) { const p = this.players.get(id); if (p) p.lastProcessedSequence = input.sequence; }
      this.grenades.clear(); this.waterBullets = [];
      return;
    }
    this.environment.update(this.tick, [...this.players.values()]);
    if (this.hunt) {
      const finished = this.hunt.update(this.tick, [...this.players.values()], this.map.spawns);
      this.environment.seed = this.hunt.state.seed;
      if (finished && this.lobby) {
        const players = [...this.players.values()];
        if (this.lobby.round < this.lobby.settings.rounds && players.filter(p => p.connected).length >= huntConfig.minPlayers) {
          this.lobby.round++; this.grenades.clear(); this.waterBullets = [];
          this.hunt.startRound(this.tick, players, this.map.spawns); this.environment.seed = this.hunt.state.seed;
        } else {
          const best = Math.max(0, ...players.map(p => p.points ?? 0));
          this.matchSummary = { mode: 'prop-hunt', completed: this.lobby.round >= this.lobby.settings.rounds, players: players.map(p => ({
            id: p.id, eliminations: 0, ...(this.hunt!.tally.get(p.id) ?? { finds: 0, survived: 0 }), winner: best > 0 && (p.points ?? 0) === best })) };
          this.lobby.phase = 'results'; this.hunt.reset(players);
        }
        return;
      }
    }
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      const input = inputs.get(player.id);
      if (!player.combat.alive) {
        if (input) player.lastProcessedSequence = input.sequence;
        if (player.connected && this.tick >= player.combat.respawnTick) {
          const others = [...this.players.values()].filter(p => p.id !== player.id && p.combat.alive);
          const solids = [...this.environment.solids(this.tick), ...others.map(playerCollider)];
          const spawn = this.chooseSpawn(solids, others, player.id);
          if (spawn) {
            const { eliminations, deaths, shots, reloads, lastElimination } = player.combat;
            player.combat = { ...createCombatState(this.tick), eliminations, deaths, shots, reloads, lastElimination };
            player.state = createMovementState(spawn); player.yaw = this.map.spawnYaw; player.pitch = 0;
            this.lastSpawns.set(player.id, { ...spawn });
          }
        }
        continue;
      }
      const intent = input ?? { ...neutralInput(player.lastProcessedSequence, player.yaw, player.pitch), jump: player.state.jumpHeld };
      if (input) this.environment.use(player, input, this.tick, [...this.players.values()]);
      const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.id !== player.id && p.combat.alive).map(playerCollider)];
      if (input) this.hunt?.use(player, input, solids);
      if (!this.environment.carry(player, intent, this.hunt?.state.phase)) player.state = movePlayer(player, this.hunt?.state.phase, player.state, intent, solids, this.map.stepHeight, this.map.water);
      this.breathe(player);
      if (input) { player.yaw = input.yaw; player.pitch = input.pitch; player.lastProcessedSequence = input.sequence; }
    }
    // Movimiento primero; combate despues. Una eliminacion se aplica una sola vez.
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      if (!this.hunt) regenerate(player, this.tick);
      this.grenades.request(player, inputs.get(player.id), this.tick, this.hunt);
      stepCombat(player, inputs.get(player.id), [...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt,
        this.map.water && { water: this.map.water, launch: (bullet) => this.waterBullets.push(bullet) });
      if (this.ffaLimit()) return;
    }
    if (this.waterBullets.length) this.waterBullets = stepWaterBullets(this.waterBullets, [...this.players.values()], this.map.water ?? [], !!this.hunt,
      (bullet, target) => { strike(this.players.get(bullet.ownerId), target, bullet.damage, bullet.origin, this.tick, this.hunt); });
    if (this.ffaLimit()) return;
    this.grenades.step([...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt);
    for (const system of [this.vests, this.mugs, this.medkits, this.jugs]) system.step([...this.players.values()], this.tick);
    for (const player of this.players.values()) this.grenades.recharge(player, this.tick);
    this.ffaLimit();
  }
  /** Bajo el agua se gasta el aire; sin aire se pierde vida (el chaleco no ayuda). En Prop Hunt no llega a matar. */
  private breathe(player: ArenaPlayer) {
    const c = player.combat, water = this.map.water;
    if (!water) return;
    if (player.disguise || !headUnderWater(player.state.position, player.state.crouched, water)) { c.air = Math.min(airTicks(), c.air + waterConfig.recoverRate); return; }
    if (c.air > 0) { c.air--; return; }
    if (this.tick % airTicks(waterConfig.drownSeconds) !== 0) return;
    const damage = Math.min(waterConfig.drownDamage, this.hunt ? c.health - 1 : c.health);
    if (damage <= 0) return;
    c.health -= damage; c.lastDamage = { tick: this.tick, origin: { ...player.state.position }, amount: damage };
    if (c.health > 0) return;
    c.alive = false; c.deaths++; c.state = 'Empty'; c.respawnTick = this.tick + airTicks(combatConfig.respawnSeconds);
    c.lastElimination = { tick: this.tick, byId: player.id, byName: player.name, cause: 'drown' };
  }
  snapshot(): ArenaPlayer[] { return structuredClone([...this.players.values()]); }
}
