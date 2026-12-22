import { describe, expect, it } from 'vitest';
import { heliConfig, networkConfig } from '../../packages/game-config/src';
import { neutralInput } from '@office/protocol';
import { ArenaSimulation, createMovementState } from '../../packages/simulation/src';

function setup(seed = 7) {
  const sim = new ArenaSimulation('vecindario', seed);
  const a = sim.addPlayer('a', 'Ana'), b = sim.addPlayer('b', 'Beto');
  const key = () => sim.environment.state.key!, heli = () => sim.environment.state.heli!;
  const step = (interact = false) => sim.step(new Map([['a', { ...neutralInput(sim.tick, a.yaw, 0), interact }]]));
  const toHeli = () => { a.state = createMovementState({ x: heli().x, y: heli().y, z: heli().z + 2.6 }); };
  const takeKey = () => { a.state = createMovementState({ x: key().x, y: key().y, z: key().z }); step(); };
  return { sim, a, b, key, heli, step, toHeli, takeKey };
}

describe('llave del helicóptero', () => {
  it('aparece tirada, lejos del aparato y en lugares distintos', () => {
    const spots = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const { key, heli } = setup(seed);
      expect(key().holder).toBeNull();
      expect(Math.hypot(key().x - heli().x, key().y - heli().y, key().z - heli().z)).toBeGreaterThanOrEqual(heliConfig.key.minDistance);
      spots.add(`${key().x},${key().z}`);
    }
    expect(spots.size).toBeGreaterThan(3);
  });
  it('sin llave no enciende; con llave sí', () => {
    const { key, heli, step, toHeli, takeKey } = setup();
    toHeli(); step(true); expect(heli().pilot).toBeNull();
    takeKey(); expect(key().holder).toBe('a');
    toHeli(); step(true); expect(heli().pilot).toBe('a');
  });
  it('si muere quien la trae, se cae ahí y otra persona la toma', () => {
    const { a, b, key, step, takeKey } = setup();
    takeKey();
    const at = { ...a.state.position };
    a.combat.alive = false; a.combat.respawnTick = 1_000_000; step();
    expect(key().holder).toBeNull();
    expect(Math.hypot(key().x - at.x, key().z - at.z)).toBeLessThan(0.1);
    b.state = createMovementState({ x: key().x, y: key().y, z: key().z }); step();
    expect(key().holder).toBe('b');
  });
  it('si muere pilotando, queda fuera del aparato; si sale de la sala, también se suelta', () => {
    const { sim, a, key, heli, step, toHeli, takeKey } = setup();
    takeKey(); toHeli(); step(true); expect(heli().pilot).toBe('a');
    a.combat.alive = false; a.combat.respawnTick = 1_000_000; step();
    expect(key().holder).toBeNull();
    expect(Math.abs(key().x - heli().x) + Math.abs(key().z - heli().z)).toBeGreaterThan(1.5);
    key().holder = 'b'; sim.removePlayer('b');
    expect(key().holder).toBeNull();
  });
  it('tirada mucho rato, cambia de lugar', () => {
    const { a, b, key, step } = setup();
    a.combat.alive = b.combat.alive = false; a.combat.respawnTick = b.combat.respawnTick = 1_000_000;
    const since = key().since;
    for (let i = 0; i < heliConfig.key.returnSeconds * networkConfig.simulationHz + 1; i++) step();
    expect(key().since).toBeGreaterThan(since);
  });
});
