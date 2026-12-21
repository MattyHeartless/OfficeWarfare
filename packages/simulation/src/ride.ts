import { movementConfig } from '@office/game-config';
import { towerData } from '@office/game-config/maps';

type Interior = readonly [number, number, number, number];
const towerInterior = towerData.ascensor.interior as unknown as Interior;
import type { ArenaPlayer, HuntState } from '@office/protocol';
import type { BoxCollider } from '@office/game-config';
import { movePlayer } from './hunt-rules';
import { propHalf } from './prop-layout';
import type { MovementInput, MovementState } from './movement';

/**
 * Movimiento dentro de la cabina mientras sube o baja: se camina libremente, pero sin salir de ella ni saltar,
 * y la altura la manda la cabina. Lo comparten el servidor y la predicción del cliente.
 */
export function rideMove(player: Pick<ArenaPlayer, 'role' | 'disguise'>, phase: HuntState['phase'] | undefined, state: MovementState, input: MovementInput, liftY: number, interior: Interior = towerInterior): MovementState {
  const moved = movePlayer(player, phase, { ...state, position: { ...state.position, y: liftY }, grounded: true }, { ...input, jump: false }, [], 0);
  const [x0, z0, x1, z1] = interior, half = player.disguise ? propHalf(player.disguise.prop, player.disguise.yaw) : { x: movementConfig.radius, z: movementConfig.radius };
  const minX = x0 + half.x, maxX = x1 - half.x, minZ = -z1 + half.z, maxZ = -z0 - half.z;
  // Si el objeto es más ancho que la cabina, se queda en el centro.
  const fit = (v: number, lo: number, hi: number) => lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v));
  const x = fit(moved.position.x, minX, maxX), z = fit(moved.position.z, minZ, maxZ);
  return { ...moved, position: { x, y: liftY, z }, velocity: { x: x === moved.position.x ? moved.velocity.x : 0, y: 0, z: z === moved.position.z ? moved.velocity.z : 0 }, grounded: true, jumpHeld: input.jump };
}

/** Paredes y techo de la cabina a una altura: sirven para que la cámara en tercera persona (disfrazado) no salga de ella. */
export function cabinShell(liftY: number, interior: Interior = towerInterior): BoxCollider[] {
  const [x0, z0, x1, z1] = interior, t = 0.1, top = liftY + 2.4;
  const minZ = -z1, maxZ = -z0;
  return [
    { id: 'cabin-wall-w', min: { x: x0 - t, y: liftY, z: minZ - t }, max: { x: x0, y: top, z: maxZ + t } },
    { id: 'cabin-wall-e', min: { x: x1, y: liftY, z: minZ - t }, max: { x: x1 + t, y: top, z: maxZ + t } },
    { id: 'cabin-wall-s', min: { x: x0, y: liftY, z: minZ - t }, max: { x: x1, y: top, z: minZ } },
    { id: 'cabin-wall-n', min: { x: x0, y: liftY, z: maxZ }, max: { x: x1, y: top, z: maxZ + t } },
    { id: 'cabin-roof', min: { x: x0, y: top, z: minZ }, max: { x: x1, y: top + t, z: maxZ } }
  ];
}
