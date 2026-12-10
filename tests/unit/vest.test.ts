import { expect, it } from 'vitest';
import { ArenaSimulation, applyDamage } from '../../packages/simulation/src/index';
import { neutralInput } from '../../packages/protocol/src/index';
import { vestConfig } from '../../packages/game-config/src/index';

const player = () => { const sim = new ArenaSimulation('corporate-floor-practice', 1); return { sim, p: sim.addPlayer('a', 'A') }; };

it('el daño se come primero el chaleco y después la vida', () => {
  const { p } = player(); p.combat.armor = 50;
  expect(applyDamage(p, 30, 1, { x: 0, y: 0, z: 0 })).toBe(30);
  expect([p.combat.armor, p.combat.health]).toEqual([20, 100]);
  expect(applyDamage(p, 50, 2, { x: 0, y: 0, z: 0 })).toBe(50);
  expect([p.combat.armor, p.combat.health]).toEqual([0, 70]);
});
it('el daño nunca pasa de lo que queda entre armadura y vida', () => {
  const { p } = player(); p.combat.armor = 10; p.combat.health = 5;
  expect(applyDamage(p, 999, 1, { x: 0, y: 0, z: 0 })).toBe(15);
  expect([p.combat.armor, p.combat.health]).toEqual([0, 0]);
});
it('al pasar sobre un chaleco se recoge, desaparece y reaparece a los 30 s', () => {
  const { sim, p } = player();
  const spot = sim.vests.positions[sim.vests.list().findIndex(Boolean)]!;
  p.state.position = { ...p.state.position, x: spot.x, y: spot.y, z: spot.z };
  sim.step(new Map());
  expect(p.combat.armor).toBe(vestConfig.armor);
  expect(sim.vests.list().filter(Boolean)).toHaveLength(1);
  // Con la armadura llena no gasta otro; al perderla y pasar de nuevo, sigue sin estar hasta que reaparezca.
  p.combat.armor = 0; sim.step(new Map()); expect(p.combat.armor).toBe(0);
  p.state.position = { ...p.state.position, x: spot.x + 5 };
  for (let i = 0; i < vestConfig.respawnSeconds * 30; i++) sim.step(new Map());
  expect(sim.vests.list().filter(Boolean)).toHaveLength(2);
});
it('en Prop Hunt no hay chalecos', () => {
  expect(new ArenaSimulation('office-tower-props', 1).vests.positions).toHaveLength(0);
  const tower = new ArenaSimulation('office-tower', 1);
  expect(tower.vests.positions).toHaveLength(6); expect(tower.jugs.list().filter(Boolean)).toHaveLength(3); expect(tower.vests.list().filter(Boolean)).toHaveLength(4);
  expect(tower.mugs.list().filter(Boolean)).toHaveLength(3); expect(tower.medkits.list().filter(Boolean)).toHaveLength(3);
});

import { regenerate } from '../../packages/simulation/src/index';
it('a los 8 s sin daño la vida se cura de a poco y el chaleco no', () => {
  const { p } = player(); p.combat.armor = 0; p.combat.health = 40; p.combat.lastDamage = { tick: 100, origin: { x: 0, y: 0, z: 0 }, amount: 10 };
  for (let t = 101; t < 100 + 8 * 30; t++) regenerate(p, t);
  expect(p.combat.health).toBe(40);
  for (let t = 100 + 8 * 30; t < 100 + 8 * 30 + 60; t++) regenerate(p, t);
  expect(p.combat.health).toBe(50);
  expect(p.combat.armor).toBe(0);
});

import { grenadeConfig } from '../../packages/game-config/src/index';
it('la taza pegada mata sin chaleco, con chaleco se sobrevive, y el daño baja con la distancia', () => {
  const damageAt = (distance: number) => Math.round(grenadeConfig.minDamage + (grenadeConfig.maxDamage - grenadeConfig.minDamage) * (1 - distance / grenadeConfig.blastRadius));
  expect(damageAt(0)).toBeGreaterThanOrEqual(100);
  const { p } = player(); p.combat.armor = 50; applyDamage(p, damageAt(0), 1, { x: 0, y: 0, z: 0 });
  expect(p.combat.health).toBeGreaterThan(0);
  expect(damageAt(1)).toBeGreaterThan(damageAt(3)); expect(damageAt(3)).toBeGreaterThan(damageAt(grenadeConfig.blastRadius));
});

it('las tazas: se gasta 1 al lanzar, se recarga 1 cada 20 s con tope de 4, y el recogible suma 1', () => {
  const { sim, p } = player();
  expect(p.combat.mugs).toBe(1);
  for (let i = 0; i < 20 * 30 + 2; i++) sim.step(new Map([['a', { ...neutralInput(i, 0, 0) }]]));
  expect(p.combat.mugs).toBe(2);
  for (let i = 0; i < 100 * 30; i++) sim.step(new Map());
  expect(p.combat.mugs).toBe(4);
  const spot = sim.mugs.positions[sim.mugs.list().findIndex(Boolean)]!;
  p.combat.mugs = 2; p.state.position = { ...p.state.position, x: spot.x, y: spot.y, z: spot.z }; sim.step(new Map());
  expect(p.combat.mugs).toBe(3);
});
it('el botiquín cura 50 y no se gasta si ya tienes la vida llena', () => {
  const { sim, p } = player();
  const spot = sim.medkits.positions[sim.medkits.list().findIndex(Boolean)]!;
  p.state.position = { ...p.state.position, x: spot.x, y: spot.y, z: spot.z }; sim.step(new Map());
  expect(sim.medkits.list().filter(Boolean)).toHaveLength(2);
  p.combat.health = 30; sim.step(new Map());
  expect(sim.medkits.list().filter(Boolean)).toHaveLength(1);
  expect(p.combat.health).toBe(80);
});

it('el garrafón se recoge del piso, se lanza con H y moja sin hacer daño', () => {
  const { sim, p } = player();
  const spot = sim.jugs.positions[0]!;
  p.state.position = { ...p.state.position, x: spot.x, y: spot.y, z: spot.z }; sim.step(new Map());
  expect(p.combat.jugs).toBe(1);
  sim.step(new Map([['a', { ...neutralInput(1, 0, 1.55), jug: true }]]));
  expect(p.combat.held).toBe('jug');
  sim.step(new Map([['a', { ...neutralInput(2, 0, 1.55), fire: true }]]));
  expect(p.combat.jugs).toBe(0);
  for (let i = 0; i < 4 * 30; i++) sim.step(new Map([['a', neutralInput(i + 2, 0, 1.55)]]));
  expect(p.combat.wet?.strength ?? 0).toBeGreaterThan(0);
  expect(p.combat.health).toBe(100);
});

it('el teclado pega de cerca un instante después, gasta teclas y sin teclas pega a la mitad', () => {
  const sim = new ArenaSimulation('corporate-floor-practice', 1);
  const a = sim.addPlayer('a', 'A'), b = sim.addPlayer('b', 'B');
  a.state.position = { x: 0, y: 0, z: 0 }; b.state.position = { x: 0, y: 0, z: 1.2 }; a.yaw = 0; b.combat.protectedUntilTick = 0;
  let seq = 0;
  const run = (ticks: number, fire: boolean) => { for (let i = 0; i < ticks; i++) sim.step(new Map([['a', { ...neutralInput(seq++, 0, 0), slot: 6, fire }]])); };
  run(20, false); expect(a.combat.weapon).toBe('ow-teclado');
  b.combat.protectedUntilTick = 0;
  run(1, true); expect(b.combat.health).toBe(100);
  run(10, false); expect(b.combat.health).toBe(55); expect(a.combat.ammo).toBe(104 - 18);
  a.combat.ammo = 0; run(20, false); run(1, true); run(10, false);
  expect(b.combat.health).toBe(55 - 22);
});
