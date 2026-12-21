import { movementConfig } from '@office/game-config';
import { nominaObstaculos, obstaculoConfig, obstaculoCiclo, obstaculoCruce, obstaculoDatos, obstaculoReloj, obstaculoRelojCruce } from '@office/game-config/nomina-obstaculos';
import type { ObstaculoColocado } from '@office/game-config/nomina-obstaculos';

const fps = 30;
/** Cuadro (con decimales) del clip de un obstáculo a los `seconds` de la ronda. Fuera del movimiento se queda en el cuadro 0. */
export function obstaculoCuadro(o: ObstaculoColocado, seconds: number) {
  // Los que cruzan una y otra vez (la bola gigante): ida y vuelta, cada cruce a su velocidad; en la pausa se quedan donde terminaron el cruce.
  if (obstaculoConfig.cruces[o.tipo]) {
    const { cuadros } = obstaculoDatos(o.tipo), { indice, avance, reversa } = obstaculoCruce(o, obstaculoRelojCruce(o, seconds), fps), last = cuadros - 1;
    if (indice < 0) return 0;
    return avance === null ? (reversa ? 0 : last) : (reversa ? 1 - avance : avance) * last;
  }
  const { ciclo, movimiento } = obstaculoCiclo(o.tipo, fps);
  const t = obstaculoReloj(o, seconds) % ciclo;
  return t > movimiento ? 0 : t * fps;
}

/** Centro (en el espacio del obstáculo) y rumbo de la primera barra en un cuadro, interpolando entre dos cuadros. */
function muestra(o: ObstaculoColocado, frame: number) {
  const d = obstaculoDatos(o.tipo), a = Math.floor(frame), b = Math.min(d.cuadros - 1, a + 1), f = frame - a, k = (n: number, i: number) => d.centros[n * 3 + i]!;
  const centro = [0, 1, 2].map(i => k(a, i) + (k(b, i) - k(a, i)) * f) as [number, number, number];
  let angulo = 0;
  if (d.angulos) { let da = d.angulos[b]! - d.angulos[a]!; da = Math.atan2(Math.sin(da), Math.cos(da)); angulo = d.angulos[a]! + da * f; }
  return { centro, angulo };
}
/** Pasa un punto del campo al espacio del obstáculo (inverso de su colocación). */
const local = (o: ObstaculoColocado, x: number, z: number) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = x - o.x, dz = z - o.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };
/** Pasa un punto del espacio del obstáculo al campo. */
export const obstaculoAlCampo = (o: ObstaculoColocado, x: number, z: number) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return { x: o.x + x * c + z * s, z: o.z - x * s + z * c }; };

const distSegmento = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
};

/**
 * ¿Toca el cuerpo del corredor (un cilindro de pie, de la altura de agachado o de pie) la zona peligrosa de este obstáculo en este instante?
 * Devuelve el centro de la zona en el campo (para empujar al corredor lejos de él) o undefined.
 */
export function obstaculoToca(o: ObstaculoColocado, seconds: number, at: { x: number; y: number; z: number }, crouched: boolean): { x: number; z: number } | undefined {
  const d = obstaculoDatos(o.tipo), r = obstaculoConfig.cuerpoRadio, h = crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight;
  const { centro, angulo } = muestra(o, obstaculoCuadro(o, seconds)), p = local(o, at.x, at.z), forma = d.forma;
  const feet = at.y, top = at.y + h, world = obstaculoAlCampo(o, centro[0], centro[2]);
  if (forma.tipo === 'esfera') {
    // Distancia del centro de la esfera al eje del cuerpo (un segmento vertical).
    const cy = Math.max(feet, Math.min(top, centro[1])), dist = Math.hypot(p.x - centro[0], cy - centro[1], p.z - centro[2]);
    return dist <= forma.radio + r ? world : undefined;
  }
  if (forma.tipo === 'cilindro') {
    if (top < centro[1] + forma.y[0] || feet > centro[1] + forma.y[1]) return undefined;
    return Math.hypot(p.x - centro[0], p.z - centro[2]) <= forma.radio + r ? world : undefined;
  }
  if (forma.tipo === 'caja') {
    if (top < centro[1] + forma.min[1] || feet > centro[1] + forma.max[1]) return undefined;
    const nx = Math.max(centro[0] + forma.min[0], Math.min(centro[0] + forma.max[0], p.x)), nz = Math.max(centro[2] + forma.min[2], Math.min(centro[2] + forma.max[2], p.z));
    return Math.hypot(p.x - nx, p.z - nz) <= r ? obstaculoAlCampo(o, (centro[0] + forma.min[0] + centro[0] + forma.max[0]) / 2, (centro[2] + forma.min[2] + centro[2] + forma.max[2]) / 2) : undefined;
  }
  // Barras que giran: bajas (de 0.58 a 1.14 m), se pueden saltar; solo cuentan si el cuerpo está a su altura.
  if (top < forma.y[0] || feet > forma.y[1]) return undefined;
  for (let k = 0; k < forma.brazos; k++) {
    const a = angulo + k * 2 * Math.PI / forma.brazos, ex = centro[0] + Math.cos(a) * forma.largo, ez = centro[2] + Math.sin(a) * forma.largo;
    if (distSegmento(p.x, p.z, centro[0], centro[2], ex, ez) <= forma.grosor / 2 + r) return world;
  }
  return undefined;
}
export { nominaObstaculos };
