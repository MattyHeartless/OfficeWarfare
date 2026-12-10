import { towerData, sourceBox, mapInteractionConfig, maps, isBalneario } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { balnearioData } from '@office/game-config/balneario-data';
import { propData, propHuntColliders } from '@office/game-config/prop-hunt-data';
import type { PropType } from '@office/game-config/prop-hunt-data';
import { movementConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { Vec3 } from '@office/shared';

/** Objeto puesto en el edificio, en coordenadas del juego. */
export interface PlacedProp { readonly prop: string; readonly floor: number; readonly position: Vec3; readonly yaw: number; readonly box: BoxCollider }

export const propTypes: ReadonlyMap<string, PropType> = new Map([...propData.props, ...balnearioData.props].map(p => [p.id, p]));
const typeOf = (id: string) => { const type = propTypes.get(id); if (!type) throw new Error(`Objeto desconocido: ${id}`); return type; };

/** Generador repetible (mulberry32): la misma semilla produce lo mismo en todos los equipos. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Caja visible de un objeto cuyos pies están en `position`. */
export function propBox(id: string, position: Vec3, yaw: number, name = id): BoxCollider {
  const { tam, base } = typeOf(id);
  const [w, h, d] = tam as [number, number, number];
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const x = (w * c + d * s) / 2, z = (w * s + d * c) / 2;
  return { id: name, min: { x: position.x - x, y: position.y + base, z: position.z - z }, max: { x: position.x + x, y: position.y + base + h, z: position.z + z } };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Medio ancho real de un objeto en cada eje, según hacia dónde mira: choca con el tamaño con el que se dibuja. */
export function propHalf(id: string, yaw: number): { x: number; z: number } {
  const [w, , d] = typeOf(id).tam as [number, number, number];
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  return { x: Math.max(0.18, (w * c + d * s) / 2), z: Math.max(0.18, (w * s + d * c) / 2) };
}
/** Cuerpo con el que se mueve y la vida de un jugador disfrazado. */
export function propBody(id: string) {
  const { tam, lugar } = typeOf(id);
  const [w, h, d] = tam as [number, number, number];
  return {
    radius: clamp(Math.min(w, d) / 2, 0.18, 0.42),
    height: clamp(lugar === 'colgado' ? 0.7 : h, 0.3, 1.9),
    health: Math.round(clamp(40 + w * h * d * 160, 40, 160))
  };
}

// ---------------------------------------------------------------- reparto
// Se calcula en las coordenadas originales del modelo y se convierte al final.
type Rect = [number, number, number, number]; // x0, z0, x1, z1
const MIDDLE_GAP = 0.8; // más ancho que un jugador (0.7)
const ZONES: Rect[] = [[-14.84, -9.84, 9.88, 9.84], [10.12, 2.12, 14.84, 9.84]];
const WITH_CHAIR = new Set(['escritorio', 'escritorio_mampara']);
const CHAIRS = ['silla_verde', 'silla_verde', 'silla_azul', 'silla_roja', 'silla_negra', 'silla_roja'];
const overlap = (a: Rect, b: Rect, gap: number) => a[0] - gap < b[2] && a[2] + gap > b[0] && a[1] - gap < b[3] && a[3] + gap > b[1];

function sourceExtent(id: string, x: number, y: number, z: number, turn: number): number[] {
  const box = propBox(id, { x, y, z }, turn);
  return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
}

function layoutFloor(floor: number, random: () => number, out: PlacedProp[]) {
  const y = floor * mapInteractionConfig.floorHeight;
  const rect = (b: readonly number[]): Rect => [b[0]!, b[2]!, b[3]!, b[5]!];
  const fixed = propHuntColliders.filter(c => c[4]! > y + 0.05 && c[1]! < y + 1.9).map(rect);
  const keepOut: [number, number, number][] = [
    ...towerData.puertas.filter(p => p.piso === floor).map(p => [p.centro[0]!, p.centro[2]!, 1.7] as [number, number, number]),
    ...towerData.apariciones.filter(p => p.piso === floor).map(p => [p.pos[0]!, p.pos[2]!, 0.9] as [number, number, number]),
    ...towerData.objetos.filter(p => p.piso === floor).map(p => [p.pos[0]!, p.pos[2]!, 0.8] as [number, number, number]),
    [10, 0, 2.3] // frente al ascensor
  ];
  const placed: { r: Rect; gap: number }[] = [], hanging: Rect[] = [];
  const fits = (a: Rect, gap: number, fixedGap: number) =>
    !fixed.some(b => overlap(a, b, fixedGap)) &&
    !placed.some(b => overlap(a, b.r, Math.min(gap, b.gap))) &&
    !keepOut.some(([x, z, radius]) => overlap(a, [x, z, x, z], radius));

  const weights = Object.entries(propData.pisos[floor]!);
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  const draw = () => {
    let v = random() * total;
    for (const [id, w] of weights) if ((v -= w) <= 0) return id;
    return weights[0]![0];
  };
  const add = (id: string, x: number, z: number, turn: number) => {
    const source = sourceExtent(id, x, y, z, turn);
    const index = out.length;
    // Lo colgado no debe estorbar la cabeza de quien pasa por debajo.
    if (typeOf(id).lugar === 'colgado') source[1] = Math.max(source[1]!, y + movementConfig.standingHeight + 0.02);
    out.push({ prop: id, floor, position: { x, y, z: -z }, yaw: -turn, box: sourceBox(source, `prop-${index}`) });
  };

  const goal = propData.porPiso - 6 + Math.floor(random() * 13);
  for (let attempt = 0, count = 0; count < goal && attempt < goal * 2; attempt++) {
    const id = draw(), type = typeOf(id);
    const [w, , d] = type.tam as [number, number, number];
    for (let tryIndex = 0; tryIndex < 40; tryIndex++) {
      const zone = ZONES[random() < 0.88 ? 0 : 1]!;
      let x: number, z: number, turn: number;
      if (type.lugar === 'pared') {
        const side = Math.floor(random() * 4); // de espaldas a un muro
        turn = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side]!;
        const length = side < 2 ? zone[2] - zone[0] : zone[3] - zone[1];
        const u = w / 2 + random() * Math.max(0, length - w);
        if (side === 0) { x = zone[0] + u; z = zone[1] + d / 2; }
        else if (side === 1) { x = zone[0] + u; z = zone[3] - d / 2; }
        else if (side === 2) { x = zone[0] + d / 2; z = zone[1] + u; }
        else { x = zone[2] - d / 2; z = zone[1] + u; }
      } else {
        turn = Math.floor(random() * 4) * (Math.PI / 2);
        x = zone[0] + 0.7 + random() * Math.max(0, zone[2] - zone[0] - 1.4);
        z = zone[1] + 0.7 + random() * Math.max(0, zone[3] - zone[1] - 1.4);
      }
      x = Math.round(x * 100) / 100; z = Math.round(z * 100) / 100;
      const footprint = rect(sourceExtent(id, x, y, z, turn));
      if (type.lugar === 'colgado') {
        if (hanging.some(b => overlap(footprint, b, 1.5))) continue;
        hanging.push(footprint); add(id, x, z, turn); count++; break;
      }
      let chair: { x: number; z: number } | null = null;
      const used: Rect = [...footprint];
      if (WITH_CHAIR.has(id)) { // un escritorio llega con su silla
        chair = { x: x + Math.sin(turn) * 0.78, z: z + Math.cos(turn) * 0.78 };
        const c = rect(sourceExtent(CHAIRS[floor]!, chair.x, y, chair.z, turn));
        used[0] = Math.min(used[0], c[0]); used[1] = Math.min(used[1], c[1]);
        used[2] = Math.max(used[2], c[2]); used[3] = Math.max(used[3], c[3]);
      }
      const wall = type.lugar === 'pared', gap = wall ? 0.08 : MIDDLE_GAP;
      if (!fits(used, gap, wall ? -0.001 : MIDDLE_GAP)) continue;
      placed.push({ r: used, gap });
      add(id, x, z, turn);
      if (chair) add(CHAIRS[floor]!, chair.x, chair.z, turn);
      count++; break;
    }
  }
}

/** Balneario: cada zona tiene sus objetos y cuántos caben. Lo que flota va a ras de agua. */
function layoutBalneario(random: () => number, out: PlacedProp[]) {
  const fixed = maps['balneario-props'].solids;
  const keepOut = [...balnearioData.libres.map(([x, z, r]) => ({ x: x!, z: -z!, r: r! })), ...maps['balneario-props'].spawns.map(p => ({ x: p.x, z: p.z, r: 0.8 }))];
  const placed: BoxCollider[] = [];
  const touches = (a: BoxCollider, b: BoxCollider, gap: number) => a.min.x - gap < b.max.x && a.max.x + gap > b.min.x && a.min.z - gap < b.max.z && a.max.z + gap > b.min.z;
  for (const zone of balnearioData.zonas) {
    const [x0, sz0, x1, sz1] = zone.caja as [number, number, number, number], z0 = -sz1, z1 = -sz0, y = zone.y;
    const walls = fixed.filter(c => c.max.y > y + 0.05 && c.min.y < y + 1.9);
    const weights = Object.entries(zone.pesos), total = weights.reduce((sum, [, w]) => sum + w, 0);
    const draw = () => { let v = random() * total; for (const [id, w] of weights) if ((v -= w) <= 0) return id; return weights[0]![0]; };
    const goal = zone.cantidad - 1 + Math.floor(random() * 3);
    for (let attempt = 0, count = 0; count < goal && attempt < goal * 3; attempt++) {
      const id = draw(), hanging = typeOf(id).lugar === 'colgado';
      for (let tryIndex = 0; tryIndex < 30; tryIndex++) {
        const yaw = Math.floor(random() * 4) * (Math.PI / 2), size = propBox(id, { x: 0, y: 0, z: 0 }, yaw);
        const hx = size.max.x, hz = size.max.z;
        if (x1 - x0 < hx * 2 || z1 - z0 < hz * 2) continue;
        const position = { x: Math.round((x0 + hx + random() * (x1 - x0 - hx * 2)) * 100) / 100, y, z: Math.round((z0 + hz + random() * (z1 - z0 - hz * 2)) * 100) / 100 };
        const box = propBox(id, position, yaw, `prop-${out.length}`);
        if (walls.some(w => touches(box, w, 0.08)) || placed.some(p => Math.abs(p.min.y - box.min.y) < 1.2 && touches(box, p, 0.35))) continue;
        if (keepOut.some(k => touches(box, { id: '', min: { x: k.x, y: 0, z: k.z }, max: { x: k.x, y: 0, z: k.z } }, k.r))) continue;
        placed.push(box);
        // Lo colgado no debe estorbar la cabeza de quien pasa por debajo.
        const solid = hanging ? { ...box, min: { ...box.min, y: Math.max(box.min.y, y + movementConfig.standingHeight + 0.02) } } : box;
        out.push({ prop: id, floor: 0, position, yaw, box: solid });
        count++; break;
      }
    }
  }
}

const cache = new Map<string, readonly PlacedProp[]>();
export function layoutProps(seed: number, mapId: MapId = 'office-tower-props'): readonly PlacedProp[] {
  const key = `${mapId}:${seed}`;
  let layout = cache.get(key);
  if (!layout) {
    const random = seededRandom(seed), out: PlacedProp[] = [];
    if (isBalneario(mapId)) layoutBalneario(random, out);
    else for (let floor = 0; floor < towerData.pisos.length; floor++) layoutFloor(floor, random, out);
    layout = out;
    if (cache.size > 16) cache.delete(cache.keys().next().value!);
    cache.set(key, layout);
  }
  return layout;
}
