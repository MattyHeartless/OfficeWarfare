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

/**
 * Cuerpo que reciben las balas, medido sobre el personaje: [medio ancho, alto de abajo, alto de arriba, atrás, adelante],
 * en metros y girado según hacia dónde mira. Agachado la cabeza se adelanta y queda por encima de la cápsula de movimiento.
 */
const bodyParts = {
  standing: [[0.2, 0, 0.95, -0.17, 0.2], [0.28, 0.92, 1.53, -0.15, 0.17], [0.15, 1.53, 1.83, -0.14, 0.15]],
  crouched: [[0.27, 0, 0.55, -0.22, 0.34], [0.3, 0.45, 1.05, -0.15, 0.34], [0.15, 1.02, 1.3, 0.11, 0.41]]
} as const;

/** Distancia a la que un rayo toca a la persona (null si pasa de largo). Disfrazada, cuenta la caja del objeto. */
export function rayPlayer(origin: Vec3, direction: Vec3, player: ArenaPlayer, range: number): number | null {
  if (player.disguise) return rayBox(origin, direction, hitBox(player), range);
  const p = player.state.position, sin = Math.sin(player.yaw), cos = Math.cos(player.yaw), dx = origin.x - p.x, dz = origin.z - p.z;
  // El rayo se pasa a los ejes de la persona: x de lado, z hacia donde mira.
  const from = { x: dx * cos - dz * sin, y: origin.y - p.y, z: dx * sin + dz * cos };
  const to = { x: direction.x * cos - direction.z * sin, y: direction.y, z: direction.x * sin + direction.z * cos };
  let nearest: number | null = null;
  for (const [half, low, high, back, front] of bodyParts[player.state.crouched ? 'crouched' : 'standing']) {
    const hit = rayBox(from, to, { id: player.id, min: { x: -half, y: low, z: back }, max: { x: half, y: high, z: front } }, nearest ?? range);
    if (hit !== null) nearest = hit;
  }
  return nearest;
}

/** Caja que envuelve a la persona: golpes, explosiones y tazas. Las balas usan `rayPlayer`. */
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
