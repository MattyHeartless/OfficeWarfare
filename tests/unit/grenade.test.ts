import { describe, expect, it } from 'vitest';
import { ArenaSimulation, createMovementState } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import { grenadeConfig, networkConfig } from '@office/game-config';

const hz = networkConfig.simulationHz;
function duel(distance: number) {
  const world = new ArenaSimulation(); const a = world.addPlayer('a', 'Ana'), b = world.addPlayer('b', 'Bruno');
  a.state = createMovementState({ x: 0, y: 0, z: -11 }); b.state = createMovementState({ x: distance, y: 0, z: -11 });
  a.yaw = Math.PI / 2; world.tick = 31;
  a.combat.protectedUntilTick = 0; b.combat.protectedUntilTick = 0;
  return { world, a, b };
}
// Sacar la taza (G) y lanzarla con clic.
const throwMug = (world: ArenaSimulation, id = 'a', yaw = Math.PI / 2) => {
  world.step(new Map([[id, { ...neutralInput(world.tick, yaw), grenade: true }]]));
  world.step(new Map([[id, { ...neutralInput(world.tick, yaw), fire: true }]]));
};
const run = (world: ArenaSimulation, seconds: number) => { for (let i = 0; i < seconds * hz; i++) world.step(new Map()); };

describe('Taza granada', () => {
  it('sale a los 0.33 s, rebota y explota al terminar la mecha', () => {
    const { world, a } = duel(30);
    throwMug(world);
    expect(world.grenades.list).toHaveLength(0);
    expect(a.combat.mugs).toBe(0); // se gastó la única taza del inicio
    run(world, 0.5);
    const mug = world.grenades.list[0]!; expect(mug.exploded).toBe(false); expect(mug.owner).toBe('a');
    run(world, grenadeConfig.fuseSeconds + 0.2);
    expect(world.grenades.list[0]?.exploded).toBe(true);
    run(world, grenadeConfig.lingerSeconds + 0.5);
    expect(world.grenades.list).toHaveLength(0);
  });
  it('G solo la pone en la mano; se lanza con clic sin disparar el arma, y un número de arma la guarda', () => {
    const { world, a } = duel(30);
    world.step(new Map([['a', { ...neutralInput(world.tick, Math.PI / 2), grenade: true }]]));
    run(world, 1);
    expect(a.combat.held).toBe('mug'); expect(a.combat.mugs).toBe(1); expect(world.grenades.list).toHaveLength(0);
    world.step(new Map([['a', { ...neutralInput(world.tick, Math.PI / 2), draw: true }]]));
    expect(a.combat.held).toBeNull();
    const shots = a.combat.shots;
    throwMug(world); run(world, 0.5);
    expect(a.combat.held).toBeNull(); expect(a.combat.shots).toBe(shots); expect(world.grenades.list).toHaveLength(1);
  });
  it('no hay otra hasta que pasa el tiempo de recarga', () => {
    const { world } = duel(30);
    throwMug(world); run(world, 1); throwMug(world); run(world, 0.5);
    expect(world.grenades.list).toHaveLength(1);
    run(world, grenadeConfig.cooldownSeconds);
    throwMug(world); run(world, 0.5);
    expect(world.grenades.list.some(g => g.id === 2)).toBe(true);
  });
  it('hace daño explosivo a todos los que están en el radio, más fuerte cuanto más cerca', () => {
    const { world, a, b } = duel(8);
    const c = world.addPlayer('c', 'Carla'); c.state = createMovementState({ x: 7.9, y: 0, z: -11 }); c.combat.protectedUntilTick = 0;
    const d = world.addPlayer('d', 'Diego'); d.state = createMovementState({ x: 12, y: 0, z: -11 }); d.combat.protectedUntilTick = 0;
    b.state = createMovementState({ x: 6.2, y: 0, z: -11 });
    a.state = createMovementState({ x: -30, y: 0, z: -11 }); // lejos: no la afecta
    world.step(new Map()); world.grenades.clear();
    // Taza colocada a mano cerca de Bruno: se prueba el daño, no el lanzamiento.
    (world.grenades as unknown as { live: unknown[] }).live.push({ id: 99, owner: 'a', position: { x: 5.2, y: 0.5, z: -11 }, velocity: { x: 0, y: 0, z: 0 }, bounces: 0, exploded: false, bornTick: 0, explodeTick: world.tick + 1, removeTick: Number.MAX_SAFE_INTEGER });
    run(world, 0.2);
    expect(b.combat.health).toBeLessThan(c.combat.health); expect(c.combat.health).toBeLessThan(100);
    expect(d.combat.health).toBe(100); expect(a.combat.health).toBe(100);
  });
  it('mata, cuenta la eliminación y no daña tras un muro', () => {
    const { world, a, b } = duel(2);
    const bomb = (x: number, z: number) => (world.grenades as unknown as { live: unknown[] }).live.push({ id: 100 + world.tick, owner: 'a', position: { x, y: 0.5, z }, velocity: { x: 0, y: 0, z: 0 }, bounces: 0, exploded: false, bornTick: 0, explodeTick: world.tick + 1, removeTick: Number.MAX_SAFE_INTEGER });
    a.state = createMovementState({ x: -20, y: 0, z: -11 });
    bomb(2.1, -11); run(world, 0.2);
    expect(b.combat.alive).toBe(false); expect(a.combat.eliminations).toBe(1); expect(b.combat.deaths).toBe(1);
    expect(b.combat.lastElimination).toMatchObject({ byId: a.id, byName: a.name, cause: 'grenade' });
    expect(b.combat.lastDamage).toMatchObject({ origin: { x: 2.1, z: -11 } });
  });
  it('identifica una eliminación con la propia taza sin dar crédito por un rival', () => {
    const { world, a } = duel(12); a.combat.health = 1;
    (world.grenades as unknown as { live: unknown[] }).live.push({ id: 300, owner: a.id, position: { ...a.state.position, y: 0.5 }, velocity: { x: 0, y: 0, z: 0 }, bounces: 0, exploded: false, bornTick: 0, explodeTick: world.tick + 1, removeTick: Number.MAX_SAFE_INTEGER });
    run(world, 0.2);
    expect(a.combat.alive).toBe(false); expect(a.combat.eliminations).toBe(0);
    expect(a.combat.lastElimination).toMatchObject({ byId: a.id, byName: a.name, cause: 'grenade' });
  });
});
