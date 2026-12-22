import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../../packages/simulation/src';
import { heliConfig, networkConfig, pickupConfig, weaponSlots } from '../../packages/game-config/src';
import { neutralInput } from '../../packages/protocol/src';
import type { PlayerInput } from '../../packages/protocol/src';

const slot = weaponSlots.indexOf('ow-bazooka') + 1;
/** Sostiene una entrada durante `seconds` segundos. */
function hold(world: ArenaSimulation, id: string, extra: Partial<PlayerInput>, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * networkConfig.simulationHz); i++) {
    const p = world.players.get(id)!;
    world.step(new Map([[id, { ...neutralInput(world.tick, extra.yaw ?? p.yaw, extra.pitch ?? p.pitch), slot, ...extra }]]));
  }
}

describe('bazooka', () => {
  it('lanza un cohete que vuela, explota y deja el tubo para recargar', () => {
    const world = new ArenaSimulation('vecindario', 1), player = world.addPlayer('a', 'Ana');
    hold(world, 'a', {}, 2);
    hold(world, 'a', { fire: true, pitch: -0.4 }, 0.04);
    expect(player.combat.ammo).toBe(0);
    expect(world.rockets.list).toHaveLength(1);
    const start = world.rockets.list[0]!.position;
    hold(world, 'a', { pitch: -0.4 }, 0.5);
    const later = world.rockets.list[0]!.position;
    expect(Math.hypot(later.x - start.x, later.y - start.y, later.z - start.z)).toBeGreaterThan(15);
    hold(world, 'a', {}, 6);
    expect(world.rockets.list).toHaveLength(0);
    expect(player.combat.ammo).toBe(1);
  });

  it('dos cohetes directos tumban el helicóptero', () => {
    const world = new ArenaSimulation('vecindario', 1), player = world.addPlayer('a', 'Ana');
    const heli = world.environment.state.heli!;
    hold(world, 'a', {}, 2);
    for (let shot = 1; shot <= 2; shot++) {
      // A 20 m al sur del helipuerto, apuntando al centro del fuselaje.
      player.state = { ...player.state, position: { x: heli.x, y: heli.y, z: heli.z - 20 }, velocity: { x: 0, y: 0, z: 0 } };
      hold(world, 'a', { fire: true, yaw: 0, pitch: 0 }, 0.04);
      for (let i = 0; i < 30 && !world.rockets.list[0]?.exploded; i++) {
        player.state = { ...player.state, position: { x: heli.x, y: heli.y, z: heli.z - 20 }, velocity: { x: 0, y: 0, z: 0 } };
        hold(world, 'a', { yaw: 0, pitch: 0 }, 0.04);
      }
      if (shot === 1) {
        expect(heli.health).toBe(heliConfig.health - 1300);
        for (let i = 0; i < 6 * networkConfig.simulationHz; i++) {
          player.state = { ...player.state, position: { x: heli.x, y: heli.y, z: heli.z - 20 }, velocity: { x: 0, y: 0, z: 0 } };
          hold(world, 'a', {}, 0.03);
        }
      }
    }
    expect(heli.health === 0 || !!heli.wreck).toBe(true);
  });

  it('se recoge del piso y se pierde al morir', () => {
    const world = new ArenaSimulation('vecindario', 1), player = world.addPlayer('a', 'Ana');
    world.setOwned('a', ['ow-2000']);
    expect(world.bazookas.list().filter(Boolean)).toHaveLength(pickupConfig.bazooka.maxActive);
    const spot = world.bazookas.positions[world.bazookas.list().indexOf(true)]!;
    player.state = { ...player.state, position: { ...spot } };
    world.bazookas.step([player], world.tick);
    expect(player.loadout).toContain('ow-bazooka');
    expect(world.bazookas.list().filter(Boolean)).toHaveLength(0);
    player.combat.alive = false; player.combat.respawnTick = 0;
    world.step(new Map());
    expect(player.loadout).not.toContain('ow-bazooka');
  });
});
