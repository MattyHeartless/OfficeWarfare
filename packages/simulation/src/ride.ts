import { movementConfig } from '@office/game-config';
import { towerData } from '@office/game-config/maps';
import type { ArenaPlayer, HuntState } from '@office/protocol';
import type { BoxCollider } from '@office/game-config';
import { movePlayer } from './hunt-rules';
import { propBody } from './prop-layout';
import type { MovementInput, MovementState } from './movement';

/**
 * Movimiento dentro de la cabina mientras sube o baja: se camina libremente, pero sin salir de ella ni saltar,
 * y la altura la manda la cabina. Lo comparten el servidor y la predicción del cliente.
 */
export function rideMove(player: Pick<ArenaPlayer, 'role' | 'disguise'>, phase: HuntState['phase'] | undefined, state: MovementState, input: MovementInput, liftY: number): MovementState {
  const moved = movePlayer(player, phase, { ...state, position: { ...state.position, y: liftY }, grounded: true }, { ...input, jump: false }, [], 0);
  const [x0, z0, x1, z1] = towerData.ascensor.interior as [number, number, number, number], r = player.disguise ? propBody(player.disguise.prop).radius : movementConfig.radius;
  const minX = x0 + r, maxX = x1 - r, minZ = -z1 + r, maxZ = -z0 - r;
  const x = Math.min(maxX, Math.max(minX, moved.position.x)), z = Math.min(maxZ, Math.max(minZ, moved.position.z));
  return { ...moved, position: { x, y: liftY, z }, velocity: { x: x === moved.position.x ? moved.velocity.x : 0, y: 0, z: z === moved.position.z ? moved.velocity.z : 0 }, grounded: true, jumpHeld: input.jump };
}

/** Paredes y techo de la cabina a una altura: sirven para que la cámara en tercera persona (disfrazado) no salga de ella. */
export function cabinShell(liftY: number): BoxCollider[] {
  const [x0, z0, x1, z1] = towerData.ascensor.interior as [number, number, number, number], t = 0.1, top = liftY + 2.4;
  const minZ = -z1, maxZ = -z0;
  return [
    { id: 'cabin-wall-w', min: { x: x0 - t, y: liftY, z: minZ - t }, max: { x: x0, y: top, z: maxZ + t } },
    { id: 'cabin-wall-e', min: { x: x1, y: liftY, z: minZ - t }, max: { x: x1 + t, y: top, z: maxZ + t } },
    { id: 'cabin-wall-s', min: { x: x0, y: liftY, z: minZ - t }, max: { x: x1, y: top, z: minZ } },
    { id: 'cabin-wall-n', min: { x: x0, y: liftY, z: maxZ }, max: { x: x1, y: top, z: maxZ + t } },
    { id: 'cabin-roof', min: { x: x0, y: top, z: minZ }, max: { x: x1, y: top + t, z: maxZ } }
  ];
}
