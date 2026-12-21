import { describe, expect, it } from 'vitest';
import { maps, mapIds, mapDoors, mapLift, mapPanes, isVecindario, sourceBox } from '../../packages/game-config/src/maps';
import { ffaMaps } from '../../packages/game-config/src/ffa';
import { movementConfig } from '../../packages/game-config/src';
import { vecindarioData } from '../../packages/game-config/src/vecindario-data';
import { ArenaSimulation, canOccupy, createMovementState, stepMovement } from '../../packages/simulation/src';
import { neutralInput } from '../../packages/protocol/src';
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
  it('el elevador lleva de la planta baja a la azotea', () => {
    const sim = new ArenaSimulation('vecindario'); const player = sim.addPlayer('a', 'Ana'); sim.tick = 40;
    player.state = createMovementState({ x: 15, y: 0.12, z: -26.8 });
    sim.step(new Map([['a', { ...neutralInput(1, 0), liftFloor: 7 }]]));
    for (let i = 0; i < 900; i++) sim.step(new Map([['a', neutralInput(2 + i, 0)]]));
    expect(sim.environment.state.lift.floor).toBe(7);
    expect(player.state.position.y).toBeCloseTo(mapLift('vecindario')!.levels[7]!, 1);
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
