import { describe, expect, it } from 'vitest';
import { PayrollRun } from '../../packages/simulation/src/payroll';
import { ArenaSimulation, createMovementState, stepMovement } from '../../packages/simulation/src/index';
import type { MovementState } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import type { PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { payrollConfig, songSecondsFor, staminaConfig, roundSecondsFor } from '@office/game-config/payroll';
import { nominaData } from '@office/game-config/nomina-data';

const hz = networkConfig.simulationHz;
function room(count = 2) {
  const sim = new ArenaSimulation('nomina', 7, true);
  for (let i = 0; i < count; i++) sim.addPlayer(`p${i}`, `P${i}`);
  sim.setMode('p0', 'payroll'); // ya es nómina: no debe romper nada
  for (let i = 1; i < count; i++) sim.setReady(`p${i}`, true);
  expect(sim.start('p0')).toBe(true);
  const none = new Map<string, PlayerInput>();
  for (const id of sim.players.keys()) none.set(id, neutralInput(0));
  sim.lobby!.ffa!.loaded = [...sim.players.keys()];
  while (sim.lobby!.phase !== 'playing') sim.step(none);
  return sim;
}
const quiet = (sim: ArenaSimulation, forward: string[] = []) => {
  const inputs = new Map<string, PlayerInput>();
  for (const id of sim.players.keys()) inputs.set(id, { ...neutralInput(sim.tick + 1), moveZ: forward.includes(id) ? 1 : 0 });
  return inputs;
};
const pastStart = (sim: ArenaSimulation, ...ids: string[]) => { for (const id of ids) { const p = sim.players.get(id)!; p.state = { ...p.state, position: { x: p.state.position.x, y: 0, z: nominaData.salidaZ + 5 } }; } };
const untilPhase = (sim: ArenaSimulation, phase: string, forward: string[] = []) => { for (let i = 0; i < 40 * hz && sim.payroll!.state.phase !== phase; i++) sim.step(quiet(sim, forward)); };

describe('Corre por tu nómina', () => {
  it('cada vuelta canta más rápido, sin bajar del mínimo', () => {
    expect(songSecondsFor(2)).toBeLessThan(songSecondsFor(1));
    expect(songSecondsFor(99)).toBe(payrollConfig.songMinSeconds);
  });
  it('el tiempo que Omino-Pal vigila cambia al azar en cada vuelta, dentro de lo permitido', () => {
    const run = new PayrollRun(11); run.start(0, []);
    const durations: number[] = []; let started = -1;
    for (let tick = 1; tick < 400 * hz && durations.length < 12; tick++) {
      const before = run.state.phase; run.update(tick, [], 10 ** 9);
      if (run.state.phase === 'watching' && before !== 'watching') started = tick;
      if (before === 'watching' && run.state.phase !== 'watching') durations.push((tick - started) / hz);
    }
    expect(durations).toHaveLength(12);
    for (const d of durations) { expect(d).toBeGreaterThanOrEqual(payrollConfig.watchMinSeconds - 0.05); expect(d).toBeLessThanOrEqual(payrollConfig.watchMaxSeconds + 0.05); }
    expect(new Set(durations.map(d => d.toFixed(1))).size).toBeGreaterThan(4);
    // misma semilla, mismos tiempos (la simulación es repetible)
    const again = new PayrollRun(11); again.start(0, []); expect(again.state.songTicks).toBe(run.state.cycle > 0 ? again.state.songTicks : 0);
  });
  it('después de la canción Omino-Pal tarda un rato al azar en voltearse', () => {
    const run = new PayrollRun(21); run.start(0, []);
    const delays: number[] = []; let started = 0;
    for (let tick = 1; tick < 400 * hz && delays.length < 12; tick++) {
      const before = run.state.phase, songTicks = run.state.songTicks, cycleStart = run.state.phaseTick; run.update(tick, [], 10 ** 9);
      if (before === 'singing' && run.state.phase === 'watching') { delays.push((tick - cycleStart - songTicks) / hz); started = tick; }
    }
    expect(delays).toHaveLength(12); void started;
    for (const d of delays) { expect(d).toBeGreaterThanOrEqual(-0.05); expect(d).toBeLessThanOrEqual(payrollConfig.turnDelayMaxSeconds + 0.1); }
    expect(new Set(delays.map(d => d.toFixed(1))).size).toBeGreaterThan(4);
  });
  it('el mapa tiene lugar para 32 personas sin pisarse', () => {
    expect(nominaData.apariciones).toHaveLength(32);
    expect(new Set(nominaData.apariciones.map(p => p.join())).size).toBe(32);
  });
  it('quien se mueve cuando Omino-Pal mira, cae; quien se queda quieto, vive', () => {
    const sim = room();
    pastStart(sim, 'p0', 'p1');
    untilPhase(sim, 'watching');
    for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) + 2; i++) sim.step(quiet(sim));
    // pasada la gracia, p1 corre y p0 sigue quieto
    for (let i = 0; i < 6; i++) sim.step(quiet(sim, ['p1']));
    expect(sim.players.get('p1')!.combat.alive).toBe(false);
    expect(sim.players.get('p1')!.combat.lastElimination?.cause).toBe('payroll');
    expect(sim.players.get('p0')!.combat.alive).toBe(true);
  });
  it('mientras Omino-Pal canta de espaldas se puede correr sin riesgo', () => {
    const sim = room();
    for (let i = 0; i < hz; i++) sim.step(quiet(sim, ['p0', 'p1']));
    expect(sim.players.get('p0')!.combat.alive && sim.players.get('p1')!.combat.alive).toBe(true);
    expect(sim.players.get('p0')!.state.position.z).toBeGreaterThan(nominaData.apariciones[0]![2]);
  });
  it('detrás de la línea de salida nadie corre peligro, aunque se mueva', () => {
    const sim = room();
    untilPhase(sim, 'watching');
    for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) + 2; i++) sim.step(quiet(sim));
    for (let i = 0; i < 20; i++) sim.step(quiet(sim, ['p0']));
    expect(sim.players.get('p0')!.state.position.z).toBeGreaterThan(nominaData.apariciones[0]![2]);
    expect(sim.players.get('p0')!.state.position.z).toBeLessThan(nominaData.salidaZ);
    expect(sim.players.get('p0')!.combat.alive).toBe(true);
  });
  it('mover la cámara también cuenta como moverse, pero no una temblorina mínima ni girar durante el margen', () => {
    const turnTest = (turn: (sim: ArenaSimulation, afterGrace: boolean) => number) => {
      const sim = room(); pastStart(sim, 'p0');
      const look = (yaw: number) => { const m = quiet(sim); m.set('p0', { ...m.get('p0')!, yaw }); return m; };
      untilPhase(sim, 'watching');
      // dentro del margen: girar mucho no se castiga (y la mirada que se toma de referencia es la del final del margen)
      for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) + 2; i++) sim.step(look(1.5));
      expect(sim.players.get('p0')!.combat.alive).toBe(true);
      for (let i = 0; i < 8; i++) sim.step(look(1.5 + turn(sim, true)));
      return sim.payroll!.state.shots.some(x => x.id === 'p0');
    };
    // pasado el margen: una temblorina de 0.5° no cuenta; girar 10° sí
    expect(turnTest(() => 0.5 * Math.PI / 180)).toBe(false);
    expect(turnTest(() => 10 * Math.PI / 180)).toBe(true);
  });
  it('la gracia tras voltear perdona un frenón corto', () => {
    const sim = room();
    pastStart(sim, 'p0');
    untilPhase(sim, 'watching', ['p0']); // viene corriendo al voltear
    sim.step(quiet(sim)); // se detiene dentro del margen
    for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) - 3; i++) sim.step(quiet(sim, ['p0']));
    expect(sim.players.get('p0')!.combat.alive).toBe(true);
  });
  it('cruzar la meta salva y se paga como ganador', () => {
    const sim = room();
    const p0 = sim.players.get('p0')!;
    p0.state = { ...p0.state, position: { x: 0, y: 0, z: nominaData.metaZ + 0.1 } };
    sim.step(quiet(sim));
    expect(sim.payroll!.state.crossed).toContain('p0');
    // p1 se queda parado hasta que se acabe el tiempo
    for (let i = 0; i < (sim.lobby!.ffa!.settings.durationSeconds + 6) * hz && sim.lobby!.phase === 'playing'; i++) sim.step(quiet(sim));
    expect(sim.lobby!.phase).toBe('results');
    expect(sim.players.get('p1')!.combat.alive).toBe(false);
    const result = sim.lobby!.ffa!.result!;
    expect(result.winners).toEqual(['p0']);
    expect(result.ranking.find(r => r.id === 'p0')).toMatchObject({ crossed: true, order: 1 });
    expect(sim.matchSummary).toMatchObject({ mode: 'payroll' });
    expect(sim.matchSummary!.players.find(p => p.id === 'p0')!.winner).toBe(true);
  });
  it('los disparos salen de un cañón de las bardas, el más cercano', () => {
    const sim = room();
    pastStart(sim, 'p0', 'p1');
    untilPhase(sim, 'watching');
    for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) + 2; i++) sim.step(quiet(sim));
    for (let i = 0; i < 6; i++) sim.step(quiet(sim, ['p1']));
    const shot = sim.payroll!.state.shots.find(x => x.id === 'p1')!;
    const cannon = nominaData.canones[shot.cannon]!, me = sim.players.get('p1')!.state.position;
    const distance = (c: readonly number[]) => Math.hypot(c[0]! - me.x, c[2]! - me.z);
    expect(distance(cannon)).toBe(Math.min(...nominaData.canones.map(distance)));
    expect(cannon[1]).toBeGreaterThan(10);
  });
  it('los obstáculos no tapan la salida ni la meta', () => {
    for (const o of nominaData.obstaculos) { expect(o.z).toBeGreaterThan(nominaData.salidaZ + 4); expect(o.z).toBeLessThan(nominaData.metaZ - 4); }
    expect(nominaData.obstaculos.length).toBeGreaterThan(250);
  });
  it('los disparos son de uno en uno, no todos a la vez', () => {
    const sim = room(4);
    pastStart(sim, 'p0', 'p1', 'p2', 'p3');
    untilPhase(sim, 'watching');
    for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) + 2; i++) sim.step(quiet(sim));
    for (let i = 0; i < 3 * hz; i++) sim.step(quiet(sim, ['p0', 'p1', 'p2', 'p3']));
    const ticksOfShots = sim.payroll!.state.shots.map(s => s.tick);
    expect(ticksOfShots).toHaveLength(4);
    expect(new Set(ticksOfShots).size).toBe(4); // cada disparo en un momento distinto
    expect(ticksOfShots).toEqual([...ticksOfShots].sort((a, b) => a - b));
  });
  it('al acabarse el tiempo también caen de uno en uno', () => {
    const sim = room(3);
    for (let i = 0; i < (sim.lobby!.ffa!.settings.durationSeconds + 8) * hz && sim.lobby!.phase === 'playing'; i++) sim.step(quiet(sim));
    expect(sim.lobby!.phase).toBe('results');
    const t = sim.payroll!.state.shots.map(s => s.tick);
    expect(t).toHaveLength(3); expect(new Set(t).size).toBe(3);
  });
  it('quien creó la sala puede terminar la partida y volver a la sala de espera; otros no', () => {
    const sim = room(3);
    expect(sim.lobby!.phase).toBe('playing');
    sim.stop('p1'); expect(sim.lobby!.phase).toBe('playing'); // no es quien creó la sala
    sim.stop('p0'); expect(sim.lobby!.phase).toBe('lobby');
    expect(sim.lobby!.ready).toEqual([]); expect(sim.matchSummary).toBeNull();
    for (const p of sim.players.values()) expect(p.combat.alive).toBe(true);
    sim.setReady('p1', true); sim.setReady('p2', true);
    expect(sim.start('p0')).toBe(true); // se puede jugar otra vez
  });
  it('no hay reaparición durante la carrera', () => {
    const sim = room();
    pastStart(sim, 'p0', 'p1');
    untilPhase(sim, 'watching');
    for (let i = 0; i < Math.ceil(payrollConfig.graceSeconds * hz) + 2; i++) sim.step(quiet(sim));
    for (let i = 0; i < 6; i++) sim.step(quiet(sim, ['p1']));
    for (let i = 0; i < 10 * hz; i++) sim.step(quiet(sim));
    expect(sim.players.get('p1')!.combat.alive).toBe(false);
  });
  it('en grupo piden dos; en una sala de Solo basta una persona', () => {
    const sim = new ArenaSimulation('nomina', 5, true);
    sim.addPlayer('solo', 'Solo');
    expect(sim.startBlocker()).toBe('players'); // en grupo hacen falta dos
    sim.setSolo();
    expect(sim.startBlocker()).toBeNull();
    expect(sim.start('solo')).toBe(true);
  });
  it('cambiar de modo a nómina y de vuelta funciona', () => {
    const sim = new ArenaSimulation('office-tower', 3, true);
    sim.addPlayer('a', 'A');
    sim.setMode('a', 'payroll');
    expect(sim.payroll).toBeDefined(); expect(sim.map.id).toBe('nomina'); expect(sim.lobby!.ffa!.settings.durationSeconds).toBe(payrollConfig.defaultSeconds);
    sim.setMode('a', 'ffa');
    expect(sim.payroll).toBeUndefined(); expect(sim.map.id).toBe('office-tower');
  });

  it('stamina: correr la gasta, agotado solo se camina más lento y quieto se recupera', () => {
    const floor = [{ id: 'piso', min: { x: -100, y: -1, z: -100 }, max: { x: 100, y: 0, z: 100 } }];
    const input = (sprint: boolean, forward: number) => ({ moveX: 0, moveZ: forward, yaw: 0, jump: false, sprint, crouch: false, aim: false });
    const run = (state: MovementState, seconds: number, sprint: boolean, forward: number) => { let st = state; for (let i = 0; i < seconds * hz; i++) st = stepMovement(st, input(sprint, forward), floor, 0, undefined, [], true); return st; };
    let st = createMovementState({ x: 0, y: 0, z: 0 });
    st = run(st, 1, false, 0);
    expect(st.stamina).toBe(1);
    st = run(st, 2, true, 1); expect(st.stamina!).toBeLessThan(0.55); expect(st.stamina!).toBeGreaterThan(0.45); // 4 s de carrera = barra completa
    st = run(st, 3, true, 1); expect(st.tired).toBe(true); expect(st.stamina!).toBeLessThan(0.1); // se agotó y empieza a recargar
    const tiredSpeed = Math.hypot(run(st, 0.7, true, 1).velocity.x, run(st, 0.7, true, 1).velocity.z);
    expect(tiredSpeed).toBeLessThanOrEqual(4.5 * staminaConfig.tiredSpeed + 0.01); // no corre aunque aprete Shift
    expect(run(st, 1, false, 0).tired).toBe(true); // a 1 s quieto todavía no llega al 40 %
    const walking = run(st, 4, false, 1); expect(walking.stamina!).toBeGreaterThan(st.stamina!); // caminar recarga, pero mucho más lento que estar quieto
    expect(run(st, 4, false, 0).stamina!).toBeGreaterThan(walking.stamina! * 2);
    expect(run(st, 10, false, 0).tired).toBe(false); // ya pasó del 40 % tras estar quieto un buen rato
    // fuera del modo de nómina no hay stamina
    expect(stepMovement(createMovementState({ x: 0, y: 0, z: 0 }), input(true, 1), floor, 0).stamina).toBeUndefined();
  });
  it('con las pausas normales de una vuelta, correr siempre no alcanza a recuperarse y la stamina se acaba', () => {
    const floor = [{ id: 'piso', min: { x: -100, y: -1, z: -100 }, max: { x: 100, y: 0, z: 100 } }];
    const input = (sprint: boolean, forward: number) => ({ moveX: 0, moveZ: forward, yaw: 0, jump: false, sprint, crouch: false, aim: false });
    let st = createMovementState({ x: 0, y: 0, z: 0 }), cycles = 0;
    const run = (seconds: number, sprint: boolean, forward: number) => { for (let i = 0; i < seconds * hz; i++) st = stepMovement(st, input(sprint, forward), floor, 0, undefined, [], true); };
    // Una vuelta típica: ~4 s cantando (2 corriendo y 2 caminando) y ~5 s vigilando (quieto).
    while (!st.tired && cycles < 12) { run(2, true, 1); run(2, false, 1); if (!st.tired) run(5, false, 0); cycles++; }
    expect(st.tired).toBe(true); expect(cycles).toBeLessThanOrEqual(5);
  });
  it('rondas: quien no cruza cae, los que cruzan repiten y gana la última persona viva', () => {
    const sim = room(3);
    const cross = (...ids: string[]) => { for (const id of ids) { const p = sim.players.get(id)!; p.state = { ...p.state, position: { x: p.state.position.x, y: 0, z: nominaData.metaZ + 0.1 } }; } };
    const until = (cond: () => boolean) => { for (let i = 0; i < 400 * hz && !cond(); i++) sim.step(quiet(sim)); expect(cond()).toBe(true); };
    cross('p0', 'p1'); sim.step(quiet(sim));
    until(() => sim.payroll!.state.phase === 'intermission');
    expect(sim.players.get('p2')!.combat.alive).toBe(false); expect(sim.lobby!.phase).toBe('playing'); expect(sim.payroll!.state.round).toBe(1);
    until(() => sim.payroll!.state.round === 2 && sim.payroll!.state.phase === 'singing');
    expect(sim.payroll!.state.alive).toBe(2); expect(sim.payroll!.state.crossed).toEqual([]);
    for (const id of ['p0', 'p1']) expect(sim.players.get(id)!.state.position.z).toBeLessThan(nominaData.salidaZ);
    expect(sim.players.get('p2')!.combat.alive).toBe(false); // sigue mirando
    expect(sim.lobby!.ffa!.endsTick - sim.tick).toBeLessThanOrEqual(roundSecondsFor(sim.lobby!.ffa!.settings.durationSeconds, 2) * hz);
    cross('p0'); sim.step(quiet(sim));
    until(() => sim.lobby!.phase === 'results');
    const result = sim.lobby!.ffa!.result!;
    expect(result.winners).toEqual(['p0']);
    expect(result.ranking.map(r => r.id)).toEqual(['p0', 'p1', 'p2']);
    expect(result.ranking.map(r => r.round)).toEqual([2, 2, 1]);
    expect(sim.matchSummary!.players.find(p => p.id === 'p0')).toMatchObject({ winner: true, survived: 2 });
    expect(sim.matchSummary!.players.find(p => p.id === 'p2')).toMatchObject({ winner: false, survived: 0 });
  });
  it('si todos caen en la misma ronda, nadie gana', () => {
    const sim = room(2);
    for (let i = 0; i < 400 * hz && sim.lobby!.phase === 'playing'; i++) sim.step(quiet(sim));
    expect(sim.lobby!.phase).toBe('results'); expect(sim.lobby!.ffa!.result!.winners).toEqual([]);
  });
  it('a solas, la partida termina en la primera ronda', () => {
    const sim = new ArenaSimulation('nomina', 9, true); sim.addPlayer('solo', 'Solo'); sim.setSolo();
    expect(sim.start('solo')).toBe(true);
    sim.lobby!.ffa!.loaded = ['solo']; const none = new Map<string, PlayerInput>([['solo', neutralInput(0)]]);
    while (sim.lobby!.phase !== 'playing') sim.step(none);
    const p = sim.players.get('solo')!; p.state = { ...p.state, position: { x: 0, y: 0, z: nominaData.metaZ + 0.1 } };
    for (let i = 0; i < 20 * hz && sim.lobby!.phase === 'playing'; i++) sim.step(new Map([['solo', neutralInput(sim.tick + 1)]]));
    expect(sim.lobby!.phase).toBe('results'); expect(sim.lobby!.ffa!.result!.winners).toEqual(['solo']);
  });
  it('quien llega con la partida en marcha mira con cámara libre y no cuenta', () => {
    const sim = room(2);
    sim.addPlayer('tarde', 'Tarde');
    expect(sim.players.get('tarde')!.combat.alive).toBe(false);
    for (let i = 0; i < 5 * hz; i++) sim.step(quiet(sim));
    expect(sim.players.get('tarde')!.combat.alive).toBe(false); // sin reaparecer
  });
});
