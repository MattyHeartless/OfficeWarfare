import { describe, it, expect } from 'vitest';
import { maps, towerData, sourcePoint } from '@office/game-config/maps';
import { ArenaSimulation, createMovementState, canOccupy, stepCombat } from '../../packages/simulation/src/index';
import { movementConfig } from '@office/game-config';
import { neutralInput, inputSchema } from '@office/protocol';
function setup() { const sim=new ArenaSimulation('office-tower'), player=sim.addPlayer('a','Ana'); for(let i=0;i<32;i++)sim.step(new Map()); return {sim,player}; }
function use(sim:ArenaSimulation, x:number,y:number,z:number) {
  const p=sim.players.get('a')!; p.state=createMovementState({x,y,z});
  sim.step(new Map([['a',{...neutralInput(sim.tick),interact:true}]]));
}
function walk(sim:ArenaSimulation,x:number,z:number,max=240) {
  const p=sim.players.get('a')!;
  for(let i=0;i<max;i++) {const dx=x-p.state.position.x,dz=z-p.state.position.z,d=Math.hypot(dx,dz);if(d<0.12)break;sim.step(new Map([['a',{...neutralInput(sim.tick),moveX:dx/d,moveZ:dz/d}]]));}
  expect(Math.hypot(x-p.state.position.x,z-p.state.position.z)).toBeLessThan(0.22);
}
describe('Edificio de seis pisos',()=>{
  it('valida 570 cajas, 24 puertas y cada aparicion a escala real',()=>{
    const map=maps['office-tower'];expect(map.solids).toHaveLength(570);expect(towerData.puertas).toHaveLength(24);
    expect(map.spawns).toHaveLength(24);
    const sim=new ArenaSimulation('office-tower');
    for(const spawn of map.spawns)expect(canOccupy(spawn,movementConfig.standingHeight,sim.environment.solids(0))).toBe(true);
    for(let i=0;i<8;i++)sim.addPlayer(String(i),`Persona ${i}`);
    expect(sim.players.size).toBe(8);
  });
  it('sube las dos ramas de escalera hasta los seis pisos sin saltar',()=>{
    const {sim,player}=setup(); player.state=createMovementState({x:11.25,y:0,z:3.2});
    for(let floor=1;floor<=5;floor++) {
      walk(sim,11.25,8.7); expect(player.state.position.y).toBeCloseTo((floor-1)*3.6+1.8,1);
      walk(sim,13.7,8.7); walk(sim,13.7,2.8); expect(player.state.position.y).toBeCloseTo(floor*3.6,1);
      if(floor<5) walk(sim,11.25,2.8);
    }
  });
  it('solo permite usar puertas cercanas y no cierra sobre un cuerpo',()=>{
    const {sim,player}=setup();
    const door=sim.environment.state.doors[0]!;
    sim.step(new Map([['a',{...neutralInput(sim.tick),interact:true}]]));expect(door.open).toBe(false);
    for(let i=0;i<8;i++)sim.step(new Map());
    use(sim,9.2,0,2.8); expect(door.open).toBe(true);
    for(let i=0;i<30;i++)sim.step(new Map());
    player.state=createMovementState({x:10,y:0,z:2.8});
    sim.step(new Map([['a',{...neutralInput(sim.tick),interact:true}]]));expect(door.open).toBe(true);
    for(let i=0;i<8;i++)sim.step(new Map()); use(sim,9.2,0,2.8);expect(door.open).toBe(false);
  });
  it('cerrar y avanzar en el mismo tick usa ya la caja cerrada',()=>{
    const {sim,player}=setup();use(sim,9.2,0,2.8);
    for(let i=0;i<25;i++)sim.step(new Map());
    player.state={...createMovementState({x:9.5,y:0,z:2.8}),grounded:true,velocity:{x:4.5,y:0,z:0}};
    sim.step(new Map([['a',{...neutralInput(sim.tick),interact:true,moveX:1}]]));
    expect(sim.environment.state.doors[0]!.open).toBe(false);
    expect(canOccupy(player.state.position,1.8,sim.environment.solids(sim.tick))).toBe(true);
    expect(player.state.position.x).toBeLessThanOrEqual(9.580001);
  });
  it('las puertas cerradas bloquean disparos; abiertas permiten el mismo rayo',()=>{
    const {sim,player}=setup(), b=sim.addPlayer('b','Bruno');b.state=createMovementState({x:11,y:0,z:2.8});b.combat.protectedUntilTick=0;
    player.state=createMovementState({x:9,y:0,z:2.8});player.yaw=Math.PI/2;player.pitch=0;player.combat.readyTick=0;
    stepCombat(player,{...neutralInput(0),fire:true},[player,b],sim.environment.solids(sim.tick),sim.tick);
    expect(b.combat.health).toBe(100);
    use(sim,9.2,0,2.8);for(let i=0;i<25;i++)sim.step(new Map());
    player.yaw=Math.PI/2;player.combat.fireHeld=false;player.combat.readyTick=0;
    stepCombat(player,{...neutralInput(1),fire:true},[player,b],sim.environment.solids(sim.tick),sim.tick);
    expect(b.combat.health).toBe(75);
  });
  it('rechaza destinos fuera de rango y pulsaciones remotas de ascensor',()=>{
    const {sim}=setup();expect(inputSchema.safeParse({...neutralInput(0),liftFloor:99}).success).toBe(false);
    sim.step(new Map([['a',{...neutralInput(sim.tick),liftFloor:5}]]));expect(sim.environment.state.lift.queue).toHaveLength(0);
  });
  it('transporta un pasajero a otro piso y abre solo la puerta de destino',()=>{
    const {sim,player}=setup(); use(sim,11,0,0); // E junto al ascensor de PB.
    expect(sim.environment.state.doors[2]!.open).toBe(true);
    for(let i=0;i<25;i++)sim.step(new Map());
    player.state=createMovementState(sourcePoint([13,0,0]));
    sim.step(new Map([['a',{...neutralInput(sim.tick),liftFloor:5}]]));
    for(let i=0;i<350;i++)sim.step(new Map());
    expect(sim.environment.state.lift.floor).toBe(5);expect(player.state.position.y).toBeCloseTo(18,2);
    const elevatorDoors=towerData.puertas.flatMap((d,i)=>d.tipo==='corrediza'?[sim.environment.state.doors[i]!.open]:[]);
    expect(elevatorDoors).toEqual([false,false,false,false,false,true]);
    expect(canOccupy(player.state.position,1.8,sim.environment.solids(sim.tick))).toBe(true);
  });
});
