import { describe, expect, it } from 'vitest';
import { ArenaSimulation, canOccupy, playerCollider, createMovementState, stepMovement } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import type { ArenaSnapshot, ArenaPlayer } from '@office/protocol';
import { networkConfig, roomConfig, movementConfig } from '@office/game-config';
import { practiceMap } from '@office/game-config/practice-map';
import { InputGate } from '../../apps/game-server/src/input-gate';
import { MovementPredictor } from '../../apps/client/src/network/predictor';
import { SnapshotBuffer } from '../../apps/client/src/network/snapshot-buffer';
describe('Frontera y mundo autoritativo', () => {
  it('rechaza campos de autoridad, duplicados y entradas fuera de orden', () => {
    const gate = new InputGate();
    expect(gate.receive({ ...neutralInput(0), position: { x: 100, y: 0, z: 0 } }, 0)).toBe('invalid');
    expect(gate.receive(neutralInput(5), 1)).toBe('accepted');
    expect(gate.receive(neutralInput(5), 2)).toBe('duplicate');
    expect(gate.receive(neutralInput(4), 3)).toBe('duplicate'); expect(gate.size).toBe(1);
  });
  it('acota la cola y la frecuencia sin simular pasos extra', () => {
    const gate = new InputGate();
    for (let i = 0; i < 60; i++) gate.receive(neutralInput(i), 0);
    expect(gate.size).toBe(roomConfig.maxInputQueue);
    expect(gate.receive(neutralInput(60), 1)).toBe('rate-limited');
    expect(gate.receive(neutralInput(61), 1001)).toBe('accepted');
    expect(gate.next()?.sequence).toBe(53);
  });
  it('ubica ocho personas sin superposición y rechaza una novena', () => {
    const world = new ArenaSimulation();
    for (let i = 0; i < 8; i++) world.addPlayer(String(i), `Persona ${i}`);
    for (const player of world.players.values()) {
      const solids = [...practiceMap.solids, ...[...world.players.values()].filter((p) => p.id !== player.id).map(playerCollider)];
      expect(canOccupy(player.state.position, movementConfig.standingHeight, solids)).toBe(true);
    }
    expect(() => world.addPlayer('9', 'Extra')).toThrow();
  });
  it('los jugadores se bloquean entre sí y no comparten estado entre salas', () => {
    const world = new ArenaSimulation(), other = new ArenaSimulation(); world.addPlayer('a', 'Ana'); world.addPlayer('b', 'Bruno'); other.addPlayer('c', 'Celia');
    for (let tick = 0; tick < 90; tick++) world.step(new Map([['a', { ...neutralInput(tick), moveX: 1 }], ['b', { ...neutralInput(tick), moveX: -1 }]]));
    const a = world.players.get('a')!, b = world.players.get('b')!;
    expect(Math.abs(a.state.position.x - b.state.position.x)).toBeGreaterThanOrEqual(movementConfig.radius * 2 - 0.00001);
    expect(other.tick).toBe(0); expect(other.players.get('c')?.state.position).toEqual(practiceMap.spawn);
  });
  it('libera plaza al salir y conserva identidad al reconectar', () => {
    const world = new ArenaSimulation(); const initial = world.addPlayer('a', 'Ana');
    world.setConnected('a', false, 9); world.setConnected('a', true);
    expect(world.players.get('a')).toBe(initial); expect(initial.lastProcessedSequence).toBe(9);
    world.removePlayer('a'); expect(world.addPlayer('b', 'Bruno').slot).toBe(initial.slot);
  });
  it('no aparece sobre alguien que se movió a otro punto de entrada', () => {
    const world = new ArenaSimulation(); const a = world.addPlayer('a', 'Ana');
    a.state = createMovementState(practiceMap.spawns[1]!);
    const b = world.addPlayer('b', 'Bruno');
    expect(canOccupy(b.state.position, movementConfig.standingHeight, [playerCollider(a)])).toBe(true);
  });
});
describe('Predicción e interpolación', () => {
  it('resta confirmadas y repite las restantes sobre el estado oficial', () => {
    const base = createMovementState(practiceMap.spawn), predictor = new MovementPredictor(base);
    const inputs = [0, 1, 2].map((sequence) => ({ ...neutralInput(sequence), moveZ: 1 }));
    for (const input of inputs) predictor.predict(input, practiceMap.solids);
    const confirmed = stepMovement(base, inputs[0]!, practiceMap.solids);
    predictor.reconcile(confirmed, 0, practiceMap.solids);
    expect(predictor.pendingCount).toBe(2);
    expect(predictor.state).toEqual(inputs.slice(1).reduce((state, input) => stepMovement(state, input, practiceMap.solids), confirmed));
    predictor.reset(base, 100); expect(predictor.pendingCount).toBe(0); expect(predictor.nextSequence).toBe(101);
  });
  it('no permite crecimiento infinito si se pierden confirmaciones', () => {
    const predictor = new MovementPredictor(createMovementState(practiceMap.spawn));
    for (let i = 0; i < 300; i++) predictor.predict(neutralInput(i), practiceMap.solids);
    expect(predictor.pendingCount).toBe(networkConfig.maxPendingInputs);
  });
  it('interpola entre estados y casi no adivina tras perder conexión', () => {
    const world = new ArenaSimulation(); const player = world.addPlayer('a', 'Ana');
    const snapshot = (tick: number, x: number): ArenaSnapshot => ({ version: networkConfig.protocolVersion, tick, mapId: 'corporate-floor-practice', mapState: new ArenaSimulation().environment.state, metrics: { simulationMs: 0, tickRate: 30, rejectedInputs: 0 }, players: [{ ...structuredClone(player), state: { ...player.state, position: { x, y: 0, z: 0 } } }] });
    const buffer = new SnapshotBuffer(); buffer.push(snapshot(0, 0), 0); buffer.push(snapshot(6, 6), 200);
    expect(buffer.sample(200)[0]?.state.position.x).toBeCloseTo(3);
    buffer.push(snapshot(2, 100), 250); expect(buffer.sample(250)[0]?.state.position.x).toBeCloseTo(4.5);
    expect(buffer.sample(10000)[0]?.state.position.x).toBe(6);
    buffer.clear(); expect(buffer.sample(10001)).toEqual([]);
  });
  it('sigue el camino un instante si falta un envío y luego se detiene', () => {
    const world = new ArenaSimulation(); const player = world.addPlayer('a', 'Ana');
    const make = (tick: number, x: number): ArenaSnapshot => ({ version: networkConfig.protocolVersion, tick, mapId: 'corporate-floor-practice', mapState: world.environment.state, metrics: { simulationMs: 0, tickRate: 30, rejectedInputs: 0 }, players: [{ ...structuredClone(player), state: { ...player.state, position: { x, y: 0, z: 0 } } }] });
    const buffer = new SnapshotBuffer(); buffer.push(make(0, 0), 0); buffer.push(make(2, 0.4), 2000 / 30);
    // 0.2 m por paso. A los 200 ms se dibuja el paso 3: uno más allá de lo recibido.
    expect(buffer.sample(200)[0]?.state.position.x).toBeCloseTo(0.6);
    expect(buffer.sample(5000)[0]?.state.position.x).toBeCloseTo(1);
    buffer.push(make(4, 90), 5000);
    expect(buffer.sample(20000)[0]?.state.position.x).toBe(90);
  });
  it('agranda el colchón solo cuando los envíos llegan a tirones', () => {
    const world = new ArenaSimulation(); const player = world.addPlayer('a', 'Ana');
    const make = (tick: number): ArenaSnapshot => ({ version: networkConfig.protocolVersion, tick, mapId: 'corporate-floor-practice', mapState: world.environment.state, metrics: { simulationMs: 0, tickRate: 30, rejectedInputs: 0 }, players: [structuredClone(player)] });
    const run = (late: (i: number) => number) => {
      const buffer = new SnapshotBuffer();
      for (let i = 0; i < 90; i++) { const at = i * 2000 / 30 + late(i); buffer.push(make(i * 2), at); buffer.sample(at); }
      return buffer.delayMs;
    };
    expect(run(() => 0)).toBeCloseTo(networkConfig.interpolationMs);
    expect(run((i) => i % 6 === 0 ? 60 : 0)).toBeGreaterThan(125);
    expect(run((i) => i % 6 === 0 ? 900 : 0)).toBeLessThanOrEqual(networkConfig.maxInterpolationMs + 0.001);
  });
  it('interpola el giro por el camino corto al cruzar π', () => {
    const world = new ArenaSimulation(); const player = world.addPlayer('a', 'Ana');
    const make = (tick: number, yaw: number): ArenaSnapshot => ({ version: networkConfig.protocolVersion, tick, mapId: 'corporate-floor-practice', mapState: new ArenaSimulation().environment.state, metrics: { simulationMs: 0, tickRate: 30, rejectedInputs: 0 }, players: [{ ...player, yaw } as ArenaPlayer] });
    const buffer = new SnapshotBuffer(); buffer.push(make(0, 3), 0); buffer.push(make(6, -3), 200);
    expect(Math.abs(buffer.sample(200)[0]?.yaw ?? 0)).toBeCloseTo(Math.PI);
  });
});
