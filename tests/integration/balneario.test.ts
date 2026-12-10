import { describe, expect, it } from 'vitest';
import { maps } from '../../packages/game-config/src/maps';
import { movementConfig } from '../../packages/game-config/src';
import { ArenaSimulation, canOccupy, createMovementState, stepMovement, layoutProps } from '../../packages/simulation/src';

/** Camina en línea recta desde un punto (x, alto, z) y devuelve dónde termina. */
function walk(from: [number, number, number], moveX: number, moveZ: number, seconds = 3) {
  let state = createMovementState({ x: from[0], y: from[1], z: from[2] });
  for (let i = 0; i < seconds * 60; i++) state = stepMovement(state, { moveX, moveZ, yaw: 0, jump: false, sprint: false, crouch: false, aim: false }, maps.balneario.solids, maps.balneario.stepHeight);
  return state.position;
}

describe('balneario', () => {
  it('de todas las albercas se sale caminando', () => {
    expect(walk([-11, -1.2, -4.5], -1, 0).y).toBeCloseTo(0, 1);   // parte baja
    expect(walk([3, -3, -5], 1, 0).y).toBeCloseTo(0, 1);          // parte honda
    expect(walk([4, -3, 3], -1, 0, 2).y).toBeCloseTo(-1.2, 1);    // de lo hondo a lo bajo
    expect(walk([-4, -0.9, -9], -1, 0).y).toBeCloseTo(0, 1);      // río
    expect(walk([-8, -0.4, 13], 0, 1).y).toBeCloseTo(0, 1);       // chapoteadero
  });

  it('se sube a la torre y al escenario', () => {
    expect(walk([23, 0, 7.8], 0, 1, 4).y).toBeCloseTo(4.8, 1);
    expect(walk([3.5, 0, 10], 0, 1, 1).y).toBeCloseTo(0.8, 1);
  });

  it('las apariciones quedan libres y el Prop Hunt reparte objetos sin taparlas', () => {
    for (const id of ['balneario', 'balneario-props'] as const) for (const spawn of maps[id].spawns) expect(canOccupy(spawn, movementConfig.standingHeight, maps[id].solids)).toBe(true);
    const placed = layoutProps(1234, 'balneario-props');
    expect(placed.length).toBeGreaterThan(110);
    expect(placed.every(p => p.prop.startsWith('b_'))).toBe(true);
    const solids = [...maps['balneario-props'].solids, ...placed.map(p => p.box)];
    for (const spawn of maps['balneario-props'].spawns) expect(canOccupy(spawn, movementConfig.standingHeight, solids)).toBe(true);
    expect(layoutProps(1234, 'office-tower-props')[0]!.prop.startsWith('b_')).toBe(false);
  });

  it('en la sala de Prop Hunt solo quien la creó cambia de mapa', () => {
    const game = new ArenaSimulation('office-tower-props', 7, true);
    game.addPlayer('jefe', 'Jefe'); game.addPlayer('becario', 'Becario');
    game.setHuntMap('becario', 'balneario-props');
    expect(game.map.id).toBe('office-tower-props');
    game.setHuntMap('jefe', 'balneario-props');
    expect(game.map.id).toBe('balneario-props');
    game.setReady('becario', true);
    expect(game.start('jefe')).toBe(true);
    for (let i = 0; i < 120; i++) game.step(new Map());
    expect([...game.players.values()].every(p => p.state.position.y > -0.1)).toBe(true);
  });

  it('en la sala de grupo se cambia de modo conservando el lugar, y la partida arranca', () => {
    const game = new ArenaSimulation('office-tower', 7, true);
    game.addPlayer('jefe', 'Jefe'); game.addPlayer('becario', 'Becario');
    game.setFfaSettings('jefe', { mapId: 'balneario' });
    game.setMode('becario', 'prop-hunt');
    expect(game.hunt).toBeUndefined();
    game.setMode('jefe', 'prop-hunt');
    expect(game.map.id).toBe('balneario-props');
    expect(game.lobby?.ffa).toBeUndefined();
    game.setMode('jefe', 'ffa');
    expect(game.map.id).toBe('balneario');
    expect(game.lobby?.ffa?.settings.mapId).toBe('balneario');
    expect(game.hunt).toBeUndefined();
    game.setMode('jefe', 'prop-hunt');
    game.setReady('becario', true);
    expect(game.start('jefe')).toBe(true);
    for (let i = 0; i < 60; i++) game.step(new Map());
    expect([...game.players.values()].map(p => p.role).sort()).toEqual(['hidden', 'hunter']);
  });
});
