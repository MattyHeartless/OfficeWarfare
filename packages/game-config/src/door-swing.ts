/** Datos de una puerta abatible: la puerta vive en un plano perpendicular al eje de su grosor. */
export interface DoorPlane {
  /** Eje del grosor (la puerta es delgada en este eje). */
  readonly axis: 'x' | 'z';
  /** Coordenada del plano de la puerta en el mundo, sobre ese eje. */
  readonly plane: number;
  /** Hacia qué lado (+1 o -1 del eje) gira la animación original de abrir. */
  readonly swing: 1 | -1;
  /** Largo de la hoja (lo que se aparta de la pared al abrir). */
  readonly width: number;
  readonly minY: number;
  readonly maxY: number;
  /** Rango de la puerta sobre el otro eje, en el mundo. */
  readonly span: readonly [number, number];
}
interface DoorSource { readonly nombre: string; readonly tipo: string; readonly caja: readonly number[]; readonly centro: readonly number[] }
/** Puertas de oficina que giran por el lado contrario al resto (medido en las animaciones del modelo). */
const swingsNegative = /_Jefe$/;
export function doorPlane(door: DoorSource): DoorPlane | null {
  if (door.tipo === 'corrediza') return null;
  const [x0, y0, z0, x1, y1, z1] = door.caja as [number, number, number, number, number, number];
  // Las cajas vienen en coordenadas del modelo: en el mundo z va invertida.
  const wz0 = -z1, wz1 = -z0;
  const axis = (x1 - x0) < (wz1 - wz0) ? 'x' : 'z';
  return { axis, plane: axis === 'x' ? (x0 + x1) / 2 : (wz0 + wz1) / 2, swing: swingsNegative.test(door.nombre) ? -1 : 1,
    width: axis === 'x' ? wz1 - wz0 : x1 - x0, minY: y0, maxY: y1, span: axis === 'x' ? [wz0, wz1] : [x0, x1] };
}
