import { defaultCharacterLook } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import { movementConfig, networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { maps } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { MapRuntime } from './map-runtime';
import { neutralInput } from '@office/protocol';
import type { ArenaPlayer, PlayerInput } from '@office/protocol';
import { createMovementState } from './movement';
import { bodyHeight, movePlayer } from './hunt-rules';
import { PropHunt } from './prop-hunt';
import { propBody } from './prop-layout';
import { canOccupy } from './collision';
import { createCombatState, stepCombat } from './combat';
export function playerCollider(player: Pick<ArenaPlayer, 'id' | 'state' | 'disguise'>): BoxCollider {
  const p = player.state.position, r = player.disguise ? propBody(player.disguise.prop).radius : movementConfig.radius;
  return { id: `player-${player.id}`, min: { x: p.x - r, y: p.y, z: p.z - r }, max: { x: p.x + r, y: p.y + bodyHeight(player), z: p.z + r } };
}
/** Mundo puro por sala. No posee relojes, conexiones ni objetos gráficos. */
export class ArenaSimulation {
  readonly players = new Map<string, ArenaPlayer>();
  tick = 0;
  readonly map;
  readonly environment: MapRuntime;
  readonly hunt: PropHunt | undefined;
  constructor(id: MapId = 'corporate-floor-practice', seed = 1) {
    this.map = maps[id]; this.environment = new MapRuntime(id);
    if (id === 'office-tower-props') { this.hunt = new PropHunt(seed); this.environment.seed = this.hunt.state.seed; }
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
    this.players.set(id, player); return player;
  }
  removePlayer(id: string) { this.players.delete(id); this.environment.remove(id); this.hunt?.remove(id); }
  setConnected(id: string, connected: boolean, discardThrough?: number) {
    const player = this.players.get(id);
    if (player) { player.connected = connected; if (discardThrough !== undefined) player.lastProcessedSequence = Math.max(player.lastProcessedSequence, discardThrough); }
  }
  step(inputs: ReadonlyMap<string, PlayerInput>) {
    this.tick++;
    this.environment.update(this.tick, [...this.players.values()]);
    if (this.hunt) { this.hunt.update(this.tick, [...this.players.values()], this.map.spawns); this.environment.seed = this.hunt.state.seed; }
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
      if (!this.environment.carry(player, intent)) player.state = movePlayer(player, this.hunt?.state.phase, player.state, intent, solids, this.map.stepHeight);
      if (input) { player.yaw = input.yaw; player.pitch = input.pitch; player.lastProcessedSequence = input.sequence; }
    }
    // Movimiento primero; combate despues. Una eliminacion se aplica una sola vez.
    for (const player of [...this.players.values()].sort((a, b) => a.id.localeCompare(b.id)))
      stepCombat(player, inputs.get(player.id), [...this.players.values()], this.environment.solids(this.tick), this.tick, this.hunt);
  }
  snapshot(): ArenaPlayer[] { return structuredClone([...this.players.values()]); }
}
