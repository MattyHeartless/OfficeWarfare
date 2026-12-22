import { describe, expect, it } from 'vitest';
import { movementConfig, networkConfig } from '@office/game-config';
import { maps, towerData, sourcePoint } from '@office/game-config/maps';
import { huntConfig } from '@office/game-config/prop-hunt';
import { neutralInput } from '@office/protocol';
import type { ArenaPlayer, PlayerInput } from '@office/protocol';
import { ArenaSimulation, aimOrigin, canOccupy, createMovementState, layoutProps, movePlayer, propBody, propBox } from '../../packages/simulation/src/index';
import type { PlacedProp } from '../../packages/simulation/src/index';

const hz = networkConfig.simulationHz;
function run(sim: ArenaSimulation, seconds: number) { for (let i = 0; i < Math.ceil(seconds * hz); i++) sim.step(new Map()); }
function send(sim: ArenaSimulation, id: string, input: Partial<PlayerInput>) {
  const p = sim.players.get(id)!;
  sim.step(new Map([[id, { ...neutralInput(sim.tick, p.yaw, p.pitch), ...input }]]));
}
function solidsWithout(sim: ArenaSimulation) { return sim.environment.solids(sim.tick); }

/** Coloca al jugador junto a un objeto y devuelve hacia dónde mirar. */
function approach(sim: ArenaSimulation, player: ArenaPlayer, wanted: (p: PlacedProp) => boolean) {
  for (const prop of layoutProps(sim.hunt!.state.seed).filter(p => p.floor === 0 && wanted(p))) {
    const c = { x: (prop.box.min.x + prop.box.max.x) / 2, y: (prop.box.min.y + prop.box.max.y) / 2, z: (prop.box.min.z + prop.box.max.z) / 2 };
    for (let a = 0; a < 16; a++) {
      const position = { x: c.x + Math.cos(a * Math.PI / 8) * 1.5, y: 0.001, z: c.z + Math.sin(a * Math.PI / 8) * 1.5 };
      if (!canOccupy(position, movementConfig.standingHeight, solidsWithout(sim))) continue;
      player.state = createMovementState(position);
      const o = aimOrigin(player), d = { x: c.x - o.x, y: c.y - o.y, z: c.z - o.z };
      const yaw = Math.atan2(d.x, d.z), pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      player.yaw = yaw; player.pitch = pitch;
      return { prop, yaw, pitch, position };
    }
  }
  throw new Error('No hay un objeto accesible.');
}

describe('Reparto de objetos', () => {
  it('es repetible y cambia con la semilla', () => {
    const simple = (seed: number) => layoutProps(seed).map(p => `${p.prop}:${p.position.x}:${p.position.z}`).join();
    const first = simple(1234);
    for (let seed = 1; seed < 20; seed++) layoutProps(seed);
    expect(simple(1234)).toBe(first);
    expect(simple(1235)).not.toBe(first);
  });

  it('deja libres las apariciones y se puede llegar a puertas y apariciones en 25 partidas', () => {
    const map = maps['office-tower-props'], step = 0.1, radius = movementConfig.radius;
    const blockedByLayout: string[] = [];
    for (let n = 0; n <= 25; n++) {
      const sim = new ArenaSimulation('office-tower-props', n * 977 + 1);
      const props = n === 0 ? [] : layoutProps(n * 977 + 1);
      if (n) {
        expect(props.length).toBeGreaterThan(220);
        for (const spawn of map.spawns) expect(canOccupy(spawn, movementConfig.standingHeight, sim.environment.solids(0))).toBe(true);
      }
      for (let floor = 0; floor < 6; floor++) {
        const y = floor * 3.6;
        const boxes = [...map.solids, ...props.map(p => p.box)].filter(b => b.max.y > y + 0.36 && b.min.y < y + 1.7);
        const blocked = new Set<number>();
        const key = (i: number, k: number) => (i + 500) * 1000 + (k + 500);
        for (const b of boxes) for (let i = Math.floor((b.min.x - radius) / step); i <= Math.ceil((b.max.x + radius) / step); i++)
          for (let k = Math.floor((b.min.z - radius) / step); k <= Math.ceil((b.max.z + radius) / step); k++)
            if (i * step > b.min.x - radius && i * step < b.max.x + radius && k * step > b.min.z - radius && k * step < b.max.z + radius) blocked.add(key(i, k));
        const start: [number, number] = [82, 0], seen = new Set([key(...start)]), queue = [start];
        while (queue.length) {
          const [i, k] = queue.pop()!;
          for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]] as [number, number][]) {
            if (Math.abs(a) > 150 || Math.abs(b) > 100 || seen.has(key(a, b)) || blocked.has(key(a, b))) continue;
            seen.add(key(a, b)); queue.push([a, b]);
          }
        }
        const goals = [
          ...towerData.apariciones.filter(s => s.piso === floor).map(s => [sourcePoint(s.pos), 4] as const),
          ...towerData.puertas.filter(p => p.piso === floor).map(p => [sourcePoint(p.centro), 9] as const)
        ];
        goals.forEach(([point, reach], index) => {
          const i = Math.round(point.x / step), k = Math.round(point.z / step);
          let ok = false;
          for (let a = -reach; a <= reach && !ok; a++) for (let b = -reach; b <= reach; b++) if (seen.has(key(i + a, k + b))) { ok = true; break; }
          const label = `${floor}:${index}`;
          // La partida 0 (sin objetos) marca lo que ya era inalcanzable en el edificio.
          if (!ok) { if (n === 0) blockedByLayout.push(label); else expect(blockedByLayout, `semilla ${n}, punto ${label}`).toContain(label); }
        });
      }
    }
    expect(blockedByLayout.length).toBeLessThan(6);
  });
});

describe('Partida de Prop Hunt', () => {
  const setup = () => {
    const sim = new ArenaSimulation('office-tower-props', 77);
    sim.addPlayer('a', 'Ana'); sim.addPlayer('b', 'Bruno');
    return sim;
  };
  const roles = (sim: ArenaSimulation) => {
    const all = [...sim.players.values()];
    return { hunter: all.find(p => p.role === 'hunter')!, hidden: all.find(p => p.role === 'hidden')! };
  };
  const toHiding = (sim: ArenaSimulation) => run(sim, huntConfig.startSeconds + 0.1);
  const toHunting = (sim: ArenaSimulation) => run(sim, huntConfig.hideSeconds + 0.1);

  it('espera dos personas, reparte un cazador y empieza la cacería', () => {
    const solo = new ArenaSimulation('office-tower-props', 5);
    solo.addPlayer('a', 'Ana'); run(solo, 30);
    expect(solo.hunt!.state.phase).toBe('waiting');
    const sim = setup(), before = sim.hunt!.state.seed;
    toHiding(sim);
    expect(sim.hunt!.state.phase).toBe('hiding');
    expect(sim.hunt!.state.seed).not.toBe(before);
    expect([...sim.players.values()].map(p => p.role).sort()).toEqual(['hidden', 'hunter']);
    const { hunter } = roles(sim), x = hunter.state.position.x;
    for (let i = 0; i < 30; i++) send(sim, hunter.id, { moveZ: 1 });
    expect(hunter.state.position.x).toBeCloseTo(x, 3);
    toHunting(sim);
    expect(sim.hunt!.state.phase).toBe('hunting');
  });

  it('permite convertirse en el objeto apuntado, quedarse quieto y volver', () => {
    const sim = new ArenaSimulation('office-tower-props', 5);
    const player = sim.addPlayer('a', 'Ana');
    const { prop, yaw, pitch } = approach(sim, player, p => p.prop === 'bote' || p.prop === 'planta' || p.prop === 'caja');
    send(sim, 'a', { yaw, pitch, transform: true });
    expect(player.disguise?.prop).toBe(prop.prop);
    expect(player.combat.health).toBe(propBody(prop.prop).health);
    send(sim, 'a', { freeze: true });
    const at = { ...player.state.position };
    for (let i = 0; i < 15; i++) send(sim, 'a', { moveZ: 1, turn: 1 });
    expect(player.state.position).toEqual(at);
    expect(player.disguise!.yaw).not.toBeCloseTo(prop.yaw, 2);
    send(sim, 'a', { revert: true });
    expect(player.disguise).toBeNull();
    expect(player.combat.health).toBe(100);
  });

  it('dispararle a un objeto real no quita vida y al encontrar a alguien se vuelve cazador', () => {
    const sim = setup();
    toHiding(sim);
    const { hunter, hidden } = roles(sim);
    const aim = approach(sim, hidden, p => p.prop === 'bote' || p.prop === 'planta' || p.prop === 'caja' || p.prop === 'tambo');
    send(sim, hidden.id, { yaw: aim.yaw, pitch: aim.pitch, transform: true });
    expect(hidden.disguise).toBeTruthy();
    hidden.state = createMovementState({ x: 7, y: 0.001, z: 0 });
    toHunting(sim);
    // disparo a un objeto de verdad
    const real = approach(sim, hunter, p => p.position.x < 0);
    run(sim, 0.5);
    send(sim, hunter.id, { yaw: real.yaw, pitch: real.pitch, fire: true });
    expect(hunter.combat.health).toBe(100);
    expect(hunter.combat.shots).toBe(1);
    // disparos al escondido
    for (let shot = 0; shot < 12 && hidden.combat.alive; shot++) {
      run(sim, 0.3);
      send(sim, hunter.id, {}); // soltar el gatillo
      hunter.state = createMovementState({ x: 8.4, y: 0.001, z: 0 });
      const box = propBox(hidden.disguise!.prop, hidden.state.position, hidden.disguise!.yaw);
      const o = aimOrigin(hunter), c = { y: (box.min.y + box.max.y) / 2 };
      send(sim, hunter.id, { yaw: -Math.PI / 2, pitch: Math.atan2(o.y - c.y, 8.4 - hidden.state.position.x), fire: true });
    }
    expect(hidden.role).toBe('hunter');
    expect(hidden.found).toBe(true);
    expect(hunter.points).toBe(huntConfig.findPoints);
    expect(hunter.combat.eliminations).toBe(1);
    expect(hidden.combat.lastElimination).toMatchObject({ byId: hunter.id, byName: hunter.name, cause: 'shot' });
    expect(hidden.disguise).toBeNull();
    run(sim, 0.1);
    expect(sim.hunt!.state).toMatchObject({ phase: 'ended', winner: 'hunters', lastFound: hidden.name });
    run(sim, huntConfig.endSeconds + 0.1);
    expect(sim.hunt!.state.phase).toBe('hiding');
    expect(sim.hunt!.state.round).toBe(2);
    expect(hidden.combat.lastElimination).toBeNull();
  });

  it('deja hasta 3 clones, que estorban y se deshacen de un disparo sin dar puntos', () => {
    const sim = setup();
    toHiding(sim);
    const { hunter, hidden } = roles(sim);
    const aim = approach(sim, hidden, p => p.prop === 'bote' || p.prop === 'planta' || p.prop === 'caja' || p.prop === 'tambo');
    send(sim, hidden.id, { yaw: aim.yaw, pitch: aim.pitch, transform: true });
    const half = propBox(hidden.disguise!.prop, { x: 0, y: 0, z: 0 }, hidden.disguise!.yaw).max.x;
    // Sin moverse no se encima uno sobre otro; separándose salen tres y ni uno más.
    const places = [7, 4, 1, -2].map(x => ({ x, y: 0.001, z: 0 }));
    for (const [i, place] of places.entries()) {
      hidden.state = createMovementState(place);
      send(sim, hidden.id, { clone: true }); send(sim, hidden.id, {});
      send(sim, hidden.id, { clone: true }); send(sim, hidden.id, {});
      expect(sim.hunt!.state.clones).toHaveLength(Math.min(i + 1, huntConfig.maxClones));
    }
    expect(hidden.clonesUsed).toBe(huntConfig.maxClones);
    // Quien lo dejó puede salir de encima; después ya no lo atraviesa.
    hidden.state = createMovementState({ x: 7, y: 0.001, z: 0 });
    for (let i = 0; i < 40; i++) send(sim, hidden.id, { yaw: Math.PI / 2, moveZ: 1 });
    expect(hidden.state.position.x).toBeGreaterThan(7 + half);
    for (let i = 0; i < 40; i++) send(sim, hidden.id, { yaw: -Math.PI / 2, moveZ: 1 });
    expect(hidden.state.position.x).toBeGreaterThan(7 + half);
    hidden.state = createMovementState({ x: -6, y: 0.001, z: 0 });
    toHunting(sim);
    run(sim, 0.5);
    hunter.state = createMovementState({ x: 8.6, y: 0.001, z: 0 });
    const clone = sim.hunt!.state.clones[0]!, box = propBox(clone.prop, clone.position, clone.yaw), o = aimOrigin(hunter);
    send(sim, hunter.id, { yaw: -Math.PI / 2, pitch: Math.atan2(o.y - (box.min.y + box.max.y) / 2, 8.6 - clone.position.x), fire: true });
    expect(sim.hunt!.state.clones.map(c => c.id)).not.toContain(clone.id);
    expect(sim.hunt!.state.clones).toHaveLength(2);
    expect(hidden.combat.health).toBeGreaterThan(0);
    expect(hunter.points ?? 0).toBe(0);
    expect(hunter.combat.hitTick).toBe(0);
    // Romperlo no devuelve el cupo, y la siguiente ronda empieza limpia.
    expect(hidden.clonesUsed).toBe(huntConfig.maxClones);
    sim.hunt!.startRound(sim.tick, [...sim.players.values()], sim.map.spawns);
    expect(sim.hunt!.state.clones).toEqual([]);
    expect(hidden.clonesUsed).toBe(0);
  });

  it('ganan los escondidos si se acaba el tiempo y avisan con un sonido cada tanto', () => {
    const sim = setup();
    toHiding(sim); toHunting(sim);
    const { hidden } = roles(sim);
    run(sim, huntConfig.noiseSeconds + 0.1);
    expect(hidden.noiseTick).toBeGreaterThan(0);
    run(sim, huntConfig.huntSeconds - huntConfig.noiseSeconds);
    expect(sim.hunt!.state.winner).toBe('hidden');
  }, 30000); // simula varios minutos de partida

  it('los silbidos salen uno tras otro, no todos a la vez', () => {
    const sim = setup();
    for (const id of ['c', 'd', 'e']) sim.addPlayer(id, id);
    toHiding(sim); toHunting(sim);
    run(sim, huntConfig.noiseSeconds + 5);
    const ticks = [...sim.players.values()].filter(p => p.role === 'hidden').sort((a, b) => a.slot - b.slot).map(p => p.noiseTick!);
    expect(ticks.length).toBeGreaterThan(2);
    for (let i = 1; i < ticks.length; i++) expect(ticks[i]! - ticks[i - 1]!).toBe(huntConfig.noiseGapSeconds * hz);
  }, 30000);

  it('disfrazado se mueve más rápido que como godín, y más con Shift', () => {
    const open = createMovementState({ x: 0, y: 0, z: 0 });
    const input = { moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, aim: false };
    const after = (disguised: boolean, sprint: boolean) => {
      let state = open;
      const player = { disguise: disguised ? { prop: layoutProps(1)[0]!.prop, yaw: 0, frozen: false, changes: 0 } : undefined };
      for (let i = 0; i < 60; i++) state = movePlayer(player as never, 'hunting', state, { ...input, sprint } as never, [{ id: 'piso', min: { x: -99, y: -1, z: -99 }, max: { x: 99, y: 0, z: 99 } }] as never, 0);
      return Math.hypot(state.velocity.x, state.velocity.z);
    };
    expect(after(true, false)).toBeCloseTo(huntConfig.propSpeed, 1);
    expect(after(true, true)).toBeCloseTo(huntConfig.propSprintSpeed, 1);
    expect(after(true, false)).toBeGreaterThan(after(false, false));
  });
});
