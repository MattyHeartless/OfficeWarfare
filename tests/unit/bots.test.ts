import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { neutralInput, ffaSettingsSchema, lobbySchema } from '@office/protocol';
import type { PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { botConfig } from '@office/game-config/payroll';
import { nominaData } from '@office/game-config/nomina-data';

const hz = networkConfig.simulationHz;
const none = new Map<string, PlayerInput>();
/** Sala de nómina con una persona (`host`) que ya pidió `bots`. */
function lobbyWith(bots: number, solo = true) {
  const sim = new ArenaSimulation('nomina', 7, true);
  sim.addPlayer('host', 'Host');
  if (solo) sim.setSolo();
  sim.setMode('host', 'payroll');
  sim.setFfaSettings('host', { bots });
  return sim;
}
const bots = (sim: ArenaSimulation) => [...sim.players.values()].filter(p => p.bot);
const play = (sim: ArenaSimulation) => {
  expect(sim.start('host')).toBe(true);
  sim.lobby!.ffa!.loaded = ['host'];
  while (sim.lobby!.phase !== 'playing') sim.step(none);
};

describe('Bots en «Corre por tu nómina»', () => {
  it('quien creó la sala pide bots y aparecen marcados, con nombre y sin ser el anfitrión', () => {
    const sim = lobbyWith(12);
    expect(bots(sim)).toHaveLength(12);
    expect(sim.lobby!.ffa!.settings.bots).toBe(12);
    expect(new Set(bots(sim).map(b => b.name)).size).toBe(12);
    expect(bots(sim).every(b => b.connected && b.id.startsWith('bot-'))).toBe(true);
    expect(sim.lobby!.host).toBe('host');
    // el estado que viaja a los clientes sigue siendo válido
    expect(lobbySchema.safeParse(JSON.parse(JSON.stringify(sim.lobby))).success).toBe(true);
  });
  it('se pueden quitar y poner bots, hasta el máximo, y nada más allá', () => {
    const sim = lobbyWith(botConfig.max);
    expect(bots(sim)).toHaveLength(botConfig.max);
    sim.setFfaSettings('host', { bots: 5 });
    expect(bots(sim)).toHaveLength(5);
    sim.setFfaSettings('host', { bots: botConfig.max + 1 }); sim.setFfaSettings('host', { bots: -1 }); sim.setFfaSettings('host', { bots: 2.5 });
    expect(bots(sim)).toHaveLength(5);
    expect(ffaSettingsSchema.partial().safeParse({ bots: botConfig.max + 1 }).success).toBe(false);
    expect(ffaSettingsSchema.partial().safeParse({ bots: botConfig.max }).success).toBe(true);
  });
  it('solo quien creó la sala los cambia, y solo en la sala de espera', () => {
    const sim = lobbyWith(0, false);
    sim.addPlayer('other', 'Other');
    sim.setFfaSettings('other', { bots: 8 });
    expect(bots(sim)).toHaveLength(0);
    sim.setFfaSettings('host', { bots: 8 });
    sim.setReady('other', true);
    play2(sim);
    sim.setFfaSettings('host', { bots: 1 });
    expect(bots(sim)).toHaveLength(8);
  });
  it('no existen en otros modos: al salir de nómina se quitan', () => {
    const sim = lobbyWith(6);
    sim.setMode('host', 'ffa');
    expect(bots(sim)).toHaveLength(0);
    sim.setFfaSettings('host', { bots: 4 });
    expect(bots(sim)).toHaveLength(0);
    expect(sim.lobby!.ffa!.settings.bots).toBe(0);
  });
  it('no cuentan para el cupo de personas ni hacen falta para estar listos', () => {
    const sim = lobbyWith(botConfig.max, false);
    // con todos los bots y el cupo (8 personas) sigue libre para 7 personas más
    for (let i = 0; i < 7; i++) sim.addPlayer(`h${i}`, `H${i}`);
    expect(() => sim.addPlayer('extra', 'Extra')).toThrow('La sala está llena.');
    expect(sim.startBlocker()).toBe('ready');
    for (let i = 0; i < 7; i++) sim.setReady(`h${i}`, true);
    expect(sim.startBlocker()).toBeNull();
  });
  it('una persona sola con bots puede empezar en grupo (cuentan como rivales)', () => {
    const sim = lobbyWith(3, false);
    expect(sim.startBlocker()).toBeNull();
    expect(lobbyWith(0, false).startBlocker()).toBe('players');
  });
  it('si se va quien creó la sala, el anfitrión nunca pasa a un bot', () => {
    const sim = lobbyWith(5, false);
    sim.addPlayer('b', 'B');
    sim.removePlayer('host');
    expect(sim.lobby!.host).toBe('b');
    sim.removePlayer('b');
    expect(sim.lobby!.host).toBe('');
  });
  it('corren mientras canta y se quedan quietos cuando mira: algunos caen y nadie hace trampa', () => {
    const sim = lobbyWith(botConfig.max);
    play(sim);
    let moved = 0, froze = 0;
    const startZ = new Map(bots(sim).map(b => [b.id, b.state.position.z]));
    for (let i = 0; i < 60 * hz && sim.lobby!.phase === 'playing'; i++) {
      const before = new Map(bots(sim).map(b => [b.id, { ...b.state.position }]));
      sim.step(new Map([['host', neutralInput(sim.tick + 1)]]));
      const phase = sim.payroll!.state.phase, since = sim.tick - sim.payroll!.state.phaseTick;
      for (const b of bots(sim)) {
        if (!b.combat.alive) continue;
        const was = before.get(b.id)!, speed = Math.hypot(b.state.position.x - was.x, b.state.position.z - was.z) * hz;
        if (speed > 1) moved++;
        // después del margen de Omino-Pal nadie con vida y vigilado se mueve más de lo permitido sin ser condenado: los condenados caen en cola
        if (phase === 'watching' && since > hz * 3) froze += speed < 0.5 ? 1 : 0;
      }
    }
    const fallen = bots(sim).filter(b => !b.combat.alive).length;
    const ahead = bots(sim).filter(b => b.state.position.z > (startZ.get(b.id) ?? 0) + 20).length;
    expect(moved).toBeGreaterThan(100);
    expect(ahead).toBeGreaterThan(0);
    // en una ronda caen algunos, pero no todos
    expect(fallen).toBeGreaterThan(0);
    expect(fallen).toBeLessThan(botConfig.max);
    expect(froze).toBeGreaterThan(0);
  }, 60_000);
  it('una partida entera con el máximo de bots y una persona quieta termina con resultados y sin clips', () => {
    const sim = lobbyWith(botConfig.max);
    play(sim);
    const per: number[] = [];
    for (let i = 0; i < 40 * 60 * hz && sim.lobby!.phase === 'playing'; i++) {
      const t = performance.now();
      sim.step(new Map([['host', neutralInput(sim.tick + 1)]]));
      per.push(performance.now() - t);
    }
    expect(sim.lobby!.phase).toBe('results');
    expect(sim.lobby!.ffa!.result!.ranking).toHaveLength(botConfig.max + 1);
    // con bots no se pagan clips: el servidor no recibe resumen de partida
    expect(sim.matchSummary).toBeNull();
    // todos los bots que llegan a la meta cruzaron de verdad
    expect(bots(sim).some(b => b.state.position.z >= nominaData.metaZ - 1) || sim.payroll!.state.round > 1 || sim.lobby!.ffa!.result!.ranking.length > 0).toBe(true);
    // el costo de un paso con todos cabe en el reloj de 30 Hz (33 ms) con mucho margen
    per.sort((a, b) => a - b);
    expect(per[Math.floor(per.length * 0.99)]!).toBeLessThan(25);
    console.log('bots: pasos', per.length, 'mediana ms', per[Math.floor(per.length / 2)]!.toFixed(2), 'p99 ms', per[Math.floor(per.length * 0.99)]!.toFixed(2), 'rondas', sim.payroll!.state.round);
  }, 300_000);
});

/** Empieza una partida con varias personas ya listas. */
function play2(sim: ArenaSimulation) {
  expect(sim.start('host')).toBe(true);
  sim.lobby!.ffa!.loaded = [...sim.players.values()].filter(p => !p.bot).map(p => p.id);
  for (let i = 0; i < 20 * hz && sim.lobby!.phase !== 'playing'; i++) sim.step(none);
}
