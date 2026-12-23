import { describe, expect, it } from 'vitest';
import { maps, mapIds, mapDoors, isVecindario, sourceBox, mapPanes } from '../../packages/game-config/src/maps';
import { ffaMaps } from '../../packages/game-config/src/ffa';
import { movementConfig } from '../../packages/game-config/src';
import { vecindarioData } from '../../packages/game-config/src/vecindario-data';
import { ArenaSimulation, canOccupy, createMovementState, stepMovement, heliCamera, lookDirection } from '../../packages/simulation/src';
import { neutralInput } from '@office/protocol';
import { liftSpec } from '../../packages/game-config/src/maps';
import { MapRuntime, mapSolids } from '../../packages/simulation/src/map-runtime';

describe('Vecindario', () => {
  it('está registrado y se puede elegir en Todos contra todos', () => {
    expect(mapIds).toContain('vecindario'); expect(ffaMaps).toContain('vecindario'); expect(isVecindario('vecindario')).toBe(true);
    expect(maps.vecindario.name).toBe('Vecindario Los Godines'); expect(maps.vecindario.stepHeight).toBe(0.5);
  });
  it('trae sus datos completos', () => {
    expect(vecindarioData.colisiones.length).toBe(2476); expect(vecindarioData.puertas.length).toBe(80); expect(vecindarioData.cristales.length).toBe(185); expect(maps.vecindario.spawns.length).toBe(32);
    expect(maps.vecindario.solids.length).toBe(2476);
    expect(mapDoors('vecindario')).toHaveLength(80); expect(mapDoors('balneario')).toHaveLength(0);
  });
  it('las apariciones quedan libres', () => {
    for (const spawn of maps.vecindario.spawns) expect(canOccupy(spawn, movementConfig.standingHeight, maps.vecindario.solids)).toBe(true);
  });
  it('desde una aparición se camina sin atravesar el piso', () => {
    let state = createMovementState(maps.vecindario.spawns[0]!);
    for (let i = 0; i < 120; i++) state = stepMovement(state, { moveX: 0, moveZ: 1, yaw: 0, jump: false, sprint: false, crouch: false, aim: false }, maps.vecindario.solids, maps.vecindario.stepHeight);
    expect(state.position.y).toBeGreaterThan(-0.2);
  });
  it('las puertas cerradas son pared y se abren con la tecla de usar', () => {
    const sim = new ArenaSimulation('vecindario', 7, true);
    const door = vecindarioData.puertas.find(d => d.tipo === 'abatible')!, box = sourceBox(door.caja, 'x');
    const runtime = new MapRuntime('vecindario');
    expect(mapSolids('vecindario', runtime.state, 100).some(s => s.min.x === box.min.x && s.max.z === box.max.z && s.min.y === box.min.y)).toBe(true);
    expect(runtime.state.doors).toHaveLength(80); expect(sim.map.id).toBe('vecindario');
  });
  it('el elevador sube con quien va dentro, hasta el piso pedido, y lo deja en el piso', () => {
    const spec = liftSpec('vecindario')!;
    expect(spec.floors).toBe(7); expect(spec.floorHeight).toBeCloseTo(3.6, 5); expect(spec.baseY).toBeCloseTo(0.12, 5);
    const w = new ArenaSimulation('vecindario'); const a = w.addPlayer('a', 'Ana'); w.tick = 40;
    const [x0, z0, x1, z1] = spec.interior;
    a.state = createMovementState({ x: (x0 + x1) / 2, y: spec.baseY, z: -(z0 + z1) / 2 });
    w.step(new Map([['a', { ...neutralInput(1, 0), liftFloor: 5 }]]));
    for (let i = 0; i < 40; i++) w.step(new Map([['a', neutralInput(2 + i, 0)]]));
    expect(w.environment.state.lift.target).toBe(5); expect(w.environment.state.lift.riders).toContain('a');
    for (let i = 0; i < 400; i++) w.step(new Map([['a', neutralInput(20 + i, 0)]]));
    const lift = w.environment.state.lift;
    expect(lift.target).toBeNull(); expect(lift.floor).toBe(5); expect(lift.y).toBeCloseTo(5 * 3.6, 3);
    expect(a.state.position.y).toBeCloseTo(5 * 3.6 + spec.baseY, 3);
    const door = w.environment.state.doors[vecindarioData.puertas.findIndex(d => d.nombre === 'Ascensor_P6')]!;
    expect(door.open).toBe(true);
  });
  it('se entra desde la calle y se sube a pie por las escaleras hasta el helipuerto', () => {
    // De coordenadas del edificio de oficinas a las del mapa.
    const at = (lx: number, ly: number) => ({ x: 15.5 + lx, z: -24 + ly });
    let state = createMovementState({ ...at(-1.5, 13), y: 0.12 });
    const walk = (lx: number, ly: number) => {
      const goal = at(lx, ly);
      for (let i = 0; i < 600 && Math.hypot(goal.x - state.position.x, goal.z - state.position.z) > 0.15; i++)
        state = stepMovement(state, { moveX: 0, moveZ: 1, yaw: Math.atan2(goal.x - state.position.x, goal.z - state.position.z), jump: false, sprint: false, crouch: false, aim: false }, maps.vecindario.solids, maps.vecindario.stepHeight);
      expect(Math.hypot(goal.x - state.position.x, goal.z - state.position.z), `atorado en ${lx}, ${ly}; va en ${(state.position.x - 15.5).toFixed(2)}, ${(state.position.z + 24).toFixed(2)} a ${state.position.y.toFixed(2)} m`).toBeLessThan(0.2);
    };
    walk(-1.5, 9.1); walk(-2.2, 8.4); walk(-2.2, 5.5); walk(-1.2, 4.5); walk(-1.2, 1); walk(8.5, 1); walk(8.8, 2.8); walk(11.25, 2.8);
    for (let floor = 0; floor < 6; floor++) {
      walk(11.25, 9); walk(13.75, 9); walk(13.75, 2.8);
      expect(state.position.y).toBeCloseTo(0.12 + 3.6 * (floor + 1), 1);
      walk(11.25, 2.8);
    }
    walk(9, 2.8); walk(2.6, 0);
    expect(state.position.y).toBeCloseTo(vecindarioData.helicoptero.y, 1);
  });
  it('un balazo rompe el cristal y deja de estorbar', () => {
    const runtime = new MapRuntime('vecindario'), { box } = mapPanes('vecindario')[0]!;
    const c = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
    const thinX = box.max.x - box.min.x < box.max.z - box.min.z;
    const before = runtime.solids(10).length;
    runtime.shatter(thinX ? { ...c, x: c.x - 3 } : { ...c, z: c.z - 3 }, thinX ? { ...c, x: box.min.x } : { ...c, z: box.min.z });
    expect(runtime.state.broken).toEqual([0]);
    expect(runtime.solids(10).length).toBe(before - 1);
  });
});
describe('Helicóptero del Vecindario', () => {
  const setup = () => {
    const sim = new ArenaSimulation('vecindario'); const a = sim.addPlayer('a', 'Ana'), b = sim.addPlayer('b', 'Beto'); sim.tick = 40;
    const heli = () => sim.environment.state.heli!;
    a.state = createMovementState({ x: heli().x, y: heli().y, z: heli().z + 2.6 });
    sim.environment.state.key!.holder = 'a';
    let n = 0;
    const run = (ticks: number, input: Partial<ReturnType<typeof neutralInput>> = {}) => { for (let i = 0; i < ticks; i++) sim.step(new Map([['a', { ...neutralInput(++n, Math.PI / 2), ...input }]])); };
    return { sim, a, b, heli, run };
  };
  it('te subes con E, enciende, despega, avanza, aterriza y te bajas', () => {
    const { a, heli, run } = setup(), start = { ...heli() };
    run(1, { interact: true }); expect(heli().pilot).toBe('a');
    run(160); expect(heli().rotor).toBe(1); expect(heli().y).toBeCloseTo(start.y, 1);
    run(90, { jump: true }); expect(heli().y).toBeGreaterThan(start.y + 10); expect(heli().landed).toBe(false);
    run(45, { pitch: 0.5 }); expect(heli().x).toBeGreaterThan(start.x + 4);
    expect(Math.hypot(a.state.position.x - heli().x, a.state.position.z - heli().z)).toBeLessThan(6);
    run(600, { moveZ: -1 }); expect(heli().landed).toBe(true); expect(heli().y).toBeGreaterThanOrEqual(0);
    run(1, { interact: true }); expect(heli().pilot).toBeNull();
  });
  it('el morro sigue al ratón con límite; inclinado avanza, tarda en frenar y pierde algo de altura', () => {
    const { heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { moveZ: 1 }); run(150);
    const x = heli().x;
    run(40, { pitch: 0.02 }); expect(heli().pitch).toBe(0); expect(heli().x).toBeCloseTo(x, 1);
    const height = heli().y;
    run(75, { pitch: 1.4 }); expect(heli().pitch).toBeCloseTo(0.75, 2); expect(heli().x).toBeGreaterThan(x + 8); expect(heli().y).toBeLessThan(height);
    const speed = heli().vx;
    run(30); expect(heli().vx).toBeGreaterThan(speed * 0.4); expect(heli().vx).toBeLessThan(speed);
  });
  it('apuntando (clic derecho) la mira se mueve y el aparato sigue como iba', () => {
    const { heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { jump: true }); run(60, { pitch: 0.3 });
    const { yaw, pitch } = heli();
    run(60, { aim: true, yaw: yaw + 1.5, pitch: 1.2 });
    expect(heli().yaw).toBeCloseTo(yaw, 1); expect(heli().pitch).toBeCloseTo(pitch, 5);
  });
  it('las balas salen del cañón y van rectas a lo que marca la mira', () => {
    const { heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { jump: true }); run(150);
    const view = 0.12, yaw = heli().yaw;
    run(3, { fire: true, aim: true, pitch: view });
    const shot = heli().shot!, eye = heliCamera(heli(), yaw, view), look = lookDirection(yaw, view);
    const d = { x: shot.to.x - eye.x, y: shot.to.y - eye.y, z: shot.to.z - eye.z };
    const along = d.x * look.x + d.y * look.y + d.z * look.z;
    // El impacto queda sobre la línea de la mira y por delante del cañón.
    expect(Math.hypot(d.x - look.x * along, d.y - look.y * along, d.z - look.z * along)).toBeLessThan(0.6);
    expect((shot.to.x - shot.from.x) * Math.sin(yaw) + (shot.to.z - shot.from.z) * Math.cos(yaw)).toBeGreaterThan(5);
  });
  it('la cola arranca y frena con inercia', () => {
    const { heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { jump: true });
    const yaw = heli().yaw;
    run(1, { yaw: yaw + 2 }); expect(heli().turn).toBeGreaterThan(0); expect(heli().turn).toBeLessThan(0.2);
    run(120, { yaw: yaw + 2 }); expect(Math.abs(heli().yaw - (yaw + 2))).toBeLessThan(0.1);
  });
  it('se puede saltar en el aire: el aparato se apaga y cae, y la caída hace daño', () => {
    const { a, heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { jump: true });
    const height = heli().y;
    run(1, { interact: true }); expect(heli().pilot).toBeNull(); expect(a.state.position.y).toBeGreaterThan(height - 2);
    run(300); expect(heli().rotor).toBe(0); expect(heli().y).toBeLessThan(height - 5); expect(heli().landed).toBe(true);
    expect(a.combat.deaths + (100 - a.combat.health)).toBeGreaterThan(0);
    expect(heli().wreck).toBeGreaterThan(0);
    run(600); expect(heli().wreck).toBe(0); expect(heli().y).toBeCloseTo(vecindarioData.helicoptero.y, 1);
  });
  it('al estrellarse daña a quien está cerca; un aterrizaje normal no explota', () => {
    const { sim, b, heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { jump: true }); run(200, { crouch: true }); expect(heli().landed).toBe(true); expect(heli().wreck).toBe(0);
    run(90, { jump: true }); run(1, { interact: true });
    for (let i = 0; i < 200 && !heli().wreck; i++) { b.state = createMovementState({ x: heli().x + 5, y: heli().y, z: heli().z }); b.combat.protectedUntilTick = 0; run(1); }
    expect(sim.environment.state.heli!.wreck).toBeGreaterThan(0);
    expect(b.combat.health + b.combat.armor).toBeLessThan(100);
  });
  it('las metralletas dañan a quien está enfrente', () => {
    const { sim, b, heli, run } = setup();
    run(1, { interact: true }); run(160);
    b.state = createMovementState({ x: heli().x + 12, y: heli().y, z: heli().z }); b.combat.protectedUntilTick = 0;
    // La cámara se mueve con la inclinación: se ajusta unas veces hasta que la mira queda sobre Beto.
    let pitch = 0;
    for (let i = 0; i < 20; i++) { const eye = heliCamera(heli(), Math.PI / 2, pitch); pitch = Math.atan2(eye.y - (b.state.position.y + 1), Math.hypot(b.state.position.x - eye.x, b.state.position.z - eye.z)); }
    for (let i = 0; i < 6; i++) sim.step(new Map([['a', { ...neutralInput(500 + i, Math.PI / 2), pitch, fire: true }]]));
    expect(b.combat.health + b.combat.armor).toBeLessThan(100);
  });
  it('aguanta muchos balazos y, sin blindaje, se derriba', () => {
    const { sim, b, heli } = setup(), h = () => heli();
    b.state = createMovementState({ x: h().x, y: h().y, z: h().z + 6 });
    let n = 0;
    const shoot = () => { b.combat.ammo = 10; sim.step(new Map([['b', { ...neutralInput(++n, Math.PI), fire: n % 2 === 0 }]])); };
    for (let i = 0; i < 40; i++) shoot();
    expect(h().health).toBeLessThan(2500); expect(h().health).toBeGreaterThan(2000); expect(h().wreck).toBe(0);
    h().health = 20;
    for (let i = 0; i < 40 && !h().wreck; i++) shoot();
    expect(h().health).toBe(0); expect(h().wreck).toBeGreaterThan(0);
  });
  it('derribado en el aire, cae, explota y mata a quien siga dentro', () => {
    const { sim, a, heli, run } = setup();
    run(1, { interact: true }); run(160); run(90, { jump: true });
    sim.environment.vehicle('b', sim.tick)!.damage(5000);
    run(300, { jump: true });
    expect(heli().wreck).toBeGreaterThan(0); expect(a.combat.deaths).toBe(1); expect(a.combat.lastElimination?.byId).toBe('b');
  });
});
