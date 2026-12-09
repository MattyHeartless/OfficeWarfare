import type { Vec3 } from '@office/shared';
import { fpsConfig, movementConfig as config } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { canOccupy, sweepAxis } from './collision';
import type { Half } from './collision';
export interface MovementInput { readonly moveX: number; readonly moveZ: number; readonly yaw: number; readonly jump: boolean; readonly sprint: boolean; readonly crouch: boolean; readonly aim: boolean }
export interface MovementState {
  readonly position: Vec3; readonly velocity: Vec3; readonly grounded: boolean;
  readonly crouched: boolean; readonly jumpHeld: boolean;
}
export function createMovementState(position: Vec3): MovementState {
  return { position: { ...position }, velocity: { x: 0, y: 0, z: 0 }, grounded: false, crouched: false, jumpHeld: false };
}
/** Paso puro. El tiempo siempre lo determina el loop, nunca un mensaje de cliente. */
export interface MovementBody { readonly radius: Half; readonly height: number; readonly speed: number }
export function stepMovement(state: MovementState, input: MovementInput, solids: readonly BoxCollider[], stepHeight = 0, body?: MovementBody): MovementState {
  const dt = fpsConfig.stepSeconds;
  // Un disfraz usa su propio tamaño y no se agacha ni corre.
  const crouched = !body && (input.crouch || !canOccupy(state.position, config.standingHeight, solids));
  const height = body ? body.height : crouched ? config.crouchingHeight : config.standingHeight;
  const radius = body?.radius;
  const length = Math.max(1, Math.hypot(input.moveX, input.moveZ));
  const x = input.moveX / length, z = input.moveZ / length;
  const speed = body ? body.speed : (crouched ? config.crouchSpeed : input.sprint && !input.aim ? config.sprintSpeed : config.walkSpeed) * (input.aim ? fpsConfig.aimSpeedMultiplier : 1);
  const targetX = (x * Math.cos(input.yaw) + z * Math.sin(input.yaw)) * speed;
  const targetZ = (z * Math.cos(input.yaw) - x * Math.sin(input.yaw)) * speed;
  const dx = targetX - state.velocity.x, dz = targetZ - state.velocity.z;
  const difference = Math.hypot(dx, dz);
  const acceleration = (x || z ? config.acceleration : config.deceleration) * (state.grounded ? 1 : fpsConfig.airControl);
  const fraction = difference > 0 ? Math.min(1, acceleration * dt / difference) : 0;
  let vx = state.velocity.x + dx * fraction, vz = state.velocity.z + dz * fraction;
  let vy = state.velocity.y + config.gravity * dt;
  if (input.jump && !state.jumpHeld && state.grounded) vy = config.jumpSpeed;
  let position = state.position;
  const vertical = sweepAxis(position, height, 'y', vy * dt, solids, radius);
  position = vertical.position;
  const grounded = vertical.hit && vy < 0;
  if (vertical.hit) vy = 0;
  const horizontal = (point: Vec3, axis: 'x' | 'z', delta: number) => {
    const direct = sweepAxis(point, height, axis, delta, solids, radius);
    if (!direct.hit || !grounded || input.jump || stepHeight <= 0) return direct;
    const up = sweepAxis(point, height, 'y', stepHeight, solids, radius);
    if (up.hit || !canOccupy(up.position, height, solids, radius)) return direct;
    const across = sweepAxis(up.position, height, axis, delta, solids, radius);
    if (across.hit) return direct;
    const down = sweepAxis(across.position, height, 'y', -stepHeight - 0.02, solids, radius);
    return down.hit && canOccupy(down.position, height, solids, radius) ? { position: down.position, hit: false } : direct;
  };
  const horizontalX = horizontal(position, 'x', vx * dt);
  position = horizontalX.position;
  if (horizontalX.hit) vx = 0;
  const horizontalZ = horizontal(position, 'z', vz * dt);
  position = horizontalZ.position;
  if (horizontalZ.hit) vz = 0;
  return { position, velocity: { x: vx, y: vy, z: vz }, grounded, crouched, jumpHeld: input.jump };
}
