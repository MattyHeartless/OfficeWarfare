import { describe, expect, it } from 'vitest';
import { createMovementState, stepMovement, canOccupy, sweepAxis } from '../../packages/simulation/src/index';
import type { MovementInput, MovementState } from '../../packages/simulation/src/index';
import { fpsConfig, movementConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { practiceMap } from '@office/game-config/practice-map';
const floor: BoxCollider = { id: 'floor', min: { x: -100, y: -1, z: -100 }, max: { x: 100, y: 0, z: 100 } };
const idle: MovementInput = { moveX: 0, moveZ: 0, yaw: 0, jump: false, sprint: false, crouch: false, aim: false };
function run(input: Partial<MovementInput>, ticks = 90, solids: readonly BoxCollider[] = [floor], state = createMovementState({ x: 0, y: 0, z: 0 })) {
  for (let i = 0; i < ticks; i++) state = stepMovement(state, { ...idle, ...input }, solids);
  return state;
}
describe('Movimiento puro de FPS', () => {
  it('permanece sobre el suelo sin hundirse o ganar velocidad', () => {
    const state = run({}, 600); expect(state.position.y).toBe(0); expect(state.velocity.y).toBe(0); expect(state.grounded).toBe(true);
  });
  it('la diagonal recorre la misma distancia que avanzar', () => {
    const straight = run({ moveZ: 1 }), diagonal = run({ moveZ: 1, moveX: 1 });
    expect(Math.hypot(diagonal.position.x, diagonal.position.z)).toBeCloseTo(straight.position.z, 8);
  });
  it('orienta el avance según la cámara sin invertir el lateral', () => {
    const state = run({ moveZ: 1, yaw: Math.PI / 2 }); expect(state.position.x).toBeGreaterThan(10); expect(state.position.z).toBeCloseTo(0);
    expect(run({ moveX: -1 }).position.x).toBeLessThan(-10); expect(run({ moveZ: -1 }).position.z).toBeLessThan(-10);
  });
  it('correr acelera, agacharse y apuntar reducen la velocidad', () => {
    expect(run({ moveZ: 1, sprint: true }).velocity.z).toBe(movementConfig.sprintSpeed);
    expect(run({ moveZ: 1, crouch: true, sprint: true }).velocity.z).toBe(movementConfig.crouchSpeed);
    expect(run({ moveZ: 1, aim: true, sprint: true }).velocity.z).toBeCloseTo(movementConfig.walkSpeed * fpsConfig.aimSpeedMultiplier);
  });
  it('frena después de soltar las teclas', () => {
    const moving = run({ moveZ: 1 }); const stopped = run({}, 20, [floor], moving);
    expect(stopped.velocity.z).toBe(0); expect(stopped.position.z - moving.position.z).toBeLessThan(0.5);
  });
  it('salta, cae y no vuelve a saltar por mantener la tecla', () => {
    let state = run({}, 1), apex = 0, landings = 0;
    for (let i = 0; i < 90; i++) {
      const next = stepMovement(state, { ...idle, jump: true }, [floor]);
      if (!state.grounded && next.grounded) landings++; apex = Math.max(apex, next.position.y); state = next;
    }
    expect(apex).toBeGreaterThan(1); expect(apex).toBeLessThan(1.6); expect(landings).toBe(1); expect(state.grounded).toBe(true);
    state = run({ jump: false }, 1, [floor], state);
    expect(run({ jump: true }, 1, [floor], state).velocity.y).toBeGreaterThan(0);
  });
  it('no salta de nuevo en el aire', () => {
    let state = run({ jump: true }, 1, [floor], run({}, 1));
    state = run({ jump: false }, 2, [floor], state);
    const next = run({ jump: true }, 1, [floor], state); expect(next.velocity.y).toBeLessThan(state.velocity.y);
  });
  it('detiene la cabeza bajo un techo', () => {
    const ceiling: BoxCollider = { id: 'ceiling', min: { x: -2, y: 2.3, z: -2 }, max: { x: 2, y: 3, z: 2 } };
    let state = run({}, 1); let apex = 0;
    for (let i = 0; i < 50; i++) { state = run({ jump: true }, 1, [floor, ceiling], state); apex = Math.max(apex, state.position.y); }
    expect(apex).toBeCloseTo(0.5); expect(state.grounded).toBe(true);
  });
  it('solo cruza el paso bajo al agacharse y no se levanta dentro', () => {
    const ceiling: BoxCollider = { id: 'low', min: { x: -2, y: 1.3, z: 2 }, max: { x: 2, y: 2, z: 5 } };
    const solids = [floor, ceiling]; const blocked = run({ moveZ: 1 }, 40, solids);
    expect(blocked.position.z).toBeCloseTo(2 - movementConfig.radius);
    const under = run({ moveZ: 1, crouch: true }, 20, solids, blocked);
    expect(under.position.z).toBeGreaterThan(2); expect(under.position.z).toBeLessThan(5);
    const forced = run({}, 1, solids, under); expect(forced.crouched).toBe(true);
    const outside = run({ moveZ: 1 }, 80, solids, forced); expect(outside.crouched).toBe(false);
  });
  it('barre una pared delgada sin atravesarla y permite deslizarse', () => {
    const wall: BoxCollider = { id: 'wall', min: { x: 1, y: 0, z: -20 }, max: { x: 1.01, y: 4, z: 20 } };
    expect(sweepAxis({ x: 0, y: 0, z: 0 }, 1.8, 'x', 50, [wall]).position.x).toBeCloseTo(0.65);
    const state = run({ moveX: 1, moveZ: 1 }, 60, [floor, wall]);
    expect(state.position.x).toBeCloseTo(0.65); expect(state.position.z).toBeGreaterThan(5);
  });
  it('aterriza sobre una plataforma y bloquea su lateral', () => {
    const platform: BoxCollider = { id: 'platform', min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 0.8, z: 1 } };
    const state = run({}, 60, [floor, platform], createMovementState({ x: 0, y: 4, z: 0 }));
    expect(state.position.y).toBeCloseTo(0.8); expect(state.grounded).toBe(true);
    expect(run({ moveZ: 1 }, 40, [floor, platform], createMovementState({ x: 0, y: 0, z: -4 })).position.z).toBeCloseTo(-1.35);
  });
  it('el spawn y sus límites son utilizables', () => {
    expect(canOccupy(practiceMap.spawn, movementConfig.standingHeight, practiceMap.solids)).toBe(true);
    const state = run({ moveZ: -1, sprint: true }, 300, practiceMap.solids, createMovementState(practiceMap.spawn));
    expect(state.position.z).toBeCloseTo(-15.45); expect(canOccupy(state.position, 1.8, practiceMap.solids)).toBe(true);
  });
  it('produce el mismo resultado sin modificar el estado recibido', () => {
    const original: MovementState = createMovementState({ x: 0, y: 0, z: 0 });
    expect(run({ moveX: 1 }, 90, [floor], original)).toEqual(run({ moveX: 1 }, 90, [floor], original));
    expect(original.position.x).toBe(0);
  });
});
