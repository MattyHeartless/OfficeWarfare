import type { PlayerId, Vec3, WorldSnapshot, MatchPhase } from '@office/shared';
import type { PlayerInput } from '@office/protocol';
import type { ModeDefinition } from '@office/game-config';
export { createMovementState, stepMovement } from './movement';
export type { MovementInput, MovementState } from './movement';
export { canOccupy, sweepAxis } from './collision';
export { ArenaSimulation, playerCollider } from './arena';
export { findPushTarget } from './payroll';
export { obstaculoCuadro, obstaculoToca, obstaculoAlCampo } from './obstaculos';
export { stumbleInput, isStunned } from './stun';
export type { Stun } from './stun';
/** Los contratos no contienen Babylon, React, sockets ni tiempo de pared. */
export interface CollisionWorld { overlaps(min: Vec3, max: Vec3): boolean }
export interface Simulation {
  enqueue(player: PlayerId, input: PlayerInput): void;
  step(): WorldSnapshot;
  addPlayer(id: PlayerId, spawn: Vec3): void;
  removePlayer(id: PlayerId): void;
}
export interface ModeContext { readonly tick: number; readonly alivePlayers: readonly PlayerId[] }
export interface ModeDecision { readonly phase: MatchPhase; readonly winningPlayers: readonly PlayerId[] }
export interface GameMode {
  readonly definition: ModeDefinition;
  start(context: ModeContext): void;
  update(context: ModeContext): ModeDecision;
  onElimination(attacker: PlayerId | null, target: PlayerId): void;
}

export { createCombatState, stepCombat, rayBox } from './combat';
export { lookDirection } from './geometry';
export { movePlayer, aimedProp, aimOrigin, bodyHeight, hitBox, maxHealthOf } from './hunt-rules';
export { layoutProps, propBody, propBox, propHalf, propTypes } from './prop-layout';
export type { PlacedProp } from './prop-layout';
export { PropHunt } from './prop-hunt';
export { cloneColliders } from './clones';
export { noiseOffset } from './hunt-noise';
export { GrenadeSystem } from './grenade';
export { PickupSystem, pickupSpots } from './pickups';
export { applyDamage, regenerate } from './combat';
export { rideMove, cabinShell } from './ride';
export { canBoard, heliCamera, heliSeat, heliBoxes, heliMuzzle } from './helicopter';

export { MapRuntime, createMapState, mapSolids, insideLift, liftHeight } from './map-runtime';
export { airTicks, headUnderWater, waterSurface } from './water';
export { wetLength } from './water-bullets';
