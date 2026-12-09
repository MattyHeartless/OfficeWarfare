import { movementConfig } from '@office/game-config';
import { towerData } from '@office/game-config/maps';
import type { ArenaPlayer, HuntState } from '@office/protocol';
import { movePlayer } from './hunt-rules';
import type { MovementInput, MovementState } from './movement';

/**
 * Movimiento dentro de la cabina mientras sube o baja: se camina libremente, pero sin salir de ella ni saltar,
 * y la altura la manda la cabina. Lo comparten el servidor y la predicción del cliente.
 */
export function rideMove(player: Pick<ArenaPlayer, 'role' | 'disguise'>, phase: HuntState['phase'] | undefined, state: MovementState, input: MovementInput, liftY: number): MovementState {
  const moved = movePlayer(player, phase, { ...state, position: { ...state.position, y: liftY }, grounded: true }, { ...input, jump: false }, [], 0);
  const [x0, z0, x1, z1] = towerData.ascensor.interior as [number, number, number, number], r = movementConfig.radius;
  const minX = x0 + r, maxX = x1 - r, minZ = -z1 + r, maxZ = -z0 - r;
  const x = Math.min(maxX, Math.max(minX, moved.position.x)), z = Math.min(maxZ, Math.max(minZ, moved.position.z));
  return { ...moved, position: { x, y: liftY, z }, velocity: { x: x === moved.position.x ? moved.velocity.x : 0, y: 0, z: z === moved.position.z ? moved.velocity.z : 0 }, grounded: true, jumpHeld: input.jump };
}
