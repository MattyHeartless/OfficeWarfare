import { strike } from './combat';
import { hitBox, rayPlayer } from './hunt-rules';
import { stepWaterBullets } from './water-bullets';
import type { WaterBullet } from './water-bullets';
import { combatConfig, waterConfig, grenadeConfig, fallConfig, heliConfig } from '@office/game-config';
import { airTicks, headUnderWater } from './water';
import { cleanLoadout, meleeWeapons, weaponSlots } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import type { MatchSummary } from '@office/game-config';
import { defaultCharacterLook } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import { movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { maps, isArena, isHuntMap, isBalneario, isPayroll, isVecindario, heliSpawn } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { MapRuntime } from './map-runtime';
import { neutralInput } from '@office/protocol';
import type { ArenaPlayer, LobbyState, PlayerInput } from '@office/protocol';
import { huntConfig, defaultHuntSettings } from '@office/game-config/prop-hunt';
import type { HuntSettings } from '@office/game-config/prop-hunt';
import { createMovementState } from './movement';
import { bodyHeight, movePlayer } from './hunt-rules';
import { PropHunt } from './prop-hunt';
import { PayrollRun } from './payroll';
import { isStunned, stumbleInput } from './stun';
import { payrollConfig, payrollChoices, roundSecondsFor, botConfig } from '@office/game-config/payroll';
import { BotDriver, botLook } from './bots';
import { propHalf } from './prop-layout';
import { canOccupy } from './collision';
import { createCombatState, stepCombat, regenerate } from './combat';
import { GrenadeSystem } from './grenade';
import { RocketSystem } from './rocket';
import { cloneColliders } from './clones';
import { PickupSystem, pickupSpots, dropFound } from './pickups';
import { HeliKey } from './heli-key';
import { defaultFfaSettings, ffaChoices, ffaConfig, ffaMaps, huntMaps } from '@office/game-config/ffa';
import type { FfaSettings, FfaSettingsChange } from '@office/game-config/ffa';
import type { Vec3 } from '@office/shared';
import { SpawnSelector } from './spawn-selector';
const fullRoomMessage = 'La sala está llena.';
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
  /** Sala de «Solo»: la crea una persona sola y se inicia sin esperar a nadie. */
  setSolo() { if (this.lobby) this.lobby.solo = true; }
  private get minimum() { return this.lobby?.solo ? 1 : this.hunt ? huntConfig.minPlayers : this.payroll ? payrollConfig.minPlayers : ffaConfig.minPlayers; }
  /** «Corre por tu nómina», cuando la sala juega ese modo. */
  payroll: PayrollRun | undefined;
  readonly lobby: LobbyState | undefined;
  readonly grenades = new GrenadeSystem();
  readonly rockets = new RocketSystem();
  private waterBullets: WaterBullet[] = [];
  private readonly heliKey: HeliKey;
  readonly vests: PickupSystem; readonly mugs: PickupSystem; readonly medkits: PickupSystem; readonly jugs: PickupSystem; readonly snipers: PickupSystem; readonly bazookas: PickupSystem;
  private readonly respawnForever = 30 * 3600 * 30;
  private readonly spawnSelector: SpawnSelector;
  private readonly botDriver: BotDriver;
  private readonly lastSpawns = new Map<string, Vec3>();
  private readonly seed: number;
  private readonly withLobby: boolean;
  private newHunt(mapId: MapId) {
    const hunt = new PropHunt(this.seed, this.withLobby, (tick, players) => this.placePlayers(players, tick));
    hunt.mapId = mapId; return hunt;
  }
  constructor(id: MapId = 'corporate-floor-practice', seed = 1, withLobby = false) {
    this.spawnSelector = new SpawnSelector(seed); this.botDriver = new BotDriver(seed);
    this.vests = new PickupSystem('vest', seed); this.mugs = new PickupSystem('mug', seed); this.medkits = new PickupSystem('medkit', seed); this.jugs = new PickupSystem('jug', seed); this.snipers = new PickupSystem('sniper', seed + 1); this.bazookas = new PickupSystem('bazooka', seed + 2);
    this.map = maps[id]; this.environment = new MapRuntime(id); this.resetVests();
    this.heliKey = new HeliKey(seed); this.resetKey();
    if (withLobby) this.lobby = { phase: 'lobby', host: '', ready: [], round: 0, settings: { ...defaultHuntSettings }, maxPlayers: networkConfig.defaultPlayers };
    this.seed = seed; this.withLobby = withLobby;
    if (isHuntMap(id)) { this.hunt = this.newHunt(id); this.environment.seed = this.hunt.state.seed; }
    if (isPayroll(id)) this.payroll = new PayrollRun(seed);
    if (this.lobby && !this.hunt) this.lobby.ffa = { settings: { ...defaultFfaSettings, mapId: ffaMaps.find(m => m === id) ?? (isPayroll(id) ? 'nomina' : 'office-tower'), ...(isPayroll(id) ? { durationSeconds: payrollConfig.defaultSeconds } : {}) }, revision: 0, loaded: [], deadlineTick: 0, endsTick: 0, result: null };
  }
  setFfaSettings(id: string, settings: FfaSettingsChange) {
    if (!this.lobby?.ffa || this.lobby.phase !== 'lobby' || this.lobby.host !== id) return;
    const current = this.lobby.ffa.settings, payroll = !!this.payroll;
    // Cada modo acepta solo sus mapas y sus tiempos.
    if (settings.mapId && isPayroll(settings.mapId) !== payroll) return;
    // Los bots solo existen en «Corre por tu nómina».
    if (settings.bots !== undefined && (!payroll || !Number.isInteger(settings.bots) || settings.bots < 0 || settings.bots > botConfig.max)) return;
    if (settings.durationSeconds !== undefined && !(payroll ? payrollChoices.timeSeconds : ffaChoices.durationSeconds as readonly number[]).includes(settings.durationSeconds)) return;
    this.lobby.ffa.settings = { mapId: settings.mapId ?? current.mapId, durationSeconds: settings.durationSeconds ?? current.durationSeconds, eliminationLimit: settings.eliminationLimit ?? current.eliminationLimit, meleeOnly: settings.meleeOnly ?? current.meleeOnly, bots: settings.bots ?? current.bots }; this.lobby.ready = [];
    if (payroll && settings.bots !== undefined) this.syncBots(settings.bots);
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
  /** Pone o quita bots hasta llegar a `count` (solo en la sala de espera). Si ya no caben, se queda con los que cupieron y la configuración lo refleja. */
  private syncBots(count: number) {
    const lobby = this.lobby;
    if (!lobby || lobby.phase !== 'lobby') return;
    const bots = [...this.players.values()].filter(p => p.bot).sort((a, b) => a.slot - b.slot);
    while (bots.length > count) this.removePlayer(bots.pop()!.id);
    let number = 1;
    while (bots.length < count) {
      while (this.players.has(`bot-${number}`)) number++;
      try { bots.push(this.addPlayer(`bot-${number}`, `Bot ${number}`, botLook(this.seed + number * 7919), true)); }
      // Sin lugar libre en el mapa (o en la sala) ya no se agregan más: no es un error, es el límite.
      catch (error) { if (error instanceof Error && error.message === fullRoomMessage) break; throw error; }
    }
    if (lobby.ffa) lobby.ffa.settings.bots = bots.length;
  }
  /** Quien creó la sala cambia entre Todos contra todos y Prop Hunt, conservando el lugar (edificio o balneario). */
  setMode(id: string, mode: 'ffa' | 'prop-hunt' | 'payroll') {
    const lobby = this.lobby, current = this.hunt ? 'prop-hunt' : this.payroll ? 'payroll' : 'ffa';
    if (!lobby || lobby.phase !== 'lobby' || lobby.host !== id || mode === current) return;
    const balneario = isBalneario(this.hunt ? this.map.id : lobby.ffa?.settings.mapId ?? this.map.id);
    if (this.payroll) this.syncBots(0);
    lobby.ready = [];
    for (const player of this.players.values()) { delete player.role; delete player.disguise; delete player.changes; delete player.clonesUsed; delete player.noiseTick; delete player.found; }
    this.payroll = undefined;
    if (mode === 'prop-hunt') {
      this.map = maps[balneario ? 'balneario-props' : 'office-tower-props'];
      delete lobby.ffa; this.hunt = this.newHunt(this.map.id);
    } else if (mode === 'payroll') {
      this.map = maps.nomina; this.hunt = undefined; this.payroll = new PayrollRun(this.seed);
      lobby.ffa = { settings: { ...defaultFfaSettings, mapId: 'nomina', durationSeconds: payrollConfig.defaultSeconds }, revision: 0, loaded: [], deadlineTick: 0, endsTick: 0, result: null };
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
    const none = !!this.hunt || isHuntMap(this.map.id) || isPayroll(this.map.id);
    for (const system of [this.vests, this.mugs, this.medkits, this.jugs, this.snipers, this.bazookas]) system.reset(none ? [] : pickupSpots(system.kind, this.map.spawns, isArena(this.map.id)));
  }
  /** La llave del helicóptero cambia de lugar en cada partida. */
  private resetKey() {
    const spawn = heliSpawn(this.map.id);
    if (spawn) this.environment.state.key = this.heliKey.place(this.map.spawns, spawn, this.tick);
  }
  private stepKey() {
    const { key, heli } = this.environment.state, spawn = heliSpawn(this.map.id);
    if (key && heli && spawn) this.heliKey.step(key, heli, spawn, this.map.spawns, [...this.players.values()], this.environment.solidsWithoutHeli(this.tick), this.tick);
  }
  private resetPlayers() {
    this.environment = new MapRuntime(this.map.id); this.grenades.clear(), this.rockets.clear(); this.resetVests(); this.resetKey();
    for (const p of this.players.values()) {
      dropFound(p); p.combat = createCombatState(this.tick); p.points = 0;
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
    ffa.result = { reason, winners, ranking: ranking.slice(0, 128) }; lobby.phase = 'results'; this.grenades.clear(), this.rockets.clear();
    if (reason !== 'loading') this.matchSummary = { mode: 'ffa', completed: reason !== 'players', players: [...this.players.values()].map(p => ({
      id: p.id, eliminations: p.combat.eliminations, finds: 0, survived: 0, winner: p.combat.eliminations > 0 && winners.includes(p.id) })) };
  }
  /** «Corre por tu nómina», por rondas: quien no cruza cae y mira con cámara libre; los que cruzan repiten. Gana la última persona viva. */
  private finishPayroll() {
    const lobby = this.lobby, ffa = lobby?.ffa, run = this.payroll;
    if (!lobby || !ffa || !run || lobby.phase === 'results') return;
    const everyone = [...this.players.values()], alive = everyone.filter(p => p.combat.alive);
    // Solo hay ganador si queda exactamente una persona viva; si todas caen en la misma ronda, nadie gana.
    const winner = alive.length === 1 ? alive[0]!.id : null, round = run.state.round;
    const roundOut = (id: string) => run.out.get(id) ?? round;
    const ordered = [...everyone].sort((a, b) => Number(b.id === winner) - Number(a.id === winner) || Number(b.combat.alive) - Number(a.combat.alive) || roundOut(b.id) - roundOut(a.id) || a.id.localeCompare(b.id));
    const ranking = ordered.map((p, i) => ({ id: p.id, name: p.name, eliminations: 0, deaths: p.combat.alive ? 0 : 1, crossed: p.id === winner, order: i + 1, round: roundOut(p.id) }));
    ffa.result = { reason: run.timedOut ? 'time' : 'limit', winners: winner ? [winner] : [], ranking: ranking.slice(0, 128) };
    lobby.phase = 'results';
    // Con bots no se pagan clips (`botConfig.paysClips`).
    if (botConfig.paysClips || !everyone.some(p => p.bot)) this.matchSummary = { mode: 'payroll', completed: true, players: everyone.map(p => ({ id: p.id, eliminations: 0, finds: 0, survived: p.id === winner ? round : roundOut(p.id) - 1, winner: p.id === winner })) };
  }
  /** Terminó una ronda: si queda una persona (o se jugó a solas) se acaba la partida; si no, pausa y siguiente ronda. */
  private endPayrollRound() {
    const run = this.payroll!, alive = [...this.players.values()].filter(p => p.combat.alive);
    if (alive.length <= 1 || run.initial <= 1) this.finishPayroll(); else run.beginIntermission(this.tick);
  }
  private nextPayrollRound(ffa: NonNullable<LobbyState['ffa']>) {
    const run = this.payroll!, survivors = [...this.players.values()].filter(p => p.combat.alive).sort((a, b) => a.slot - b.slot), round = run.state.round + 1;
    survivors.forEach((p, i) => {
      p.combat = createCombatState(this.tick); p.state = createMovementState(this.map.spawns[i % this.map.spawns.length]!); p.yaw = this.map.spawnYaw; p.pitch = 0;
    });
    // Con más sobrevivientes que puntos de salida (muchos bots) se reparten en huecos libres, para que nadie aparezca encima de otro.
    if (survivors.length > this.map.spawns.length) this.placePlayers(survivors, this.tick);
    run.begin(this.tick, survivors, round);
    ffa.endsTick = this.tick + roundSecondsFor(ffa.settings.durationSeconds, round) * networkConfig.simulationHz;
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
  /** Quien creó la sala termina la partida en curso y todos regresan a la sala de espera, sin premios. */
  stop(id: string) {
    const lobby = this.lobby;
    if (!lobby || id !== lobby.host || !['loading', 'countdown', 'playing'].includes(lobby.phase)) return;
    lobby.phase = 'lobby'; lobby.ready = []; lobby.round = 0;
    if (lobby.ffa) { lobby.ffa.result = null; lobby.ffa.loaded = []; lobby.ffa.endsTick = 0; lobby.ffa.deadlineTick = 0; }
    this.matchSummary = null; this.grenades.clear(), this.rockets.clear(); this.waterBullets = [];
    this.resetPlayers();
    if (this.hunt) { this.hunt.reset([...this.players.values()]); this.environment.seed = this.hunt.state.seed; }
  }
  /** Del podio de regreso a la sala de espera. */
  again(id: string) {
    if (this.lobby?.phase === 'results' && id === this.lobby.host) { this.lobby.phase = 'lobby'; this.lobby.ready = []; }
  }
  /** Cupo de la sala: solo quien la creó, antes de empezar y nunca menos de quienes ya están. */
  setMaxPlayers(id: string, maxPlayers: number) {
    if (this.lobby?.phase === 'lobby' && id === this.lobby.host && maxPlayers >= this.humans && maxPlayers <= networkConfig.maxPlayers) this.lobby.maxPlayers = maxPlayers;
  }
  /** Por qué no se puede empezar todavía; null si ya se puede. */
  startBlocker(): 'players' | 'ready' | null {
    const connected = [...this.players.values()].filter(p => p.connected);
    if (connected.length < this.minimum) return 'players';
    return connected.some(p => !p.bot && p.id !== this.lobby?.host && !this.lobby?.ready.includes(p.id)) ? 'ready' : null;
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
    lobby.phase = 'playing'; lobby.ready = []; lobby.round = 1; this.grenades.clear(), this.rockets.clear();
    this.hunt?.newMatch(lobby.settings);
    const players = [...this.players.values()];
    for (const player of players) {
      dropFound(player); player.combat = createCombatState(this.tick); player.points = 0;
      player.state = createMovementState(this.map.spawns[player.slot % this.map.spawns.length]!);
      player.yaw = this.map.spawnYaw; player.pitch = 0;
    }
    if (this.hunt) { this.hunt.startRound(this.tick, players, this.map.spawns); this.environment.seed = this.hunt.state.seed; }
    return true;
  }
  /** Cuántas personas hay (sin contar bots). */
  private get humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  addPlayer(id: string, name: string, appearance: CharacterLook = defaultCharacterLook, bot = false): ArenaPlayer {
    if (this.players.has(id)) throw new Error('El jugador ya pertenece a la sala.');
    const occupied = new Set([...this.players.values()].map((p) => p.slot));
    const slot = Array.from({ length: networkConfig.maxParticipants }, (_, index) => index).find((index) => !occupied.has(index)) ?? -1;
    const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.combat.alive).map(playerCollider)];
    const activeHunt = !!this.hunt && this.hunt.state.phase !== 'waiting';
    // Entrar con la partida en marcha: se aparece como al revivir, lejos de los demás.
    const activeMatch = activeHunt || (!!this.lobby?.ffa && this.lobby.phase !== 'lobby');
    const spawn = activeMatch ? this.chooseSpawn(solids, [...this.players.values()].filter(p => p.combat.alive), id)
      : this.map.spawns.find((point) => canOccupy(point, movementConfig.standingHeight, solids)) ?? this.besideSpawns(solids).find((point) => canOccupy(point, movementConfig.standingHeight, solids));
    // El cupo de la sala es de personas; los bots solo tienen el tope del servidor.
    if (slot < 0 || !spawn || (bot ? this.players.size >= networkConfig.maxParticipants : this.humans >= (this.lobby?.maxPlayers ?? networkConfig.defaultPlayers))) throw new Error(fullRoomMessage);
    const player: ArenaPlayer = { id, name, appearance: structuredClone(appearance), slot, connected: true, yaw: this.map.spawnYaw, pitch: 0, lastProcessedSequence: -1, state: createMovementState(spawn), combat: createCombatState(this.tick), ...(bot ? { bot: true } : {}) };
    this.hunt?.join(player);
    if (this.lobby && !this.lobby.host) this.lobby.host = id;
    // «Corre por tu nómina»: quien llega con la partida en marcha mira con cámara libre hasta la siguiente partida.
    if (this.payroll && this.lobby && this.lobby.phase !== 'lobby') { player.combat.alive = false; player.combat.health = 0; player.combat.respawnTick = this.tick + this.respawnForever; }
    this.players.set(id, player); this.lockLoadout(player); if (activeMatch) this.lastSpawns.set(id, { ...spawn });
    // Quien llega mientras otros cargan el mapa les da otra vez el plazo completo.
    if (this.lobby?.ffa && this.lobby.phase === 'loading') this.lobby.ffa.deadlineTick = this.tick + ffaConfig.loadingSeconds * networkConfig.simulationHz;
    return player;
  }
  removePlayer(id: string) {
    const leaving = this.players.get(id);
    if (leaving && this.lobby?.ffa && this.lobby.phase !== 'lobby' && this.lobby.phase !== 'results') this.departed.push({ id, name: leaving.name, eliminations: leaving.combat.eliminations, deaths: leaving.combat.deaths });
    const { key, heli } = this.environment.state;
    if (leaving && key?.holder === id && heli) this.heliKey.drop(key, leaving, heli, this.environment.solidsWithoutHeli(this.tick), this.tick);
    this.players.delete(id); this.botDriver.remove(id); this.payroll?.remove(id); this.picks.delete(id); this.lastSpawns.delete(id); this.environment.remove(id); this.hunt?.remove(id); this.grenades.remove(id);
    if (!this.lobby) return;
    this.lobby.ready = this.lobby.ready.filter(other => other !== id);
    if (this.lobby.host === id) {
      // Los bots nunca son quien creó la sala.
      const people = [...this.players.values()].filter(p => !p.bot);
      this.lobby.host = (people.find(p => p.connected) ?? people[0])?.id ?? '';
    }
  }
  setConnected(id: string, connected: boolean, discardThrough?: number) {
    const player = this.players.get(id);
    if (!connected && this.lobby?.ffa) this.lobby.ffa.loaded = this.lobby.ffa.loaded.filter(p => p !== id);
    if (player) { player.connected = connected; if (discardThrough !== undefined) player.lastProcessedSequence = Math.max(player.lastProcessedSequence, discardThrough); }
  }
  step(received: ReadonlyMap<string, PlayerInput>) {
    this.tick++;
    const lobby = this.lobby, ffa = lobby?.ffa;
    if (lobby && ffa && lobby.phase !== 'lobby' && lobby.phase !== 'results') {
      // Los jugadores desconectados conservan su plaza hasta vencer el plazo de reconexión.
      if (this.players.size < this.minimum) this.finishFfa('players');
      else if (lobby.phase === 'loading') {
        if ([...this.players.values()].every(p => p.connected && (p.bot || ffa.loaded.includes(p.id)))) {
          lobby.phase = 'countdown'; ffa.deadlineTick = this.tick + (ffaConfig.countdownSeconds + (this.payroll ? payrollConfig.briefingSeconds : 0)) * networkConfig.simulationHz;
        } else if (this.tick >= ffa.deadlineTick) this.finishFfa('loading');
      } else if (lobby.phase === 'countdown' && [...this.players.values()].some(p => !p.connected)) {
        lobby.phase = 'loading'; ffa.deadlineTick = this.tick + ffaConfig.loadingSeconds * networkConfig.simulationHz;
      } else if (lobby.phase === 'countdown' && this.tick >= ffa.deadlineTick) {
        this.resetPlayers(); lobby.phase = 'playing'; ffa.endsTick = this.tick + ffa.settings.durationSeconds * networkConfig.simulationHz;
        this.payroll?.start(this.tick, [...this.players.values()]);
      } else if (lobby.phase === 'playing' && !this.payroll && this.tick >= ffa.endsTick) this.finishFfa('time');
    }
    // En la sala de espera y en el podio nadie se mueve ni dispara.
    if (this.lobby && this.lobby.phase !== 'playing') {
      for (const [id, input] of received) { const p = this.players.get(id); if (p) p.lastProcessedSequence = input.sequence; }
      this.grenades.clear(), this.rockets.clear(); this.waterBullets = [];
      return;
    }
    // Los bots «teclean» igual que las personas: sus entradas se suman a las que llegaron.
    const inputs = this.payroll && this.payroll.state.phase !== 'intermission' && [...this.players.values()].some(p => p.bot) ? new Map([...received, ...this.botDriver.inputs([...this.players.values()], this.payroll, this.tick)]) : received;
    this.environment.update(this.tick, [...this.players.values()]);
    if (this.hunt) {
      const finished = this.hunt.update(this.tick, [...this.players.values()], this.map.spawns);
      this.environment.seed = this.hunt.state.seed;
      if (finished && this.lobby) {
        const players = [...this.players.values()];
        if (this.lobby.round < this.lobby.settings.rounds && players.filter(p => p.connected).length >= huntConfig.minPlayers) {
          this.lobby.round++; this.grenades.clear(), this.rockets.clear(); this.waterBullets = [];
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
    this.stepKey();
    this.environment.fly([...this.players.values()], inputs, this.tick, { hitBox, rayPlayer, strike: (pilot, target, amount, origin) => strike(pilot, target, amount, origin, this.tick) });
    const pilot = this.environment.state.heli?.pilot;
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      let input = inputs.get(player.id);
      // Aturdido por una explosión: lo que mandó se cambia por pasos al azar (el cliente calcula los mismos).
      if (input && isStunned(player.stun, input.sequence)) input = stumbleInput(input, player.stun!.seed);
      if (!player.combat.alive) {
        if (input) player.lastProcessedSequence = input.sequence;
        if (!this.payroll && player.connected && this.tick >= player.combat.respawnTick) {
          const others = [...this.players.values()].filter(p => p.id !== player.id && p.combat.alive);
          const solids = [...this.environment.solids(this.tick), ...others.map(playerCollider)];
          const spawn = this.chooseSpawn(solids, others, player.id);
          if (spawn) {
            const { eliminations, deaths, shots, reloads, lastElimination } = player.combat;
            dropFound(player);
            player.combat = { ...createCombatState(this.tick), eliminations, deaths, shots, reloads, lastElimination };
            player.state = createMovementState(spawn); this.falls.delete(player.id); player.yaw = this.map.spawnYaw; player.pitch = 0;
            this.lastSpawns.set(player.id, { ...spawn });
          }
        }
        continue;
      }
      // Quien pilota no camina: el helicóptero ya lo movió.
      if (player.id === pilot) { this.falls.delete(player.id); if (input) { player.yaw = input.yaw; player.pitch = input.pitch; player.lastProcessedSequence = input.sequence; } continue; }
      const intent = input ?? { ...neutralInput(player.lastProcessedSequence, player.yaw, player.pitch), jump: player.state.jumpHeld };
      if (input) this.environment.use(player, input, this.tick, [...this.players.values()]);
      const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.id !== player.id && p.combat.alive).map(playerCollider),
        ...cloneColliders(this.hunt?.state.clones ?? [], playerCollider(player))];
      if (input) this.hunt?.use(player, input, solids);
      if (!this.environment.carry(player, intent, this.hunt?.state.phase)) player.state = movePlayer(player, this.hunt?.state.phase, player.state, intent, solids, this.map.stepHeight, this.map.water, !!this.payroll);
      this.land(player);
      this.breathe(player);
      if (input) { player.yaw = input.yaw; player.pitch = input.pitch; player.lastProcessedSequence = input.sequence; }
    }
    // «Corre por tu nómina»: sin armas, sin recogibles; solo Omino-Pal decide quién vive.
    if (this.payroll && ffa) {
      if (this.payroll.state.phase === 'intermission') { if (this.tick >= this.payroll.state.phaseEndsTick) this.nextPayrollRound(ffa); return; }
      this.payroll.blast(this.tick, [...this.players.values()]);
      this.payroll.hazards(this.tick, [...this.players.values()]);
      this.payroll.push(this.tick, [...this.players.values()], inputs);
      if (this.payroll.update(this.tick, [...this.players.values()], ffa.endsTick)) this.endPayrollRound();
      return;
    }
    // Movimiento primero; combate despues. Una eliminacion se aplica una sola vez.
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      if (!this.hunt) regenerate(player, this.tick);
      if (player.id === pilot) continue;
      this.grenades.request(player, inputs.get(player.id), this.tick, this.hunt);
      stepCombat(player, inputs.get(player.id), [...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt,
        this.map.water && { water: this.map.water, launch: (bullet) => this.waterBullets.push(bullet) }, this.environment.vehicle(player.id, this.tick), (range) => this.rockets.launch(player, range));
      // Un balazo o golpe que llega a un cristal lo rompe (la bala se queda en él).
      const shot = player.combat.lastShot;
      if (shot && shot.tick === this.tick) this.environment.shatter(shot.origin, shot.point);
      if (this.ffaLimit()) return;
    }
    if (this.waterBullets.length) this.waterBullets = stepWaterBullets(this.waterBullets, [...this.players.values()], this.map.water ?? [], !!this.hunt,
      (bullet, target) => { strike(this.players.get(bullet.ownerId), target, bullet.damage, bullet.origin, this.tick, this.hunt); }, this.hunt);
    if (this.ffaLimit()) return;
    this.rockets.step([...this.players.values()], this.environment, this.tick, this.hunt);
    if (this.ffaLimit()) return;
    this.grenades.step([...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt);
    for (const g of this.grenades.list) if (g.exploded && g.kind !== 'jug') {
      this.environment.blast(g.position, grenadeConfig.blastRadius * 0.6);
      // Cada explosión le pega al helicóptero una sola vez.
      if (this.blasted.has(g.id)) continue;
      this.blasted.add(g.id);
      const owner = this.grenades.ownerOf(g.id), thrower = owner ? this.players.get(owner) : undefined;
      if (thrower && this.environment.blastHeli(g.position, grenadeConfig.blastRadius, heliConfig.grenade, thrower.id, this.tick)) thrower.combat.hitTick = this.tick;
    }
    for (const system of [this.vests, this.mugs, this.medkits, this.jugs]) system.step([...this.players.values()], this.tick);
    // En «Solo cuerpo a cuerpo» no hay armas de fuego tiradas.
    if (!this.lobby?.ffa?.settings.meleeOnly) for (const system of [this.snipers, this.bazookas]) system.step([...this.players.values()], this.tick);
    for (const player of this.players.values()) this.grenades.recharge(player, this.tick);
    this.ffaLimit();
  }
  /** Altura máxima de cada quien desde que dejó el piso: al tocarlo, lo que cayó de más le hace daño (Vecindario). */
  private falls = new Map<string, number>();
  private blasted = new Set<number>();
  private land(player: ArenaPlayer) {
    const { grounded, position } = player.state, peak = this.falls.get(player.id);
    if (!isVecindario(this.map.id) || this.environment.state.lift.riders.includes(player.id)) { this.falls.delete(player.id); return; }
    if (!grounded) { this.falls.set(player.id, Math.max(peak ?? position.y, position.y)); return; }
    this.falls.delete(player.id);
    const extra = peak === undefined ? 0 : peak - position.y - fallConfig.safeHeight;
    if (extra <= 0) return;
    const c = player.combat, damage = Math.min(c.health, Math.round(extra * fallConfig.damagePerMeter));
    c.health -= damage; c.lastDamage = { tick: this.tick, origin: { ...position }, amount: damage };
    if (c.health > 0) return;
    c.alive = false; c.deaths++; c.state = 'Empty'; c.respawnTick = this.tick + airTicks(combatConfig.respawnSeconds);
    c.lastElimination = { tick: this.tick, byId: player.id, byName: player.name, cause: 'fall' };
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
