import { describe, expect, it, vi } from 'vitest';
import { ArenaSimulation, canOccupy, playerCollider } from '../../packages/simulation/src/index';
import { SpawnSelector } from '../../packages/simulation/src/spawn-selector';
import { movementConfig } from '@office/game-config';
import { maps } from '@office/game-config/maps';

function start(map: 'office-tower' | 'office-tower-props', seed: number, count = 8) {
  const sim = new ArenaSimulation(map, seed, true);
  for (let i = 0; i < count; i++) { sim.addPlayer(String(i), `Persona ${i}`); if (i) sim.setReady(String(i), true); }
  expect(sim.start('0')).toBe(true);
  if (sim.lobby!.ffa) {
    const f = sim.lobby!.ffa;
    for (const p of sim.players.values()) sim.loaded(p.id, 'office-tower', f.revision);
    for (let i = 0; i < 91; i++) sim.step(new Map());
  }
  return sim;
}
function check(sim: ArenaSimulation) {
  const all = [...sim.players.values()];
  for (const p of all) {
    expect(sim.map.spawns).toContainEqual(p.state.position);
    expect(canOccupy(p.state.position, movementConfig.standingHeight, [...sim.environment.solids(sim.tick), ...all.filter(o => o.id !== p.id && o.combat.alive).map(playerCollider)])).toBe(true);
  }
}
describe('Apariciones distribuidas del edificio', () => {
  it.each(['office-tower', 'office-tower-props'] as const)('reparte ocho personas por los seis pisos sin colisiones en %s', map => {
    for (let seed = 1; seed <= 30; seed++) {
      const sim = start(map, seed); check(sim);
      expect(new Set([...sim.players.values()].map(p => p.state.position.y)).size).toBe(6);
    }
  });
  it('la misma semilla reproduce posiciones; semillas diferentes cambian el reparto', () => {
    const positions = (seed: number) => [...start('office-tower', seed, 2).players.values()].map(p => p.state.position);
    expect(positions(9)).toEqual(positions(9));
    expect(new Set(Array.from({ length: 15 }, (_, i) => JSON.stringify(positions(i + 1)))).size).toBeGreaterThan(10);
  });
  it.each(['office-tower', 'office-tower-props'] as const)('varía pisos y puntos tras eliminaciones en %s', map => {
    const sim = start(map, 23, 2), p = sim.players.get('0')!, floors = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const before = { ...p.state.position }; p.combat.alive = false; p.combat.health = 0; p.combat.respawnTick = sim.tick + 1;
      sim.step(new Map());
      expect(p.combat.alive).toBe(true); expect(p.state.position).not.toEqual(before);
      floors.add(p.state.position.y); check(sim);
    }
    expect(floors.size).toBeGreaterThanOrEqual(5);
  });
  it('reparte otra vez al iniciar la siguiente ronda de Prop Hunt, con los objetos de esa ronda', () => {
    const sim = start('office-tower-props', 55), before = sim.snapshot().map(p => p.state.position);
    sim.hunt!.state.phase = 'ended'; sim.hunt!.state.endsTick = sim.tick;
    sim.step(new Map());
    expect(sim.lobby!.round).toBe(2); check(sim);
    expect(sim.snapshot().map(p => p.state.position)).not.toEqual(before);
    expect(new Set(sim.snapshot().map(p => p.state.position.y)).size).toBe(6);
  });
  it('quien entra durante Prop Hunt también recibe un punto libre en otro piso disponible', () => {
    const sim = start('office-tower-props', 63, 2), occupied = sim.snapshot().map(p => p.state.position.y);
    const p = sim.addPlayer('new', 'Nueva persona');
    expect(occupied).not.toContain(p.state.position.y); check(sim);
  });
  it('rechaza puntos bloqueados y prefiere distancia; si todos están cerca elige el libre más lejano', () => {
    const points = [{ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 12, y: 0, z: 0 }];
    const blocked = { id: 'bloqueado', min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 3, z: 1 } };
    expect(new SpawnSelector(1).pick(points, [blocked], [{ x: 3, y: 0, z: 0 }])).toEqual(points[2]);
    expect(new SpawnSelector(1).pick(points.slice(0, 2), [blocked], [{ x: 3, y: 0, z: 0 }])).toEqual(points[1]);
    expect(new SpawnSelector(1).pick(points.slice(0, 1), [blocked], [])).toBeUndefined();
  });
  it('no cambia la aparición inicial del recorrido local ni del piso de práctica', () => {
    for (const map of ['office-tower', 'corporate-floor-practice'] as const) {
      const sim = new ArenaSimulation(map, 99); expect(sim.addPlayer('a', 'Ana').state.position).toEqual(maps[map].spawn);
    }
  });
  it('si todos los puntos están bloqueados espera y vuelve a intentar, sin aparecer dentro de un obstáculo', () => {
    const sim = start('office-tower', 4, 2), p = sim.players.get('0')!;
    p.combat.alive = false; p.combat.health = 0; p.combat.respawnTick = sim.tick + 1;
    const before = { ...p.state.position };
    const blocked = vi.spyOn(sim.environment, 'solids').mockReturnValue([{ id: 'bloqueo', min: { x: -100, y: -1, z: -100 }, max: { x: 100, y: 100, z: 100 } }]);
    sim.step(new Map()); expect(p.combat.alive).toBe(false); expect(p.state.position).toEqual(before);
    blocked.mockRestore(); sim.step(new Map()); expect(p.combat.alive).toBe(true);
    expect(sim.map.spawns).toContainEqual(p.state.position);
    const others = [...sim.players.values()].filter(o => o.id !== p.id && o.combat.alive);
    expect(canOccupy(p.state.position, movementConfig.standingHeight, [...sim.environment.solids(sim.tick), ...others.map(playerCollider)])).toBe(true);
  });
});
