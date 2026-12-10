import { describe, expect, it } from 'vitest';
import { ArenaSimulation, airTicks, createMovementState, headUnderWater, layoutProps } from '../../packages/simulation/src';
import { neutralInput } from '../../packages/protocol/src';
import { maps } from '../../packages/game-config/src/maps';

const water = maps.balneario.water!;
const pool = water[0]!;
// Parte honda (3 m), lejos de columnas y escaleras.
const deep = { x: 5, z: 1 };

function swimmer() {
  const game = new ArenaSimulation('balneario');
  const player = game.addPlayer('a', 'Ana');
  player.state = createMovementState({ x: deep.x, y: 0.5, z: deep.z });
  let sequence = 0;
  const run = (seconds: number, change: Partial<ReturnType<typeof neutralInput>> = {}) => {
    for (let i = 0; i < seconds * 30; i++) game.step(new Map([['a', { ...neutralInput(sequence++, change.yaw ?? 0, 0), ...change }]]));
  };
  return { game, player, run };
}

describe('buceo en el balneario', () => {
  it('se flota con la cabeza fuera, C hunde y Espacio sube', () => {
    const { player, run } = swimmer();
    run(3);
    expect(player.state.position.y).toBeCloseTo(pool.surface - 1.35, 1);
    expect(headUnderWater(player.state.position, false, water)).toBe(false);
    run(2, { crouch: true });
    expect(player.state.position.y).toBeLessThan(-2.8);
    expect(headUnderWater(player.state.position, player.state.crouched, water)).toBe(true);
    run(2, { jump: true });
    expect(headUnderWater(player.state.position, false, water)).toBe(false);
  });

  it('sin aire se pierde vida hasta ahogarse, y al salir se recupera', () => {
    const { player, run } = swimmer();
    run(1); run(6, { crouch: true });
    expect(player.combat.air).toBeLessThan(airTicks() / 2 + 30);
    expect(player.combat.health).toBe(100);
    run(5);
    expect(player.combat.air).toBe(airTicks());
    run(15, { crouch: true });
    expect(player.combat.health).toBeLessThan(100);
    expect(player.combat.alive).toBe(true);
    run(9, { crouch: true });
    expect(player.combat.deaths).toBe(1);
    expect(player.combat.lastElimination?.cause).toBe('drown');
  });

  it('desde la orilla de la parte honda se puede salir', () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const { player, run } = swimmer();
      run(2);
      // Se anota lo más alto que llega: pasada la orilla puede seguir hasta otra alberca.
      let highest = -9;
      for (let i = 0; i < 30; i++) { run(0.3, { moveZ: 1, jump: true, yaw }); highest = Math.max(highest, player.state.position.y); }
      expect(highest, `rumbo ${yaw}`).toBeGreaterThan(-0.05);
    }
  });

  it('Prop Hunt pone cosas flotando a ras de agua', () => {
    const floating = layoutProps(7, 'balneario-props').filter(p => p.position.y < 0);
    expect(floating.length).toBeGreaterThan(10);
  });

  it('bajo el agua la bala tarda en llegar; la mira se enciende al impactar', () => {
    const game = new ArenaSimulation('balneario');
    const shooter = game.addPlayer('a', 'Ana'), target = game.addPlayer('b', 'Beto');
    const place = () => {
      shooter.state = createMovementState({ x: 0, y: -2.9, z: 1 });
      target.state = createMovementState({ x: 9, y: -2.9, z: 1 });
      target.combat.protectedUntilTick = 0;
    };
    let sequence = 0;
    // Rumbo +x. El arma tarda un momento en estar lista.
    for (let i = 0; i < 30; i++) { place(); game.step(new Map([['a', neutralInput(sequence++, Math.PI / 2, 0)]])); }
    const start = game.tick;
    place(); game.step(new Map([['a', { ...neutralInput(sequence++, Math.PI / 2, 0), fire: true }]]));
    expect(shooter.combat.lastShot?.wet).toBe(true);
    expect(target.combat.health).toBe(100);
    while (target.combat.health === 100 && game.tick < start + 40) { place(); game.step(new Map()); }
    // 9 m a 25 m/s son unas 10 pasadas de 30 por segundo.
    expect(game.tick - start).toBeGreaterThanOrEqual(9);
    expect(game.tick - start).toBeLessThanOrEqual(13);
    expect(shooter.combat.hitTick).toBe(game.tick);
  });

  it('en seco el disparo sigue siendo instantáneo y enciende la mira', () => {
    const game = new ArenaSimulation('corporate-floor-practice');
    const shooter = game.addPlayer('a', 'Ana'), target = game.addPlayer('b', 'Beto');
    const spawn = shooter.state.position;
    const place = () => { shooter.state = createMovementState(spawn); target.state = createMovementState({ ...spawn, x: spawn.x + 1.5 }); target.combat.protectedUntilTick = 0; };
    let sequence = 0;
    for (let i = 0; i < 30; i++) { place(); game.step(new Map([['a', neutralInput(sequence++, Math.PI / 2, 0)]])); }
    place(); game.step(new Map([['a', { ...neutralInput(sequence++, Math.PI / 2, 0), fire: true }]]));
    expect(target.combat.health).toBeLessThan(100);
    expect(shooter.combat.hitTick).toBe(game.tick);
  });

  it('desde fuera, apuntar al agua pega al instante', () => {
    const game = new ArenaSimulation('balneario');
    const shooter = game.addPlayer('a', 'Ana'), target = game.addPlayer('b', 'Beto');
    // Ana en la orilla, Beto flotando con la cabeza fuera; la línea de tiro termina en la alberca.
    const place = () => {
      shooter.state = createMovementState({ x: 10.8, y: 0, z: 1 });
      target.state = createMovementState({ x: 5, y: -1.5, z: 1 });
      target.combat.protectedUntilTick = 0;
    };
    const yaw = -Math.PI / 2, pitch = Math.atan2(1.6 + 0.1, 10.8 - 5);
    let sequence = 0;
    for (let i = 0; i < 30; i++) { place(); game.step(new Map([['a', neutralInput(sequence++, yaw, pitch)]])); }
    place(); game.step(new Map([['a', { ...neutralInput(sequence++, yaw, pitch), fire: true }]]));
    expect(shooter.combat.lastShot?.wet).toBeUndefined();
    expect(target.combat.health).toBeLessThan(100);
  });
});

