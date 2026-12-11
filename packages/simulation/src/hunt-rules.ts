import { combatConfig, fpsConfig, movementConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { MapId, WaterVolume } from '@office/game-config/maps';
import { huntConfig } from '@office/game-config/prop-hunt';
import type { ArenaPlayer, HuntState } from '@office/protocol';
import type { Vec3 } from '@office/shared';
import { rayBox, lookDirection } from './geometry';
import { layoutProps, propBody, propBox, propHalf } from './prop-layout';
import type { PlacedProp } from './prop-layout';
import { stepMovement } from './movement';
import type { MovementInput, MovementState } from './movement';

/** Reglas que comparten el servidor y la predicción del cliente. */
export function movePlayer(player: Pick<ArenaPlayer, 'role' | 'disguise'>, phase: HuntState['phase'] | undefined,
  state: MovementState, input: MovementInput, solids: readonly BoxCollider[], stepHeight: number, water: readonly WaterVolume[] = [], tiring = false): MovementState {
  // Los cazadores esperan quietos mientras los demás se esconden.
  if (phase === 'hiding' && player.role === 'hunter') input = { ...input, moveX: 0, moveZ: 0, jump: false };
  if (!player.disguise) return stepMovement(state, input, solids, stepHeight, undefined, water, tiring);
  if (player.disguise.frozen) return { ...state, velocity: { x: 0, y: 0, z: 0 }, jumpHeld: input.jump };
  const { height } = propBody(player.disguise.prop), radius = propHalf(player.disguise.prop, player.disguise.yaw);
  return stepMovement(state, input, solids, stepHeight, { radius, height, speed: input.sprint ? huntConfig.propSprintSpeed : huntConfig.propSpeed }, water);
}

export function bodyHeight(player: Pick<ArenaPlayer, 'state' | 'disguise'>) {
  if (player.disguise) return propBody(player.disguise.prop).height;
  return player.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight;
}

/** Caja que reciben los disparos. */
export function hitBox(player: ArenaPlayer): BoxCollider {
  const p = player.state.position, r = movementConfig.radius;
  if (player.disguise) return propBox(player.disguise.prop, p, player.disguise.yaw, player.id);
  return { id: player.id, min: { x: p.x - r, y: p.y, z: p.z - r }, max: { x: p.x + r, y: p.y + bodyHeight(player), z: p.z + r } };
}

/** Punto desde el que se apunta: los ojos, o por encima del disfraz (cámara en tercera persona). */
export function aimOrigin(player: Pick<ArenaPlayer, 'state' | 'disguise'>): Vec3 {
  const p = player.state.position;
  const y = player.disguise ? Math.min(huntConfig.cameraMaxHeight, bodyHeight(player) + huntConfig.cameraRise) : bodyHeight(player) - fpsConfig.eyeInset;
  return { x: p.x, y: p.y + y, z: p.z };
}

/** Objeto bajo la mira, sin atravesar muros ni puertas. */
export function aimedProp(player: Pick<ArenaPlayer, 'state' | 'disguise'>, yaw: number, pitch: number, seed: number, solids: readonly BoxCollider[], mapId: MapId = 'office-tower-props'): PlacedProp | null {
  const origin = aimOrigin(player), direction = lookDirection(yaw, pitch);
  let distance: number = huntConfig.reach, id = '';
  for (const solid of solids) {
    const hit = rayBox(origin, direction, solid, distance);
    if (hit !== null && hit < distance) { distance = hit; id = solid.id; }
  }
  return id.startsWith('prop-') ? layoutProps(seed, mapId)[Number(id.slice(5))] ?? null : null;
}

export const maxHealthOf = (player: Pick<ArenaPlayer, 'disguise'>) => player.disguise ? propBody(player.disguise.prop).health : combatConfig.maxHealth;
