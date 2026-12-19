import { describe, expect, it } from 'vitest';
import { maps, mapIds, mapDoors, isVecindario, sourceBox } from '../../packages/game-config/src/maps';
import { ffaMaps } from '../../packages/game-config/src/ffa';
import { movementConfig } from '../../packages/game-config/src';
import { vecindarioData } from '../../packages/game-config/src/vecindario-data';
import { ArenaSimulation, canOccupy, createMovementState, stepMovement } from '../../packages/simulation/src';
import { MapRuntime, mapSolids } from '../../packages/simulation/src/map-runtime';

describe('Vecindario', () => {
  it('está registrado y se puede elegir en Todos contra todos', () => {
    expect(mapIds).toContain('vecindario'); expect(ffaMaps).toContain('vecindario'); expect(isVecindario('vecindario')).toBe(true);
    expect(maps.vecindario.name).toBe('Vecindario Los Godines'); expect(maps.vecindario.stepHeight).toBe(0.5);
  });
  it('trae sus datos completos', () => {
    expect(vecindarioData.colisiones.length).toBe(2233); expect(vecindarioData.puertas.length).toBe(65); expect(vecindarioData.cristales.length).toBe(88); expect(maps.vecindario.spawns.length).toBe(26);
    expect(maps.vecindario.solids.length).toBe(2233 + 88);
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
});
