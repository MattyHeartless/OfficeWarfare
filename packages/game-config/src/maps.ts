import type { Vec3 } from '@office/shared';
import type { BoxCollider } from './index';
import { practiceMap } from './practice-map';
import { towerData } from './office-tower-data';
import { propHuntColliders } from './prop-hunt-data';
import { balnearioData } from './balneario-data';
import { nominaData } from './nomina-data';
import { vecindarioData } from './vecindario-data';
import { obstaculoSolidos } from './nomina-obstaculos';
export { towerData };
export const mapIds = ['corporate-floor-practice', 'office-tower', 'office-tower-props', 'balneario', 'balneario-props', 'nomina', 'vecindario'] as const;
export type MapId = typeof mapIds[number];
/** Distancia preferida a jugadores vivos al aparecer; si no cabe, se usa el punto libre más lejano. */
export const spawnConfig = Object.freeze({ preferredDistance: 6, floorTolerance: 1.8 });
export interface ArenaMap {
  id: MapId; name: string; spawn: Vec3; spawnYaw: number; spawns: readonly Vec3[];
  solids: readonly BoxCollider[]; stepHeight: number;
  water?: readonly WaterVolume[];
}
/** Mapas del edificio de seis pisos: comparten puertas, ascensor y apariciones. */
export const isTower = (id: MapId) => id.startsWith('office-tower');
export const isBalneario = (id: MapId) => id.startsWith('balneario');
/** Vecindario: calles, casas con puertas y un edificio de siete pisos, a cielo abierto (solo Todos contra todos). */
export const isVecindario = (id: MapId) => id === 'vecindario';
/** Puertas de cada mapa: el edificio y el vecindario las tienen (las corredizas son el elevador). */
export const mapDoors = (id: MapId): readonly { nombre: string; piso: number; tipo: string; caja: readonly number[]; centro: readonly number[] }[] => isTower(id) ? towerData.puertas : isVecindario(id) ? vecindarioData.puertas : [];
/** Elevador de cada mapa (null si no tiene). `levels`: altura de los pies en cada parada. */
export interface LiftSpec {
  readonly interior: readonly number[];
  readonly botones: readonly { readonly tipo: string; readonly piso: number; readonly pos: readonly number[]; readonly normal: readonly number[] }[];
  readonly levels: readonly number[];
}
const towerLift: LiftSpec = { interior: towerData.ascensor.interior, botones: towerData.ascensor.botones, levels: towerData.pisos.map((_, i) => i * 3.6) };
const vecindarioLiftData = vecindarioData.ascensor as unknown as { interior: number[]; botones: LiftSpec['botones']; pisos: { y: number }[] };
const vecindarioLift: LiftSpec = { interior: vecindarioLiftData.interior, botones: vecindarioLiftData.botones, levels: vecindarioLiftData.pisos.map(p => p.y) };
export const mapLift = (id: MapId): LiftSpec | null => isTower(id) ? towerLift : isVecindario(id) ? vecindarioLift : null;
/** Cristales que se rompen, en el orden en que el servidor los numera (`mapState.broken`). */
export const mapPanes = (id: MapId): readonly { readonly id: string; readonly box: BoxCollider }[] => isVecindario(id) ? vecindarioPanes : [];
/** «Corre por tu nómina»: campo plano con obstáculos, sin puertas, ascensor, agua ni recogibles. */
export const isPayroll = (id: MapId) => id === 'nomina';
/** Versiones sin muebles para Prop Hunt: los objetos se reparten en cada ronda. */
export const isHuntMap = (id: MapId) => id.endsWith('-props');
/** Mapas de verdad (no la oficina de práctica): apariciones repartidas, recogibles y paisaje. */
export const isArena = (id: MapId) => id !== 'corporate-floor-practice';
export interface WaterVolume { readonly box: BoxCollider; readonly surface: number }
export function sourcePoint(v: readonly number[]): Vec3 { return { x: v[0]!, y: v[1]!, z: -v[2]! }; }
export function sourceBox(v: readonly number[], id: string): BoxCollider {
  return { id, min: { x: v[0]!, y: v[1]!, z: -v[5]! }, max: { x: v[3]!, y: v[4]!, z: -v[2]! } };
}
const vecindarioPanes = vecindarioData.cristales.map(c => ({ id: c.id, box: sourceBox(c.caja, `vecindario-${c.id}`) }));
const balnearioWater: readonly WaterVolume[] = balnearioData.agua.map(a => ({ box: sourceBox(a.caja, a.nombre), surface: a.superficie }));
/** Cuánto se sube sin saltar. En Todos contra todos (edificio y balneario) cubre los estorbos bajos del piso (cajas, botes, bases) para no tropezar con ellos; los escritorios (0.75 m) siguen siendo pared. */
export const arenaStepHeight = 0.5;
const nominaPoint = (v: readonly number[]): Vec3 => ({ x: v[0]!, y: v[1]!, z: v[2]! });
export const maps: Record<MapId, ArenaMap> = {
  nomina: { id: 'nomina', name: 'Corre por tu nómina', spawn: nominaPoint(nominaData.apariciones[0]!), spawnYaw: 0,
    spawns: nominaData.apariciones.map(nominaPoint),
    solids: [...nominaData.colisiones.map((b, i) => ({ id: `nomina-solid-${i}`, min: { x: b[0]!, y: b[1]!, z: b[2]! }, max: { x: b[3]!, y: b[4]!, z: b[5]! } })), ...obstaculoSolidos().map((b, i) => ({ id: `nomina-obstaculo-${i}`, ...b }))], stepHeight: 0.22 },
  vecindario: { id: 'vecindario', name: 'Vecindario Los Godines',
    spawn: sourcePoint(vecindarioData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: vecindarioData.apariciones.map(s => sourcePoint(s.pos)),
    // Los cristales no van aquí: se suman en `mapSolids` mientras no estén rotos.
    solids: [...vecindarioData.colisiones.map((box, i) => sourceBox(box, `vecindario-solid-${i}`))], stepHeight: arenaStepHeight },
  'corporate-floor-practice': { ...practiceMap, stepHeight: 0 },
  'office-tower': { id: 'office-tower', name: 'Edificio Office Warfare',
    spawn: sourcePoint(towerData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: towerData.apariciones.map(s => sourcePoint(s.pos)),
    solids: towerData.colisiones.map((box, i) => sourceBox(box, `tower-solid-${i}`)), stepHeight: arenaStepHeight },
  'office-tower-props': { id: 'office-tower-props', name: 'Prop Hunt · Edificio',
    spawn: sourcePoint(towerData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: towerData.apariciones.map(s => sourcePoint(s.pos)),
    solids: propHuntColliders.map((box, i) => sourceBox(box, `tower-solid-${i}`)), stepHeight: 0.22 },
  balneario: { id: 'balneario', name: 'Balneario Los Godines',
    spawn: sourcePoint(balnearioData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: balnearioData.apariciones.map(s => sourcePoint(s.pos)),
    solids: balnearioData.colisiones.map((box, i) => sourceBox(box, `balneario-solid-${i}`)), stepHeight: arenaStepHeight, water: balnearioWater },
  'balneario-props': { id: 'balneario-props', name: 'Prop Hunt · Balneario',
    spawn: sourcePoint(balnearioData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: balnearioData.apariciones.map(s => sourcePoint(s.pos)),
    solids: balnearioData.colisionesVacio.map((box, i) => sourceBox(box, `balneario-solid-${i}`)), stepHeight: 0.22, water: balnearioWater }
};
export const mapInteractionConfig = { reach: 2.2, buttonReach: 3, doorSeconds: 0.7,
  elevatorPauseSeconds: 0.8, elevatorSecondsPerFloor: 1.5, elevatorBaseSeconds: 0.8, floorHeight: 3.6 } as const;
