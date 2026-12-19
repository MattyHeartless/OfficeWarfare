import { describe, expect, it } from 'vitest';
import { ArenaSimulation, findPushTarget } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import type { PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { payrollConfig, pushConfig, staminaConfig } from '@office/game-config/payroll';
import { nominaData } from '@office/game-config/nomina-data';

const hz = networkConfig.simulationHz;
/** Partida de nómina con p0 y p1 ya jugando, los dos pasada la línea de salida y p1 a `gap` metros al frente de p0 (mirando hacia la meta). */
function duel(gap = 1.2) {
  const sim = new ArenaSimulation('nomina', 7, true);
  sim.addPlayer('p0', 'P0'); sim.addPlayer('p1', 'P1'); sim.setMode('p0', 'payroll'); sim.setReady('p1', true);
  expect(sim.start('p0')).toBe(true);
  const none = new Map<string, PlayerInput>([['p0', neutralInput(0)], ['p1', neutralInput(0)]]);
  sim.lobby!.ffa!.loaded = ['p0', 'p1'];
  while (sim.lobby!.phase !== 'playing') sim.step(none);
  place(sim, 'p0', 0, nominaData.salidaZ + 5); place(sim, 'p1', 0, nominaData.salidaZ + 5 + gap);
  return sim;
}
const place = (sim: ArenaSimulation, id: string, x: number, z: number) => { const p = sim.players.get(id)!; p.state = { ...p.state, position: { x, y: 0, z }, velocity: { x: 0, y: 0, z: 0 } }; };
const quiet = (sim: ArenaSimulation, extra: Record<string, Partial<PlayerInput>> = {}) =>
  new Map([...sim.players.keys()].map(id => [id, { ...neutralInput(sim.tick + 1), ...extra[id] }] as const));
const pushWith = (sim: ArenaSimulation, id = 'p0') => sim.step(quiet(sim, { [id]: { interact: true } }));

describe('Empujar en «Corre por tu nómina»', () => {
  it('alcanza a quien está al frente y cerca, y a nadie más', () => {
    const sim = duel();
    const a = sim.players.get('p0')!, others = [...sim.players.values()];
    expect(findPushTarget(a, others, [])?.id).toBe('p1');
    place(sim, 'p1', 0, a.state.position.z + pushConfig.rangeMeters + 0.5);
    expect(findPushTarget(a, others, [])).toBeUndefined();
    place(sim, 'p1', 0, a.state.position.z - 1);
    expect(findPushTarget(a, others, [])).toBeUndefined();
    place(sim, 'p1', 1.2, a.state.position.z + 0.3);
    expect(findPushTarget(a, others, [])).toBeUndefined();
  });
  it('no alcanza a quien ya cruzó la meta, quien sigue detrás de la salida ni quien ya cayó', () => {
    const sim = duel();
    const a = sim.players.get('p0')!, b = sim.players.get('p1')!, all = [a, b];
    expect(findPushTarget(a, all, ['p1'])).toBeUndefined();
    place(sim, 'p0', 0, 1); place(sim, 'p1', 0, nominaData.salidaZ - 0.5);
    expect(findPushTarget(sim.players.get('p0')!, all, [])).toBeUndefined();
    place(sim, 'p0', 0, nominaData.salidaZ + 5); place(sim, 'p1', 0, nominaData.salidaZ + 6);
    b.combat.alive = false;
    expect(findPushTarget(a, all, [])).toBeUndefined();
  });
  it('lo manda hacia atrás, lo deja agotado y avisa del empujón', () => {
    const sim = duel();
    pushWith(sim);
    const b = sim.players.get('p1')!, a = sim.players.get('p0')!;
    expect(b.state.velocity.z).toBeLessThan(0);
    expect(Math.hypot(b.state.velocity.x, b.state.velocity.z)).toBeGreaterThan(pushConfig.speed * 0.5);
    expect(b.state.tired).toBe(true);
    expect(b.state.stamina!).toBeLessThanOrEqual(pushConfig.staminaLeft);
    expect(b.state.stamina!).toBeLessThan(staminaConfig.recoverAt);
    expect(a.pushReadyTick).toBeGreaterThan(sim.tick);
    expect(b.pushedTick).toBe(sim.tick);
    expect(sim.payroll!.state.pushes).toEqual([{ by: 'p0', to: 'p1', tick: sim.tick }]);
    expect(a.state.velocity).toEqual({ x: 0, y: 0, z: 0 });
  });
  it('nunca lo adelanta: aunque lo empujen por la espalda sale hacia atrás o de lado', () => {
    const sim = duel(1.0);
    // p0 está justo detrás de p1, mirando hacia él
    pushWith(sim);
    expect(sim.players.get('p1')!.state.velocity.z).toBeLessThan(0);
  });
  it('quien empuja espera antes de volver a hacerlo', () => {
    const sim = duel();
    const front = () => place(sim, 'p1', 0, sim.players.get('p0')!.state.position.z + 1.2);
    const waitSeconds = (seconds: number) => { for (let i = 0; i < Math.ceil(seconds * hz); i++) sim.step(quiet(sim)); };
    pushWith(sim);
    const first = sim.tick;
    expect(sim.players.get('p1')!.pushedTick).toBe(first);
    // enseguida y casi hasta cumplirse la espera: no pasa nada
    front(); pushWith(sim);
    waitSeconds(pushConfig.cooldownSeconds - 0.5); front(); pushWith(sim);
    expect(sim.players.get('p1')!.pushedTick).toBe(first);
    // cumplida la espera: sí
    waitSeconds(0.6); front(); pushWith(sim);
    expect(sim.players.get('p1')!.pushedTick).toBe(sim.tick);
  });
  it('quien acaba de ser empujado queda protegido un rato frente a otras personas', () => {
    const sim = new ArenaSimulation('nomina', 7, true);
    for (const id of ['p0', 'p1', 'p2']) sim.addPlayer(id, id.toUpperCase());
    sim.setMode('p0', 'payroll'); sim.setReady('p1', true); sim.setReady('p2', true);
    expect(sim.start('p0')).toBe(true);
    sim.lobby!.ffa!.loaded = ['p0', 'p1', 'p2'];
    while (sim.lobby!.phase !== 'playing') sim.step(new Map());
    const z = nominaData.salidaZ + 5;
    place(sim, 'p0', -1, z); place(sim, 'p1', 0, z + 1.2); place(sim, 'p2', 1, z);
    pushWith(sim, 'p0');
    const pushedAt = sim.players.get('p1')!.pushedTick;
    expect(pushedAt).toBe(sim.tick);
    // p2 lo busca de inmediato: protegido
    place(sim, 'p1', 1, z + 1.2); pushWith(sim, 'p2');
    expect(sim.players.get('p1')!.pushedTick).toBe(pushedAt);
    // pasada la protección: sí lo alcanza
    for (let i = 0; i < Math.ceil(pushConfig.shieldSeconds * hz); i++) sim.step(quiet(sim));
    place(sim, 'p1', 1, z + 1.2); pushWith(sim, 'p2');
    expect(sim.players.get('p1')!.pushedTick).toBe(sim.tick);
  });
  it('si Omino-Pal vigila, empujar delata al empujado y quien empuja se salva', () => {
    const sim = duel();
    const until = (phase: string) => { for (let i = 0; i < 40 * hz && sim.payroll!.state.phase !== phase; i++) sim.step(quiet(sim)); };
    until('watching');
    // pasa el margen para frenar y entonces empuja
    for (let i = 0; i < Math.ceil((payrollConfig.graceSeconds + 0.1) * hz); i++) sim.step(quiet(sim));
    expect(sim.payroll!.state.phase).toBe('watching');
    pushWith(sim);
    for (let i = 0; i < 3 * hz; i++) sim.step(quiet(sim));
    expect(sim.players.get('p1')!.combat.alive).toBe(false);
    expect(sim.players.get('p0')!.combat.alive).toBe(true);
  });
  it('no se puede empujar entre rondas ni con el tiempo agotado', () => {
    const sim = duel();
    sim.payroll!.beginIntermission(sim.tick);
    pushWith(sim);
    expect(sim.payroll!.state.pushes).toHaveLength(0);
  });
  it('los bots no empujan', () => {
    const sim = new ArenaSimulation('nomina', 7, true);
    sim.addPlayer('host', 'Host'); sim.setSolo(); sim.setMode('host', 'payroll'); sim.setFfaSettings('host', { bots: 5 });
    expect(sim.start('host')).toBe(true);
    sim.lobby!.ffa!.loaded = ['host'];
    while (sim.lobby!.phase !== 'playing') sim.step(new Map());
    for (let i = 0; i < 20 * hz; i++) sim.step(new Map());
    expect(sim.payroll!.state.pushes).toHaveLength(0);
  });
});
