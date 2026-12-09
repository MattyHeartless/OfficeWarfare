import { it,expect } from 'vitest';
import { shotMix } from '../../apps/client/src/game/combat-audio';
import { readFileSync } from 'node:fs';
it('atenua disparos en tres dimensiones y los distribuye segun la vista',()=>{
  const origin={x:0,y:0,z:0};
  expect(shotMix({x:2,y:0,z:0},origin,0,true,2,40)).toEqual({gain:1,pan:0});
  const right=shotMix({x:5,y:0,z:0},origin,0,false,2,40);
  expect(right.pan).toBe(1);expect(right.gain).toBeGreaterThan(0);expect(right.gain).toBeLessThan(1);
  expect(shotMix({x:5,y:0,z:0},origin,Math.PI,false,2,40).pan).toBeCloseTo(-1);
  expect(shotMix({x:5,y:18,z:0},origin,0,false,2,40).gain).toBeLessThan(right.gain);
  expect(shotMix({x:0,y:40,z:0},origin,0,false,2,40).gain).toBe(0);
});
it('el recurso PCM local tiene senal, duracion corta y margen sin clipping',()=>{
  const bytes=readFileSync('assets/optimized/weapons/ow-2000/fire.wav');
  expect(bytes.toString('ascii',0,4)).toBe('RIFF');expect(bytes.toString('ascii',8,12)).toBe('WAVE');
  expect(bytes.readUInt16LE(22)).toBe(1);expect(bytes.readUInt32LE(24)).toBe(44100);expect(bytes.readUInt16LE(34)).toBe(16);
  let peak=0,energy=0;for(let i=44;i<bytes.length;i+=2){const value=bytes.readInt16LE(i)/32768;peak=Math.max(peak,Math.abs(value));energy+=value*value;}
  expect((bytes.length-44)/2/44100).toBeCloseTo(0.32);expect(peak).toBeLessThan(0.95);expect(Math.sqrt(energy/((bytes.length-44)/2))).toBeGreaterThan(0.03);
});
