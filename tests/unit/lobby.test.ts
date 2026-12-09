import { describe, expect, it } from 'vitest';
import { huntConfig } from '@office/game-config/prop-hunt';
import { networkConfig } from '@office/game-config';
import { neutralInput } from '@office/protocol';
import { ArenaSimulation } from '../../packages/simulation/src/index';

const run = (sim: ArenaSimulation, seconds: number) => { for (let i = 0; i < Math.ceil(seconds * networkConfig.simulationHz); i++) sim.step(new Map()); };
function room(mapId: 'office-tower' | 'office-tower-props' = 'office-tower-props', seed = 9) {
  const sim = new ArenaSimulation(mapId, seed, true);
  sim.addPlayer('a', 'Ana'); sim.addPlayer('b', 'Bruno'); sim.addPlayer('c', 'Caro');
  return sim;
}

describe('Sala de espera', () => {
  it('nadie se mueve ni arranca sola', () => {
    const sim = room(), before = { ...sim.players.get('a')!.state.position };
    for (let i = 0; i < 30; i++) sim.step(new Map([['a', { ...neutralInput(i), moveZ: 1 }]]));
    run(sim, 60);
    expect(sim.players.get('a')!.state.position).toEqual(before);
    expect(sim.lobby!.phase).toBe('lobby');
    expect(sim.hunt!.state.phase).toBe('waiting');
  });
  it('solo el anfitrión inicia, y cuando todos están listos', () => {
    const sim = room();
    expect(sim.lobby!.host).toBe('a');
    expect(sim.start('a')).toBe(false);
    sim.setReady('b', true);
    expect(sim.start('a')).toBe(false);
    sim.setReady('c', true);
    expect(sim.start('b')).toBe(false);
    expect(sim.start('a')).toBe(true);
    expect(sim.lobby!.phase).toBe('playing');
    expect(sim.hunt!.state.phase).toBe('hiding');
    expect([...sim.players.values()].filter(p => p.role === 'hunter')).toHaveLength(1);
  });
  it('el cazador cambia según el azar de la sala', () => {
    const hunters = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const sim = room('office-tower-props', seed);
      sim.setReady('b', true); sim.setReady('c', true); sim.start('a');
      hunters.add([...sim.players.values()].find(p => p.role === 'hunter')!.id);
    }
    expect(hunters.size).toBe(3);
  });
  it('pasa el mando si se va el anfitrión y Prop Hunt pide dos personas', () => {
    const sim = room();
    sim.removePlayer('a');
    expect(sim.lobby!.host).toBe('b');
    sim.removePlayer('c');
    expect(sim.start('b')).toBe(false);
    const shooter = new ArenaSimulation('office-tower', 1, true);
    shooter.addPlayer('a', 'Ana');
    expect(shooter.start('a')).toBe(false);
  });
  it('solo el anfitrión cambia tiempos y rondas', () => {
    const sim = room(), settings = { huntSeconds: 60, hideSeconds: 10, rounds: 2 };
    sim.setSettings('b', settings);
    expect(sim.lobby!.settings.rounds).toBe(3);
    sim.setSettings('a', settings);
    expect(sim.lobby!.settings).toEqual(settings);
  });
  it('juega las rondas pedidas con cazador distinto, reparte puntos y termina en el podio', () => {
    const sim = room();
    sim.setSettings('a', { huntSeconds: 60, hideSeconds: 10, rounds: 2 });
    sim.setReady('b', true); sim.setReady('c', true); sim.start('a');
    const hunter = () => [...sim.players.values()].find(p => p.role === 'hunter')!.id;
    const first = hunter();
    run(sim, 10.1);
    expect(sim.hunt!.state.phase).toBe('hunting');
    run(sim, 30);
    const half = [...sim.players.values()].filter(p => p.role === 'hidden').map(p => p.points!);
    for (const points of half) { expect(points).toBeGreaterThanOrEqual(48); expect(points).toBeLessThanOrEqual(52); }
    run(sim, 30.1);
    expect(sim.hunt!.state.winner).toBe('hidden');
    expect(sim.players.get(first)!.points).toBe(0);
    for (const p of sim.players.values()) if (p.id !== first) expect(p.points).toBe(huntConfig.survivalPoints + huntConfig.survivorBonus);
    run(sim, huntConfig.endSeconds + 0.1);
    expect(sim.lobby).toMatchObject({ phase: 'playing', round: 2 });
    expect(hunter()).not.toBe(first);
    run(sim, 10 + 60 + huntConfig.endSeconds + 0.5);
    expect(sim.lobby!.phase).toBe('results');
    expect([...sim.players.values()].reduce((sum, p) => sum + p.points!, 0)).toBe(4 * 150);
    sim.again('b'); expect(sim.lobby!.phase).toBe('results');
    sim.again('a'); expect(sim.lobby!.phase).toBe('lobby');
  }, 30000);
});
