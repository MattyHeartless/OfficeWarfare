import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { obstaculoToca, obstaculoCuadro, obstaculoAlCampo } from '../../packages/simulation/src/obstaculos';
import { neutralInput } from '@office/protocol';
import type { PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { maps } from '@office/game-config/maps';
import { nominaObstaculos, obstaculoConfig, obstaculoReloj, obstaculoDatos, obstaculoSolidos, obstaculoSonidos, obstaculoSuena } from '@office/game-config/nomina-obstaculos';
import type { ObstaculoColocado } from '@office/game-config/nomina-obstaculos';
import { nominaData } from '@office/game-config/nomina-data';

const hz = networkConfig.simulationHz;
const put = (tipo: ObstaculoColocado['tipo'], extra: Partial<ObstaculoColocado> = {}): ObstaculoColocado => ({ tipo, x: 0, z: 100, yaw: 0, fase: 0, ...extra });
/** Segundos de ronda en que el reloj (lento al principio) marca `clip` segundos de animación. */
const at = (clip: number) => clip / obstaculoConfig.ritmo.lento;
const standing = (x: number, y: number, z: number) => ({ x, y, z });

describe('Obstáculos móviles de nómina: zonas peligrosas', () => {
  it('cada obstáculo tiene datos de todos sus cuadros y una zona peligrosa', () => {
    for (const o of nominaObstaculos) { const d = obstaculoDatos(o.tipo); expect(d.centros).toHaveLength(d.cuadros * 3); expect(d.forma).toBeDefined(); }
  });
  it('la bola demoledora toca a quien está en su camino y no a quien está lejos', () => {
    const o = put('BolaDemoledora'), d = obstaculoDatos('BolaDemoledora');
    // Cuando la bola pasa por el centro del vaivén (cuadro de x ≈ 0) está a 0.5 m del suelo.
    let frame = 0; for (let f = 0; f < d.cuadros; f++) if (Math.abs(d.centros[f * 3]!) < Math.abs(d.centros[frame * 3]!)) frame = f;
    const t = at(frame / 30);
    expect(obstaculoToca(o, t, standing(0, 0, 100), false)).toBeDefined();
    expect(obstaculoToca(o, t, standing(0, 0, 103), false)).toBeUndefined();
    expect(obstaculoToca(o, t, standing(12, 0, 100), false)).toBeUndefined();
  });
  it('la colocación gira y mueve el obstáculo', () => {
    const o = put('SillaRodante', { x: 30, z: 60, yaw: Math.PI / 2 }), d = obstaculoDatos('SillaRodante');
    const cx = d.centros[0]!, cz = d.centros[2]!;
    const p = obstaculoAlCampo(o, cx, cz);
    expect(obstaculoToca(o, 0, standing(p.x, 0, p.z), false)).toBeDefined();
    expect(obstaculoToca(o, 0, standing(p.x + 6, 0, p.z), false)).toBeUndefined();
  });
  it('las barras del torniquete se saltan, pero no se esquivan agachado', () => {
    const o = put('Torniquete'), d = obstaculoDatos('Torniquete');
    const a = d.angulos![0]!, px = Math.cos(a) * 5, pz = 100 + Math.sin(a) * 5;
    expect(obstaculoToca(o, 0, standing(px, 0, pz), false)).toBeDefined();
    expect(obstaculoToca(o, 0, standing(px, 0, pz), true)).toBeDefined();
    expect(obstaculoToca(o, 0, standing(px, 1.3, pz), false)).toBeUndefined();
  });
  it('la grúa no toca a quien se agacha bajo la bola en lo más bajo del vaivén', () => {
    const o = put('GruaDemoledora'), d = obstaculoDatos('GruaDemoledora');
    let frame = 0; for (let f = 0; f < d.cuadros; f++) if (d.centros[f * 3 + 1]! < d.centros[frame * 3 + 1]!) frame = f;
    const t = at(frame / 30), c = obstaculoAlCampo(o, d.centros[frame * 3]!, d.centros[frame * 3 + 2]!);
    expect(obstaculoToca(o, t, standing(c.x, 0, c.z), false)).toBeDefined();
    expect(obstaculoToca(o, t, standing(c.x, 0, c.z), true)).toBeUndefined();
  });
  it('la bola gigante cruza una y otra vez, ida y vuelta, y cada cruce va a otra velocidad', () => {
    const o = put('BolaGiganteRodante', { z: 190 }), d = obstaculoDatos('BolaGiganteRodante'), last = d.cuadros - 1, reglas = obstaculoConfig.cruces['BolaGiganteRodante']!;
    const movimiento = last / 30, step = 0.05, frames: number[] = [];
    for (let s = 0; s <= 400; s += step) frames.push(obstaculoCuadro(o, s));
    // Cruces: tramos seguidos en que la bola no está en un extremo.
    const cruces: { from: number; to: number; seconds: number }[] = [];
    let open: { from: number; seconds: number } | null = null;
    frames.forEach((f, n) => {
      const moving = f > 0 && f < last;
      if (moving && !open) open = { from: frames[n - 1]!, seconds: 0 };
      if (moving && open) open.seconds += step;
      if (!moving && open) { cruces.push({ from: open.from, to: f, seconds: open.seconds }); open = null; }
    });
    expect(cruces.length).toBeGreaterThanOrEqual(15);
    const duraciones = cruces.map((c) => c.seconds);
    for (const s of duraciones) { expect(s).toBeGreaterThan(movimiento / reglas.velocidad[1] - 4 * step); expect(s).toBeLessThan(movimiento / reglas.velocidad[0] + 4 * step); }
    expect(Math.max(...duraciones) / Math.min(...duraciones)).toBeGreaterThan(1.4);
    // Ida y vuelta: un cruce sale del cuadro 0 y el siguiente sale del último.
    cruces.forEach((c, n) => { if (n > 0 && n < cruces.length - 1) { if (n % 2 === 0) expect(c.from).toBeLessThan(last / 2); else expect(c.from).toBeGreaterThan(last / 2); } });
    for (const f of frames) { expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(last); }
  });
  it('la bola gigante siempre lo hace igual para todos y cada una va a su ritmo', () => {
    const a = put('BolaGiganteRodante', { z: 190 }), b = put('BolaGiganteRodante', { z: 190 }), otra = put('BolaGiganteRodante', { x: 12, z: 100 });
    let distintas = 0;
    for (let s = 0; s < 200; s += 0.5) { expect(obstaculoCuadro(a, s)).toBe(obstaculoCuadro(b, s)); if (obstaculoCuadro(a, s) !== obstaculoCuadro(otra, s)) distintas++; }
    expect(distintas).toBeGreaterThan(50);
  });
  it('la bola gigante golpea mientras cruza y no cuando espera fuera del campo', () => {
    const o = put('BolaGiganteRodante', { z: 190 }), d = obstaculoDatos('BolaGiganteRodante'), last = d.cuadros - 1;
    let golpes = 0, quietaFuera = 0;
    for (let s = 0; s < 200; s += 0.25) {
      const f = obstaculoCuadro(o, s), hit = obstaculoToca(o, s, standing(0, 0, 190), false) !== undefined;
      if (hit) golpes++;
      if ((f === 0 || f === last) && hit) quietaFuera++;
    }
    expect(golpes).toBeGreaterThan(0);
    expect(quietaFuera).toBe(0);
  });
  it('el archivero deja una caja fija en el mapa', () => {
    const solid = obstaculoSolidos();
    expect(solid).toHaveLength(2);
    const ids = maps.nomina.solids.filter(s => s.id.startsWith('nomina-obstaculo-'));
    expect(ids).toHaveLength(2);
    for (const s of solid) { expect(s.min.x).toBeLessThan(s.max.x); expect(Math.abs(s.min.x) > 25 || Math.abs(s.max.x) > 25).toBe(true); expect(Math.min(Math.abs(s.min.x), Math.abs(s.max.x))).toBeGreaterThan(20); expect(Math.max(Math.abs(s.min.x), Math.abs(s.max.x))).toBeLessThanOrEqual(40.1); }
  });
});

function room() {
  const sim = new ArenaSimulation('nomina', 11, true);
  sim.addPlayer('p0', 'P0'); sim.addPlayer('p1', 'P1'); sim.setMode('p0', 'payroll'); sim.setReady('p1', true);
  expect(sim.start('p0')).toBe(true);
  sim.lobby!.ffa!.loaded = ['p0', 'p1'];
  while (sim.lobby!.phase !== 'playing') sim.step(new Map());
  return sim;
}
const quiet = (sim: ArenaSimulation) => new Map([...sim.players.keys()].map(id => [id, { ...neutralInput(sim.tick + 1) } as PlayerInput] as const));
const place = (sim: ArenaSimulation, id: string, x: number, z: number) => { const p = sim.players.get(id)!; p.state = { ...p.state, position: { x, y: 0, z }, velocity: { x: 0, y: 0, z: 0 } }; };

describe('Obstáculos móviles de nómina: golpe en el servidor', () => {
  it('al tocar uno sales despedido (nunca hacia delante), aturdido, y se avisa del golpe', () => {
    const sim = room(), start = sim.payroll!.state.startTick;
    // Un rollo de papel de la lista, en el instante en que está a media carrera.
    const index = nominaObstaculos.findIndex(o => o.tipo === 'RolloDePapel'), o = nominaObstaculos[index]!;
    const seconds = 1.5, frame = obstaculoCuadro(o, seconds), d = obstaculoDatos('RolloDePapel');
    const c = obstaculoAlCampo(o, d.centros[Math.round(frame) * 3]!, d.centros[Math.round(frame) * 3 + 2]!);
    while (sim.tick < start + seconds * hz) sim.step(quiet(sim));
    place(sim, 'p0', c.x, c.z + 1);
    sim.step(quiet(sim));
    const p = sim.players.get('p0')!;
    expect(p.stun).toBeDefined();
    expect(p.stun!.to - p.stun!.from).toBe(Math.ceil(obstaculoConfig.stunSeconds * hz));
    expect(p.state.velocity.z).toBeLessThan(0);
    expect(sim.payroll!.state.hits.some(h => h.id === 'p0' && h.obstacle === index)).toBe(true);
  });
  it('detrás de la salida nadie se aturde', () => {
    const sim = room();
    const o = nominaObstaculos[0]!;
    place(sim, 'p0', o.x, nominaData.salidaZ - 1);
    for (let i = 0; i < 5 * hz; i++) sim.step(quiet(sim));
    expect(sim.players.get('p0')!.stun).toBeUndefined();
  });
});

describe('Sonidos de obstáculos', () => {
  it('suenan una vez por ciclo, también al dar la vuelta', () => {
    expect(obstaculoSuena(2, 1.9, 2.1)).toBe(true);
    expect(obstaculoSuena(2, 2.1, 2.2)).toBe(false);
    expect(obstaculoSuena(0.4, 2.9, 0.1)).toBe(false);
    expect(obstaculoSuena(0.4, 2.9, 0.5)).toBe(true);
  });
  it('cada tipo tiene su sonido', () => { for (const o of nominaObstaculos) expect(obstaculoSonidos[o.tipo]).toBeDefined(); });
});

describe('Ritmo de los obstáculos', () => {
  it('van lentos y a ratos aceleran, igual para todos los que miran el mismo reloj', () => {
    const o = put('Torniquete'), { lento, rapido, periodo, rafaga } = obstaculoConfig.ritmo;
    expect(obstaculoReloj(o, 5) - obstaculoReloj(o, 4)).toBeCloseTo(lento, 5);
    expect(obstaculoReloj(o, periodo - 1) - obstaculoReloj(o, periodo - 2)).toBeCloseTo(rapido, 5);
    expect(obstaculoReloj(o, periodo)).toBeCloseTo((periodo - rafaga) * lento + rafaga * rapido, 5);
    expect(obstaculoReloj(o, 7)).toBe(obstaculoReloj(o, 7));
  });
});
