import type { Vec3 } from '@office/shared';
import { fpsConfig, movementConfig as config, waterConfig as wet } from '@office/game-config';
import type { WaterVolume } from '@office/game-config/maps';
import { staminaConfig } from '@office/game-config/payroll';
import { waterSurface } from './water';
import type { BoxCollider } from '@office/game-config';
import { canOccupy, sweepAxis } from './collision';
import type { Half } from './collision';
export interface MovementInput { readonly moveX: number; readonly moveZ: number; readonly yaw: number; readonly jump: boolean; readonly sprint: boolean; readonly crouch: boolean; readonly aim: boolean }
export interface MovementState {
  readonly position: Vec3; readonly velocity: Vec3; readonly grounded: boolean;
  readonly crouched: boolean; readonly jumpHeld: boolean;
  /** Solo «Corre por tu nómina»: 1 = llena. */
  readonly stamina?: number | undefined; readonly tired?: boolean | undefined;
}
export function createMovementState(position: Vec3): MovementState {
  return { position: { ...position }, velocity: { x: 0, y: 0, z: 0 }, grounded: false, crouched: false, jumpHeld: false };
}
/** Paso puro. El tiempo siempre lo determina el loop, nunca un mensaje de cliente. */
export interface MovementBody { readonly radius: Half; readonly height: number; readonly speed: number }
export function stepMovement(state: MovementState, input: MovementInput, solids: readonly BoxCollider[], stepHeight = 0, body?: MovementBody, water: readonly WaterVolume[] = [], tiring = false): MovementState {
  const dt = fpsConfig.stepSeconds;
  // Stamina (solo con `tiring`): agotado no se corre y se camina más lento hasta recuperar un poco.
  let stamina = state.stamina ?? 1, tired = state.tired ?? false;
  if (tiring && tired && stamina >= staminaConfig.recoverAt) tired = false;
  const exhausted = tiring && tired;
  // Un disfraz usa su propio tamaño y no se agacha ni corre.
  const surface = water.length ? waterSurface(state.position, water) : null;
  const depth = surface === null ? 0 : surface - state.position.y;
  // Un disfraz flota hundido solo una parte de su alto; una persona nada cuando ya no hace pie.
  const swimming = surface !== null && depth > (body ? body.height * 0.3 : wet.swimDepth);
  // Nadando, C no agacha: sirve para hundirse.
  const crouched = !body && ((input.crouch && !swimming) || !canOccupy(state.position, config.standingHeight, solids));
  const height = body ? body.height : crouched ? config.crouchingHeight : config.standingHeight;
  const radius = body?.radius;
  const length = Math.max(1, Math.hypot(input.moveX, input.moveZ));
  const x = input.moveX / length, z = input.moveZ / length;
  const wade = 1 - wet.wadeSlow * Math.min(1, depth / wet.wadeDepth);
  const speed = swimming ? (input.sprint ? wet.swimSprintSpeed : wet.swimSpeed)
    : wade * (body ? body.speed : (crouched ? config.crouchSpeed : input.sprint && !input.aim && !exhausted ? config.sprintSpeed : config.walkSpeed) * (input.aim ? fpsConfig.aimSpeedMultiplier : 1) * (exhausted ? staminaConfig.tiredSpeed : 1));
  const targetX = (x * Math.cos(input.yaw) + z * Math.sin(input.yaw)) * speed;
  const targetZ = (z * Math.cos(input.yaw) - x * Math.sin(input.yaw)) * speed;
  const dx = targetX - state.velocity.x, dz = targetZ - state.velocity.z;
  const difference = Math.hypot(dx, dz);
  const acceleration = (x || z ? config.acceleration : config.deceleration) * (state.grounded || swimming ? 1 : fpsConfig.airControl);
  const fraction = difference > 0 ? Math.min(1, acceleration * dt / difference) : 0;
  let vx = state.velocity.x + dx * fraction, vz = state.velocity.z + dz * fraction;
  let vy = state.velocity.y + config.gravity * dt;
  if (input.jump && !state.jumpHeld && state.grounded) vy = config.jumpSpeed;
  if (swimming) {
    // `float` es la altura de los pies al flotar. Sin tocar nada, el cuerpo vuelve ahí.
    const float = surface - (body ? body.height * 0.35 : wet.floatDepth), rise = Math.max(-0.8, Math.min(1.4, (float - state.position.y) * 3));
    const wanted = !body && input.crouch ? -wet.verticalSpeed : !body && input.jump && state.position.y < float - 0.1 ? wet.verticalSpeed : rise;
    vy = state.velocity.y + (wanted - state.velocity.y) * Math.min(1, dt * 8);
    // Salir por la orilla: arriba del agua, empujando contra el borde y con Espacio.
    if (!body && input.jump && state.position.y > float - 0.2 && (x || z)) {
      const length2 = Math.hypot(targetX, targetZ) || 1;
      const ahead = (axis: 'x' | 'z', delta: number) => Math.abs(delta) > 0.05 && sweepAxis(state.position, config.standingHeight, axis, delta, solids).hit;
      if (ahead('x', targetX / length2 * 0.3) || ahead('z', targetZ / length2 * 0.3)) vy = wet.leapSpeed;
    }
  }
  let position = state.position;
  const vertical = sweepAxis(position, height, 'y', vy * dt, solids, radius);
  position = vertical.position;
  const grounded = vertical.hit && vy < 0;
  if (vertical.hit) vy = 0;
  const horizontal = (point: Vec3, axis: 'x' | 'z', delta: number) => {
    const direct = sweepAxis(point, height, axis, delta, solids, radius);
    const climb = swimming ? wet.climbStep : stepHeight;
    if (!direct.hit || (!swimming && (!grounded || input.jump)) || climb <= 0) return direct;
    const up = sweepAxis(point, height, 'y', climb, solids, radius);
    if (up.hit || !canOccupy(up.position, height, solids, radius)) return direct;
    const across = sweepAxis(up.position, height, axis, delta, solids, radius);
    if (across.hit) return direct;
    const down = sweepAxis(across.position, height, 'y', -climb - 0.02, solids, radius);
    return down.hit && canOccupy(down.position, height, solids, radius) ? { position: down.position, hit: false } : direct;
  };
  const horizontalX = horizontal(position, 'x', vx * dt);
  position = horizontalX.position;
  if (horizontalX.hit) vx = 0;
  const horizontalZ = horizontal(position, 'z', vz * dt);
  position = horizontalZ.position;
  if (horizontalZ.hit) vz = 0;
  if (tiring) {
    const moving = !!(input.moveX || input.moveZ), spending = input.sprint && !input.aim && !exhausted && moving && !crouched && !swimming;
    stamina = spending ? Math.max(0, stamina - dt / staminaConfig.sprintSeconds) : Math.min(1, stamina + dt / (moving ? staminaConfig.walkRegenSeconds : staminaConfig.stillRegenSeconds));
    if (stamina <= 0) tired = true;
  }
  return { position, velocity: { x: vx, y: vy, z: vz }, grounded, crouched, jumpHeld: input.jump, ...(tiring ? { stamina, tired } : {}) };
}
