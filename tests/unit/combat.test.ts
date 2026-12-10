import { describe, expect, it } from 'vitest';
import { ArenaSimulation, createMovementState, rayBox, stepCombat } from '../../packages/simulation/src/index';
import { neutralInput } from '@office/protocol';
import { combatConfig } from '@office/game-config';
import { practiceMap } from '@office/game-config/practice-map';
function duel() {
  const world = new ArenaSimulation(); const a = world.addPlayer('a', 'Ana'), b = world.addPlayer('b', 'Bruno');
  a.state = createMovementState({ x: 0, y: 0, z: -11 }); b.state = createMovementState({ x: 2, y: 0, z: -11 });
  a.yaw = Math.PI/2; world.tick = 31; a.combat.readyTick = 0; b.combat.readyTick = 0;
  return { world, a, b };
}
function shoot(world: ArenaSimulation, id = 'a', yaw = Math.PI/2) {
  world.step(new Map([[id, { ...neutralInput(world.tick, yaw), fire: true }]]));
  world.step(new Map([[id, neutralInput(world.tick, yaw)]]));
  for (let i=0; i<5; i++) world.step(new Map());
}
describe('Combate autoritativo', () => {
  it('aplica rayos dentro de rango y resuelve paralelos/origen interior', () => {
    const box = { id: 'box', min: { x: 1, y: 0, z: 0 }, max: { x: 2, y: 2, z: 2 } };
    expect(rayBox({ x: 0, y: 1, z: 1 }, { x: 1, y: 0, z: 0 }, box, 10)).toBe(1);
    expect(rayBox({ x: 0, y: 3, z: 1 }, { x: 1, y: 0, z: 0 }, box, 10)).toBeNull();
    expect(rayBox({ x: 1.5, y: 1, z: 1 }, { x: 1, y: 0, z: 0 }, box, 10)).toBe(0);
    expect(rayBox({ x: 0, y: 1, z: 1 }, { x: 1, y: 0, z: 0 }, box, 0.5)).toBeNull();
  });
  it('descuenta una bala por click, confirma impacto y no repite al mantener pulsado o faltar entradas', () => {
    const { world, a, b } = duel();
    for (let i=0;i<30;i++) world.step(new Map([['a', { ...neutralInput(i, Math.PI/2), fire: true }]]));
    expect(a.combat.shots).toBe(1); expect(a.combat.ammo).toBe(11); expect(b.combat.health).toBe(75);
    expect(b.combat.lastDamage).toMatchObject({ amount: 25, origin: { x: 0, z: -11 } });
    world.step(new Map()); world.step(new Map([['a', { ...neutralInput(31, Math.PI/2), fire: true }]])); expect(a.combat.shots).toBe(1);
    expect(a.combat.lastShot?.damage).toBe(25);
  });
  it('limita cadencia aunque se alternen clicks en cada tick', () => {
    const { world, a } = duel();
    for (let i=0;i<30;i++) world.step(new Map([['a', { ...neutralInput(i, 0), fire: i%2===0 }]]));
    expect(a.combat.shots).toBe(5);
  });
  it('las paredes bloquean impactos y gana el objetivo mas cercano', () => {
    const { world, a, b } = duel();
    const c = world.addPlayer('c', 'Celia'); c.state = createMovementState({ x: 4, y: 0, z: -11 }); c.combat.protectedUntilTick=0;
    stepCombat(a, { ...neutralInput(0), fire:true }, [a,b,c], [{id:'wall',min:{x:0.7,y:0,z:-12},max:{x:1,y:3,z:-10}}], 32);
    expect(b.combat.health).toBe(100); expect(a.combat.lastShot?.targetId).toBeNull();
    a.combat.fireHeld=false; a.combat.readyTick=0;
    stepCombat(a, { ...neutralInput(1), fire:true }, [a,b,c], [], 40);
    expect(b.combat.health).toBe(75); expect(c.combat.health).toBe(100);
  });
  it('no dispara al correr, equipar, recargar, morir o estar desconectado', () => {
    for (const kind of ['sprint', 'equip', 'reload', 'dead', 'offline']) {
      const { a,b } = duel();
      if (kind==='equip') a.combat.readyTick=100;
      if (kind==='reload') { a.combat.state='Reloading'; a.combat.readyTick=100; }
      if (kind==='dead') a.combat.alive=false;
      if (kind==='offline') a.connected=false;
      stepCombat(a, {...neutralInput(0),fire:true,sprint:kind==='sprint'}, [a,b], [], 32);
      expect(a.combat.shots).toBe(0);
    }
  });
  it('recarga al terminar el plazo sin crear municion ni reiniciar el plazo con R sostenida', () => {
    const { world, a } = duel(); a.combat.ammo=2; a.combat.reserve=3;
    world.step(new Map([['a',{...neutralInput(1),reload:true}]])); const end=a.combat.readyTick;
    while (world.tick<end-1) world.step(new Map([['a',{...neutralInput(world.tick),reload:true}]]));
    expect(a.combat.ammo).toBe(2); expect(a.combat.reloads).toBe(1);
    world.step(new Map()); expect(a.combat.ammo).toBe(5); expect(a.combat.reserve).toBe(0);
    shoot(world); world.step(new Map([['a',{...neutralInput(200),reload:true}]])); expect(a.combat.reloads).toBe(1);
  });
  it('recarga automáticamente desde cero; cargador lleno no recarga', () => {
    const {world,a}=duel(); world.step(new Map([['a',{...neutralInput(1),reload:true}]])); expect(a.combat.reloads).toBe(0);
    for(let i=0;i<12;i++) shoot(world,'a',0);
    expect(a.combat.ammo).toBe(0); expect(a.combat.state).toBe('Reloading'); shoot(world); expect(a.combat.shots).toBe(12);
    while(a.combat.state==='Reloading') world.step(new Map());
    expect(a.combat.ammo).toBe(12); expect(a.combat.reserve).toBe(48);
  });
  it('elimina una sola vez, inmoviliza, reaparece libre y conserva puntuacion', () => {
    const {world,a,b}=duel(); for(let i=0;i<4;i++) shoot(world);
    expect(b.combat.alive).toBe(false); expect(a.combat.eliminations).toBe(1); expect(b.combat.deaths).toBe(1);
    expect(b.combat.lastElimination).toMatchObject({ byId: a.id, byName: a.name, cause: 'shot' });
    const lastElimination = structuredClone(b.combat.lastElimination);
    const position={...b.state.position}, until=b.combat.respawnTick;
    world.step(new Map([['b',{...neutralInput(world.tick),moveZ:1,fire:true}]])); expect(b.state.position).toEqual(position);
    shoot(world); expect(a.combat.eliminations).toBe(1);
    while(world.tick<until) world.step(new Map());
    expect(b.combat.health).toBe(combatConfig.maxHealth); expect(b.combat.alive).toBe(true); expect(b.combat.deaths).toBe(1);
    expect(b.combat.lastElimination).toEqual(lastElimination);
    expect(b.combat.lastDamage).toBeNull();
    expect(b.combat.protectedUntilTick).toBeGreaterThan(world.tick);
    expect(practiceMap.spawns).toContainEqual(b.state.position);
  });
  it('proteccion temporal no concede dano y disparar la cancela', () => {
    const {world,a,b}=duel(); b.combat.protectedUntilTick=100;
    shoot(world); expect(b.combat.health).toBe(100); expect(a.combat.protectedUntilTick).toBe(0);
    b.combat.readyTick=0; b.combat.fireHeld=false;
    world.step(new Map([['b',{...neutralInput(world.tick),fire:true}]])); expect(b.combat.protectedUntilTick).toBe(0);
  });
  it('dos atacantes no pueden contar dos veces la misma eliminacion', () => {
    const {world,a,b}=duel(); b.combat.health=25;
    const c=world.addPlayer('c','Celia'); c.state=createMovementState({x:4,y:0,z:-11}); c.combat.readyTick=0;
    world.step(new Map([['a',{...neutralInput(0,Math.PI/2),fire:true}],['c',{...neutralInput(0,-Math.PI/2),fire:true}]]));
    expect(b.combat.deaths).toBe(1); expect(a.combat.eliminations+c.combat.eliminations).toBe(1);
  });
  it('cambia de arma con la ranura, conserva la munición de cada una y no cambia recargando', () => {
    const { world, a } = duel();
    world.step(new Map([['a', { ...neutralInput(1, Math.PI/2), fire: true }]]));
    expect(a.combat.ammo).toBe(11);
    for (let i = 0; i < 12; i++) world.step(new Map([['a', { ...neutralInput(2 + i, Math.PI/2), slot: 2 }]]));
    expect(a.combat).toMatchObject({ weapon: 'ow-m4', ammo: 30, reserve: 120 });
    for (let i = 0; i < 40; i++) world.step(new Map([['a', { ...neutralInput(20 + i, Math.PI/2), slot: 2 }]]));
    world.step(new Map([['a', { ...neutralInput(70, Math.PI/2), slot: 2, fire: true }]]));
    expect(a.combat.ammo).toBe(29);
    for (let i = 0; i < 40; i++) world.step(new Map([['a', { ...neutralInput(80 + i, Math.PI/2), slot: 1 }]]));
    expect(a.combat).toMatchObject({ weapon: 'ow-2000', ammo: 11 });
    // Sin entrada no se cambia sola de arma.
    for (let i = 0; i < 5; i++) world.step(new Map());
    expect(a.combat.weapon).toBe('ow-2000');
    world.step(new Map([['a', { ...neutralInput(200, Math.PI/2), reload: true }]]));
    expect(a.combat.state).toBe('Reloading');
    // Cambiar de arma corta la recarga: no entran balas, ni al volver.
    world.step(new Map([['a', { ...neutralInput(201, Math.PI/2), slot: 2 }]]));
    expect(a.combat).toMatchObject({ weapon: 'ow-m4', state: 'Equipping' });
    for (let i = 0; i < 90; i++) world.step(new Map([['a', { ...neutralInput(210 + i, Math.PI/2), slot: 1 }]]));
    expect(a.combat).toMatchObject({ weapon: 'ow-2000', ammo: 11, reserve: 60 });
  });
  it('el rifle dispara en ráfaga mientras se mantiene, con su cadencia, y la pistola no', () => {
    const { world, a } = duel();
    for (let i = 0; i < 12; i++) world.step(new Map([['a', { ...neutralInput(i, Math.PI/2), slot: 2 }]]));
    for (let i = 0; i < 40; i++) world.step(new Map([['a', { ...neutralInput(20 + i, Math.PI/2), slot: 2 }]]));
    const before = a.combat.shots;
    for (let i = 0; i < 30; i++) world.step(new Map([['a', { ...neutralInput(100 + i, Math.PI/2), slot: 2, fire: true }]]));
    expect(a.combat.shots - before).toBe(10);
    expect(a.combat.ammo).toBe(30 - 10);
    expect(world.players.get('b')!.combat.health).toBe(100 - 10 * 20 > 0 ? 100 - 10 * 20 : 0);
  });
});

