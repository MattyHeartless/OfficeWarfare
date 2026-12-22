import type { Vec3 } from '@office/shared';
import type { BoxCollider } from './index';
import { practiceMap } from './practice-map';
import { towerData } from './office-tower-data';
import { propHuntColliders } from './prop-hunt-data';
import { balnearioData } from './balneario-data';
import { nominaData } from './nomina-data';
import { vecindarioData } from './vecindario-data';
import { escritoriosData } from './escritorios-data';
import { obstaculoSolidos } from './nomina-obstaculos';
export { towerData };
export const mapIds = ['corporate-floor-practice', 'office-tower', 'office-tower-props', 'balneario', 'balneario-props', 'nomina', 'vecindario', 'escritorios'] as const;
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
/** Escritorios: las mesas de la oficina a escala gigante (solo Todos contra todos). */
export const isEscritorios = (id: MapId) => id === 'escritorios';
/** Puertas de cada mapa: el edificio y el vecindario las tienen (las corredizas son el elevador). */
export const mapDoors = (id: MapId): readonly { nombre: string; piso: number; tipo: string; caja: readonly number[]; centro: readonly number[] }[] => isTower(id) ? towerData.puertas : isVecindario(id) ? vecindarioData.puertas : [];
/** Dónde descansa el helicóptero de cada mapa (null si no tiene). */
export const heliSpawn = (id: MapId): { x: number; y: number; z: number; yaw: number } | null => isVecindario(id) ? vecindarioData.helicoptero : null;
/** Cristales que se rompen, en el orden en que el servidor los numera (`mapState.broken`). */
export const mapPanes = (id: MapId): readonly { readonly id: string; readonly box: BoxCollider }[] => isVecindario(id) ? vecindarioPanes : [];
/** «Corre por tu nómina»: campo plano con obstáculos, sin puertas, ascensor, agua ni recogibles. */
export const isPayroll = (id: MapId) => id === 'nomina';
/** Versiones sin muebles para Prop Hunt: los objetos se reparten en cada ronda. */
export const isHuntMap = (id: MapId) => id.endsWith('-props');
/** Mapas de verdad (no la oficina de práctica): apariciones repartidas, recogibles y paisaje. */
export const isArena = (id: MapId) => id !== 'corporate-floor-practice';
export interface WaterVolume { readonly box: BoxCollider; readonly surface: number }
/** Elevador de un mapa: la cabina, sus botones, cuántos pisos tiene y cuánto miden entre sí. El edificio y el Vecindario tienen uno cada uno. */
export interface LiftSpec { readonly interior: readonly [number, number, number, number]; readonly botones: readonly { tipo: string; piso: number; pos: readonly number[]; normal: readonly number[] }[]; readonly floors: number; readonly floorHeight: number;
  /** Altura del piso de la planta baja (la cabina se mueve a partir de ahí: quien va dentro pisa `baseY + altura`). */ readonly baseY: number;
  /** Si el piso de la cabina cuenta como suelo cuando está parada (el Vecindario no tiene losa en el hueco; el edificio sí). */ readonly cabinFloor: boolean }
export function liftSpec(id: MapId): LiftSpec | null {
  if (isTower(id)) return { interior: towerData.ascensor.interior as unknown as LiftSpec['interior'], botones: towerData.ascensor.botones, floors: 6, floorHeight: 3.6, baseY: 0, cabinFloor: false };
  if (isVecindario(id)) {
    const a = vecindarioData.ascensor as unknown as { interior: LiftSpec['interior']; botones: LiftSpec['botones']; pisos: { y: number }[] };
    return { interior: a.interior, botones: a.botones, floors: a.pisos.length, floorHeight: (a.pisos[a.pisos.length - 1]!.y - a.pisos[0]!.y) / (a.pisos.length - 1), baseY: a.pisos[0]!.y, cabinFloor: true };
  }
  return null;
}
export function sourcePoint(v: readonly number[]): Vec3 { return { x: v[0]!, y: v[1]!, z: -v[2]! }; }
export function sourceBox(v: readonly number[], id: string): BoxCollider {
  return { id, min: { x: v[0]!, y: v[1]!, z: -v[5]! }, max: { x: v[3]!, y: v[4]!, z: -v[2]! } };
}
/**
 * Cajas que frenan a las personas pero no a las balas porque lo que se ve es casi puro hueco: cercas y barandales
 * del Vecindario y del balneario, y las sombrillas (su caja es un cubo y solo hay un palo y una lona).
 */
function openToShots(box: BoxCollider): BoxCollider {
  const x = box.max.x - box.min.x, y = box.max.y - box.min.y, z = box.max.z - box.min.z;
  const thin = Math.min(x, z) <= 0.121 || Math.min(x, z) <= 0.155 && y > 5, long = Math.max(x, z) >= 1.4;
  const fence = thin && long && (Math.abs(y - 1) < 0.01 || y >= 3);
  const parasol = x > 1.9 && x < 2.2 && z > 1.9 && z < 2.2 && y > 2.2 && y < 2.4;
  return fence || parasol ? { ...box, shootThrough: true } : box;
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
    solids: vecindarioData.colisiones.map((box, i) => openToShots(sourceBox(box, `vecindario-solid-${i}`))), stepHeight: arenaStepHeight },
  escritorios: { id: 'escritorios', name: 'Escritorios de la oficina',
    spawn: { x: -33, y: 0, z: 0 }, spawnYaw: Math.PI / 2,
    spawns: escritoriosData.apariciones.map(s => sourcePoint(s.pos)),
    // Los límites de las orillas son invisibles: detienen a las personas, no a las balas.
    solids: [...escritoriosData.colisiones.map((box, i) => sourceBox(box, `escritorios-solid-${i}`)),
      ...escritoriosData.limites.map((box, i) => ({ ...sourceBox(box, `escritorios-limit-${i}`), shootThrough: true }))], stepHeight: arenaStepHeight },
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
    solids: balnearioData.colisiones.map((box, i) => openToShots(sourceBox(box, `balneario-solid-${i}`))), stepHeight: arenaStepHeight, water: balnearioWater },
  'balneario-props': { id: 'balneario-props', name: 'Prop Hunt · Balneario',
    spawn: sourcePoint(balnearioData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: balnearioData.apariciones.map(s => sourcePoint(s.pos)),
    solids: balnearioData.colisionesVacio.map((box, i) => sourceBox(box, `balneario-solid-${i}`)), stepHeight: 0.22, water: balnearioWater }
};
export const mapInteractionConfig = { reach: 2.2, buttonReach: 3, doorSeconds: 0.7,
  elevatorPauseSeconds: 0.8, elevatorSecondsPerFloor: 1.5, elevatorBaseSeconds: 0.8, floorHeight: 3.6 } as const;
