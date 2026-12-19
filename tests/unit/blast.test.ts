import { describe, expect, it } from 'vitest';
import { ArenaSimulation, stumbleInput, isStunned } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import type { PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { blastConfig, payrollConfig } from '@office/game-config/payroll';
import { nominaData } from '@office/game-config/nomina-data';

const hz = networkConfig.simulationHz;
function room() {
  const sim = new ArenaSimulation('nomina', 11, true);
  sim.addPlayer('p0', 'P0'); sim.addPlayer('p1', 'P1'); sim.setMode('p0', 'payroll'); sim.setReady('p1', true);
  expect(sim.start('p0')).toBe(true);
  sim.lobby!.ffa!.loaded = ['p0', 'p1'];
  while (sim.lobby!.phase !== 'playing') sim.step(new Map());
  return sim;
}
const armed = (sim: ArenaSimulation) => [...((sim.payroll as unknown as { armed: Set<number> }).armed)];
const place = (sim: ArenaSimulation, id: string, x: number, z: number) => { const p = sim.players.get(id)!; p.state = { ...p.state, position: { x, y: 0, z }, velocity: { x: 0, y: 0, z: 0 } }; };
const quiet = (sim: ArenaSimulation, extra: Record<string, Partial<PlayerInput>> = {}) =>
  new Map([...sim.players.keys()].map(id => [id, { ...neutralInput(sim.tick + 1), ...extra[id] }] as const));
/** Un objeto armado que no esté pegado a otro armado, para que no explote otro al lado. */
const lonely = (sim: ArenaSimulation) => armed(sim).map(i => ({ i, ...nominaData.obstaculos[i]! })).find(a => a.z > nominaData.salidaZ + 4 &&
  armed(sim).every(j => j === a.i || Math.hypot(nominaData.obstaculos[j]!.x - a.x, nominaData.obstaculos[j]!.z - a.z) > 4))!;

describe('Objetos que explotan en «Corre por tu nómina»', () => {
  it('cada ronda se arman muchos objetos, ninguno de los excluidos', () => {
    const sim = room(), list = armed(sim);
    expect(list).toHaveLength(blastConfig.count);
    for (const i of list) expect(blastConfig.excluded as readonly string[]).not.toContain(nominaData.obstaculos[i]!.id);
    expect(sim.payroll!.state.blasts).toEqual([]);
  });
  it('el sorteo es el mismo con la misma semilla y cambia con otra', () => {
    expect(armed(room())).toEqual(armed(room()));
    const other = new ArenaSimulation('nomina', 99, true);
    other.addPlayer('p0', 'P0'); other.addPlayer('p1', 'P1'); other.setMode('p0', 'payroll'); other.setReady('p1', true); other.start('p0');
    expect(armed(other)).not.toEqual(armed(room()));
  });
  it('pasar cerca de uno armado lo hace explotar y aturde a quien pasó', () => {
    const sim = room(), prop = lonely(sim);
    place(sim, 'p0', prop.x + 0.5, prop.z);
    sim.step(quiet(sim));
    const p = sim.players.get('p0')!;
    expect(p.stun).toBeDefined();
    expect(p.stun!.to - p.stun!.from).toBe(Math.ceil(blastConfig.stunSeconds * hz));
    expect(sim.payroll!.state.blasts).toEqual([{ prop: prop.i, id: 'p0', tick: sim.tick }]);
    expect(armed(sim)).not.toContain(prop.i);
    expect(sim.players.get('p1')!.stun).toBeUndefined();
  });
  it('pasar lejos no hace nada', () => {
    const sim = room(), prop = lonely(sim);
    place(sim, 'p0', prop.x + blastConfig.radiusMeters + 1, prop.z);
    sim.step(quiet(sim));
    expect(sim.players.get('p0')!.stun).toBeUndefined();
  });
  it('aturdido, camina solo aunque se quede quieto o quiera correr recto', () => {
    const sim = room(), prop = lonely(sim);
    place(sim, 'p0', prop.x + 0.5, prop.z);
    sim.step(quiet(sim));
    const start = { ...sim.players.get('p0')!.state.position };
    for (let i = 0; i < hz; i++) sim.step(quiet(sim));
    const quietMoved = Math.hypot(sim.players.get('p0')!.state.position.x - start.x, sim.players.get('p0')!.state.position.z - start.z);
    expect(quietMoved).toBeGreaterThan(0.5);
    const sprint = quiet(sim, { p0: { moveZ: 1, sprint: true } }).get('p0')!;
    expect(isStunned(sim.players.get('p0')!.stun, sprint.sequence)).toBe(true);
    expect(stumbleInput(sprint, 5).sprint).toBe(false);
  });
  it('lo que hace aturdido solo depende de la semilla y la secuencia (servidor y cliente coinciden)', () => {
    const a = neutralInput(100), b = neutralInput(100);
    expect(stumbleInput(a, 7)).toEqual(stumbleInput(b, 7));
    const headings = new Set(Array.from({ length: 12 }, (_, k) => stumbleInput(neutralInput(k * blastConfig.turnEveryTicks), 7).moveX.toFixed(2)));
    expect(headings.size).toBeGreaterThan(3);
    expect(isStunned({ from: 10, to: 20, seed: 1 }, 10)).toBe(false);
    expect(isStunned({ from: 10, to: 20, seed: 1 }, 11)).toBe(true);
    expect(isStunned({ from: 10, to: 20, seed: 1 }, 21)).toBe(false);
  });
  it('tras aturdirse tiene unos segundos de respiro: otro objeto cercano no lo vuelve a aturdir', () => {
    const sim = room();
    const first = lonely(sim);
    place(sim, 'p0', first.x + 0.5, first.z); sim.step(quiet(sim));
    const stunned = { ...sim.players.get('p0')!.stun! };
    const second = lonely(sim);
    place(sim, 'p0', second.x + 0.5, second.z); sim.step(quiet(sim));
    expect(sim.players.get('p0')!.stun).toEqual(stunned);
    expect(armed(sim)).toContain(second.i);
  });
  it('si Omino-Pal vigila, el aturdido se mueve solo y cae', () => {
    const sim = room();
    for (let i = 0; i < 40 * hz && sim.payroll!.state.phase !== 'watching'; i++) sim.step(quiet(sim));
    for (let i = 0; i < Math.ceil((payrollConfig.graceSeconds + 0.1) * hz); i++) sim.step(quiet(sim));
    expect(sim.payroll!.state.phase).toBe('watching');
    const prop = lonely(sim);
    place(sim, 'p0', prop.x + 0.5, prop.z);
    for (let i = 0; i < 4 * hz; i++) sim.step(quiet(sim));
    expect(sim.players.get('p0')!.combat.alive).toBe(false);
    expect(sim.players.get('p1')!.combat.alive).toBe(true);
  });
  it('los bots también se aturden', () => {
    const sim = new ArenaSimulation('nomina', 11, true);
    sim.addPlayer('host', 'Host'); sim.setSolo(); sim.setMode('host', 'payroll'); sim.setFfaSettings('host', { bots: 3 });
    expect(sim.start('host')).toBe(true);
    sim.lobby!.ffa!.loaded = ['host'];
    while (sim.lobby!.phase !== 'playing') sim.step(new Map());
    const prop = lonely(sim), bot = [...sim.players.values()].find(p => p.bot)!;
    place(sim, bot.id, prop.x + 0.5, prop.z);
    sim.step(new Map());
    expect(sim.players.get(bot.id)!.stun).toBeDefined();
  });
});
