import { it,expect } from 'vitest';
import { burstTime, shotMix } from '../../apps/client/src/game/combat-audio';
import { readFileSync } from 'node:fs';
import { weaponSlots } from '../../packages/game-config/src/index';
import { weaponAssets } from '../../packages/game-config/src/weapon-assets';
it('atenua disparos en tres dimensiones y los distribuye segun la vista',()=>{
  const origin={x:0,y:0,z:0};
  expect(shotMix({x:2,y:0,z:0},origin,0,true,2,40)).toEqual({gain:1,pan:0});
  const right=shotMix({x:5,y:0,z:0},origin,0,false,2,40);
  expect(right.pan).toBe(1);expect(right.gain).toBeGreaterThan(0);expect(right.gain).toBeLessThan(1);
  expect(shotMix({x:5,y:0,z:0},origin,Math.PI,false,2,40).pan).toBeCloseTo(-1);
  expect(shotMix({x:5,y:18,z:0},origin,0,false,2,40).gain).toBeLessThan(right.gain);
  expect(shotMix({x:0,y:40,z:0},origin,0,false,2,40).gain).toBe(0);
});
const fireFiles=weaponSlots.flatMap((weapon)=>[weaponAssets[weapon].audio.fire].flat().map((file)=>[weapon,file] as const));
for (const [weapon,file] of fireFiles) it(`el sonido de disparo ${file} de ${weapon} tiene señal, duración corta y margen sin clipping`,()=>{
  const bytes=readFileSync(file);
  expect(bytes.toString('ascii',0,4)).toBe('RIFF');expect(bytes.toString('ascii',8,12)).toBe('WAVE');
  const rate=bytes.readUInt32LE(24);
  expect(bytes.readUInt16LE(22)).toBe(1);expect(rate).toBeGreaterThanOrEqual(44100);expect(bytes.readUInt16LE(34)).toBe(16);
  let peak=0,energy=0;for(let i=44;i<bytes.length;i+=2){const value=bytes.readInt16LE(i)/32768;peak=Math.max(peak,Math.abs(value));energy+=value*value;}
  const seconds=(bytes.length-44)/2/rate;
  // El rifle repite este sonido 10 veces por segundo: debe ser corto para no encimarse en un ruido.
  expect(seconds).toBeGreaterThan(0.2);expect(seconds).toBeLessThan(weapon === 'ow-50' || weapon === 'ow-bazooka' ? 3.2 : 0.8);
  expect(peak).toBeLessThan(0.95);expect(Math.sqrt(energy/((bytes.length-44)/2))).toBeGreaterThan(0.03);
});
it('una ráfaga suena pareja aunque los avisos del servidor lleguen disparejos',()=>{
  // Disparos cada 0.1 s; avisos cada 1/15 s con algo de atraso de red.
  const late=[0,0.02,0,0.035,0.01,0,0.03,0.005,0.025,0,0.015,0.03];
  let offset: number|undefined;const times=late.map((extra,i)=>{
    const shot=i*0.1, arrival=Math.ceil(shot*15-1e-6)/15+0.05+extra, plan=burstTime(offset,shot,arrival);offset=plan.offset;
    expect(plan.when).toBeGreaterThanOrEqual(arrival);return plan.when;
  });
  for(let i=2;i<times.length;i++)expect(times[i]!-times[i-1]!).toBeCloseTo(0.1,5);
  // Tras una pausa larga empieza de nuevo cerca de ahora.
  expect(burstTime(offset,30,100).when).toBeCloseTo(100.07);
});
