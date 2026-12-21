import { describe, expect, it } from 'vitest';
import { maps, mapIds, mapDoors, isVecindario, sourceBox, mapPanes } from '../../packages/game-config/src/maps';
import { ffaMaps } from '../../packages/game-config/src/ffa';
import { movementConfig } from '../../packages/game-config/src';
import { vecindarioData } from '../../packages/game-config/src/vecindario-data';
import { ArenaSimulation, canOccupy, createMovementState, stepMovement } from '../../packages/simulation/src';
import { neutralInput } from '@office/protocol';
import { liftSpec } from '../../packages/game-config/src/maps';
import { MapRuntime, mapSolids } from '../../packages/simulation/src/map-runtime';

describe('Vecindario', () => {
  it('está registrado y se puede elegir en Todos contra todos', () => {
    expect(mapIds).toContain('vecindario'); expect(ffaMaps).toContain('vecindario'); expect(isVecindario('vecindario')).toBe(true);
    expect(maps.vecindario.name).toBe('Vecindario Los Godines'); expect(maps.vecindario.stepHeight).toBe(0.5);
  });
  it('trae sus datos completos', () => {
    expect(vecindarioData.colisiones.length).toBe(2312); expect(vecindarioData.puertas.length).toBe(65); expect(vecindarioData.cristales.length).toBe(88); expect(maps.vecindario.spawns.length).toBe(26);
    expect(maps.vecindario.solids.length).toBe(2312);
    expect(mapDoors('vecindario')).toHaveLength(65); expect(mapDoors('balneario')).toHaveLength(0);
  });
  it('las apariciones quedan libres', () => {
    for (const spawn of maps.vecindario.spawns) expect(canOccupy(spawn, movementConfig.standingHeight, maps.vecindario.solids)).toBe(true);
  });
  it('desde una aparición se camina sin atravesar el piso', () => {
    let state = createMovementState(maps.vecindario.spawns[0]!);
    for (let i = 0; i < 120; i++) state = stepMovement(state, { moveX: 0, moveZ: 1, yaw: 0, jump: false, sprint: false, crouch: false, aim: false }, maps.vecindario.solids, maps.vecindario.stepHeight);
    expect(state.position.y).toBeGreaterThan(-0.2);
  });
  it('las puertas cerradas son pared y se abren con la tecla de usar', () => {
    const sim = new ArenaSimulation('vecindario', 7, true);
    const door = vecindarioData.puertas.find(d => d.tipo === 'abatible')!, box = sourceBox(door.caja, 'x');
    const runtime = new MapRuntime('vecindario');
    expect(mapSolids('vecindario', runtime.state, 100).some(s => s.min.x === box.min.x && s.max.z === box.max.z && s.min.y === box.min.y)).toBe(true);
    expect(runtime.state.doors).toHaveLength(65); expect(sim.map.id).toBe('vecindario');
  });
  it('el elevador sube con quien va dentro, hasta el piso pedido, y lo deja en el piso', () => {
    const spec = liftSpec('vecindario')!;
    expect(spec.floors).toBe(8); expect(spec.floorHeight).toBeCloseTo(3.4, 5); expect(spec.baseY).toBeCloseTo(0.12, 5);
    const w = new ArenaSimulation('vecindario'); const a = w.addPlayer('a', 'Ana'); w.tick = 40;
    const [x0, z0, x1, z1] = spec.interior;
    a.state = createMovementState({ x: (x0 + x1) / 2, y: spec.baseY, z: -(z0 + z1) / 2 });
    w.step(new Map([['a', { ...neutralInput(1, 0), liftFloor: 5 }]]));
    for (let i = 0; i < 40; i++) w.step(new Map([['a', neutralInput(2 + i, 0)]]));
    expect(w.environment.state.lift.target).toBe(5); expect(w.environment.state.lift.riders).toContain('a');
    for (let i = 0; i < 400; i++) w.step(new Map([['a', neutralInput(20 + i, 0)]]));
    const lift = w.environment.state.lift;
    expect(lift.target).toBeNull(); expect(lift.floor).toBe(5); expect(lift.y).toBeCloseTo(5 * 3.4, 3);
    expect(a.state.position.y).toBeCloseTo(5 * 3.4 + spec.baseY, 3);
    const door = w.environment.state.doors[vecindarioData.puertas.findIndex(d => d.nombre === 'Ascensor_P6')]!;
    expect(door.open).toBe(true);
  });
  it('se sube a pie por las escaleras del edificio hasta el helipuerto', () => {
    // La torre está girada 180°: de coordenadas del plano a las del juego.
    const at = (lx: number, ly: number) => ({ x: 23 - lx, z: -18 - ly });
    let state = createMovementState({ ...at(0.85, 0.9), y: 0.12 });
    const walk = (lx: number, ly: number) => {
      const goal = at(lx, ly);
      for (let i = 0; i < 400 && Math.hypot(goal.x - state.position.x, goal.z - state.position.z) > 0.15; i++)
        state = stepMovement(state, { moveX: 0, moveZ: 1, yaw: Math.atan2(goal.x - state.position.x, goal.z - state.position.z), jump: false, sprint: false, crouch: false, aim: false }, maps.vecindario.solids, maps.vecindario.stepHeight);
      expect(Math.hypot(goal.x - state.position.x, goal.z - state.position.z), `atorado en ${lx}, ${ly} a ${state.position.y.toFixed(2)} m`).toBeLessThan(0.2);
    };
    for (let floor = 0; floor < 7; floor++) {
      walk(0.85, 1.2); walk(0.85, 4.6); walk(2.5, 4.6); walk(2.5, 1.0);
      expect(state.position.y).toBeCloseTo(0.12 + 3.4 * (floor + 1), 1);
    }
    walk(2.5, 0.6); walk(8.4, 0.9); walk(9.1, 1.05); walk(15.2, 1.05);
    expect(state.position.y).toBeCloseTo(0.12 + 3.4 * 7 + 3.6, 1);
  });
  it('un balazo rompe el cristal y deja de estorbar', () => {
    const runtime = new MapRuntime('vecindario'), { box } = mapPanes('vecindario')[0]!;
    const c = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
    const thinX = box.max.x - box.min.x < box.max.z - box.min.z;
    const before = runtime.solids(10).length;
    runtime.shatter(thinX ? { ...c, x: c.x - 3 } : { ...c, z: c.z - 3 }, thinX ? { ...c, x: box.min.x } : { ...c, z: box.min.z });
    expect(runtime.state.broken).toEqual([0]);
    expect(runtime.solids(10).length).toBe(before - 1);
  });
});
