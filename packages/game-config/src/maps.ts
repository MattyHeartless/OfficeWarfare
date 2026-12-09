import type { Vec3 } from '@office/shared';
import type { BoxCollider } from './index';
import { practiceMap } from './practice-map';
import { towerData } from './office-tower-data';
import { propHuntColliders } from './prop-hunt-data';
export { towerData };
export const mapIds = ['corporate-floor-practice', 'office-tower', 'office-tower-props'] as const;
export type MapId = typeof mapIds[number];
/** Distancia preferida a jugadores vivos al aparecer; si no cabe, se usa el punto libre más lejano. */
export const spawnConfig = Object.freeze({ preferredDistance: 6, floorTolerance: 1.8 });
export interface ArenaMap {
  id: MapId; name: string; spawn: Vec3; spawnYaw: number; spawns: readonly Vec3[];
  solids: readonly BoxCollider[]; stepHeight: number;
}
/** Mapas del edificio de seis pisos: comparten puertas, ascensor y apariciones. */
export const isTower = (id: MapId) => id !== 'corporate-floor-practice';
export function sourcePoint(v: readonly number[]): Vec3 { return { x: v[0]!, y: v[1]!, z: -v[2]! }; }
export function sourceBox(v: readonly number[], id: string): BoxCollider {
  return { id, min: { x: v[0]!, y: v[1]!, z: -v[5]! }, max: { x: v[3]!, y: v[4]!, z: -v[2]! } };
}
export const maps: Record<MapId, ArenaMap> = {
  'corporate-floor-practice': { ...practiceMap, stepHeight: 0 },
  'office-tower': { id: 'office-tower', name: 'Edificio Office Warfare',
    spawn: sourcePoint(towerData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: towerData.apariciones.map(s => sourcePoint(s.pos)),
    solids: towerData.colisiones.map((box, i) => sourceBox(box, `tower-solid-${i}`)), stepHeight: 0.22 },
  'office-tower-props': { id: 'office-tower-props', name: 'Prop Hunt · Edificio',
    spawn: sourcePoint(towerData.apariciones[0]!.pos), spawnYaw: -Math.PI / 2,
    spawns: towerData.apariciones.map(s => sourcePoint(s.pos)),
    solids: propHuntColliders.map((box, i) => sourceBox(box, `tower-solid-${i}`)), stepHeight: 0.22 }
};
export const mapInteractionConfig = { reach: 2.2, buttonReach: 3, doorSeconds: 0.7,
  elevatorPauseSeconds: 0.8, elevatorSecondsPerFloor: 1.5, elevatorBaseSeconds: 0.8, floorHeight: 3.6 } as const;
