import { defaultCharacterLook } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import { movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { maps } from '@office/game-config/maps';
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
import { createCombatState, stepCombat } from './combat';
import { GrenadeSystem } from './grenade';
export function playerCollider(player: Pick<ArenaPlayer, 'id' | 'state' | 'disguise'>): BoxCollider {
  const p = player.state.position, h = player.disguise ? propHalf(player.disguise.prop, player.disguise.yaw) : { x: movementConfig.radius, z: movementConfig.radius };
  return { id: `player-${player.id}`, min: { x: p.x - h.x, y: p.y, z: p.z - h.z }, max: { x: p.x + h.x, y: p.y + bodyHeight(player), z: p.z + h.z } };
}
/** Mundo puro por sala. No posee relojes, conexiones ni objetos gráficos. */
export class ArenaSimulation {
  readonly players = new Map<string, ArenaPlayer>();
  tick = 0;
  readonly map;
  readonly environment: MapRuntime;
  readonly hunt: PropHunt | undefined;
  readonly lobby: LobbyState | undefined;
  readonly grenades = new GrenadeSystem();
  constructor(id: MapId = 'corporate-floor-practice', seed = 1, withLobby = false) {
    this.map = maps[id]; this.environment = new MapRuntime(id);
    if (withLobby) this.lobby = { phase: 'lobby', host: '', ready: [], round: 0, settings: { ...defaultHuntSettings } };
    if (id === 'office-tower-props') { this.hunt = new PropHunt(seed, withLobby); this.environment.seed = this.hunt.state.seed; }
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
  /** Por qué no se puede empezar todavía; null si ya se puede. */
  startBlocker(): 'players' | 'ready' | null {
    const connected = [...this.players.values()].filter(p => p.connected);
    if (connected.length < (this.hunt ? huntConfig.minPlayers : 1)) return 'players';
    return connected.some(p => p.id !== this.lobby?.host && !this.lobby?.ready.includes(p.id)) ? 'ready' : null;
  }
  /** Solo quien creó la sala, y con todos listos. */
  start(id: string): boolean {
    const lobby = this.lobby;
    if (!lobby || lobby.phase !== 'lobby' || id !== lobby.host || this.startBlocker()) return false;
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
    const slot = this.map.spawns.findIndex((_, index) => !occupied.has(index));
    const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.combat.alive).map(playerCollider)];
    const spawn = this.map.spawns.find((point) => canOccupy(point, movementConfig.standingHeight, solids));
    if (!spawn || this.players.size >= networkConfig.maxPlayers) throw new Error('La sala está llena.');
    const player: ArenaPlayer = { id, name, appearance: structuredClone(appearance), slot, connected: true, yaw: this.map.spawnYaw, pitch: 0, lastProcessedSequence: -1, state: createMovementState(spawn), combat: createCombatState(this.tick) };
    this.hunt?.join(player);
    if (this.lobby && !this.lobby.host) this.lobby.host = id;
    this.players.set(id, player); return player;
  }
  removePlayer(id: string) {
    this.players.delete(id); this.environment.remove(id); this.hunt?.remove(id); this.grenades.remove(id);
    if (!this.lobby) return;
    this.lobby.ready = this.lobby.ready.filter(other => other !== id);
    if (this.lobby.host === id) this.lobby.host = this.players.keys().next().value ?? '';
  }
  setConnected(id: string, connected: boolean, discardThrough?: number) {
    const player = this.players.get(id);
    if (player) { player.connected = connected; if (discardThrough !== undefined) player.lastProcessedSequence = Math.max(player.lastProcessedSequence, discardThrough); }
  }
  step(inputs: ReadonlyMap<string, PlayerInput>) {
    this.tick++;
    // En la sala de espera y en el podio nadie se mueve ni dispara.
    if (this.lobby && this.lobby.phase !== 'playing') {
      for (const [id, input] of inputs) { const p = this.players.get(id); if (p) p.lastProcessedSequence = input.sequence; }
      this.grenades.clear();
      return;
    }
    this.environment.update(this.tick, [...this.players.values()]);
    if (this.hunt) {
      const finished = this.hunt.update(this.tick, [...this.players.values()], this.map.spawns);
      this.environment.seed = this.hunt.state.seed;
      if (finished && this.lobby) {
        const players = [...this.players.values()];
        if (this.lobby.round < this.lobby.settings.rounds && players.filter(p => p.connected).length >= huntConfig.minPlayers) {
          this.lobby.round++; this.grenades.clear();
          this.hunt.startRound(this.tick, players, this.map.spawns); this.environment.seed = this.hunt.state.seed;
        } else { this.lobby.phase = 'results'; this.hunt.reset(players); }
        return;
      }
    }
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id))) {
      const input = inputs.get(player.id);
      if (!player.combat.alive) {
        if (input) player.lastProcessedSequence = input.sequence;
        if (player.connected && this.tick >= player.combat.respawnTick) {
          const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.id !== player.id && p.combat.alive).map(playerCollider)];
          const spawn = this.map.spawns.find((point) => canOccupy(point, movementConfig.standingHeight, solids));
          if (spawn) {
            const { eliminations, deaths, shots, reloads } = player.combat;
            player.combat = { ...createCombatState(this.tick), eliminations, deaths, shots, reloads };
            player.state = createMovementState(spawn); player.yaw = this.map.spawnYaw; player.pitch = 0;
          }
        }
        continue;
      }
      const intent = input ?? { ...neutralInput(player.lastProcessedSequence, player.yaw, player.pitch), jump: player.state.jumpHeld };
      if (input) this.environment.use(player, input, this.tick, [...this.players.values()]);
      const solids = [...this.environment.solids(this.tick), ...[...this.players.values()].filter((p) => p.id !== player.id && p.combat.alive).map(playerCollider)];
      if (input) this.hunt?.use(player, input, solids);
      if (!this.environment.carry(player, intent, this.hunt?.state.phase)) player.state = movePlayer(player, this.hunt?.state.phase, player.state, intent, solids, this.map.stepHeight);
      if (input) { player.yaw = input.yaw; player.pitch = input.pitch; player.lastProcessedSequence = input.sequence; }
    }
    // Movimiento primero; combate despues. Una eliminacion se aplica una sola vez.
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id)))
      stepCombat(player, inputs.get(player.id), [...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt);
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id))) this.grenades.request(player, inputs.get(player.id), this.tick, this.hunt);
    this.grenades.step([...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt);
  }
  snapshot(): ArenaPlayer[] { return structuredClone([...this.players.values()]); }
}
