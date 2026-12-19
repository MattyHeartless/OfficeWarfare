import { nominaObstaculosData } from './nomina-obstaculos-data';
import type { ObstaculoDatos } from './nomina-obstaculos-data';

/**
 * Obstáculos móviles de «Corre por tu nómina»: dónde están, qué tan seguido se mueven y qué pasa al tocarlos. Lo decide el servidor
 * (la posición de cada uno sale solo de la hora de la ronda, así todos ven lo mismo). Las zonas peligrosas salen de los propios modelos
 * (nomina-obstaculos-data.ts, generado).
 */
export type ObstaculoTipo = keyof typeof nominaObstaculosData;
export interface ObstaculoColocado {
  readonly tipo: ObstaculoTipo;
  /** Dónde queda el centro del obstáculo en el campo (m) y hacia dónde mira: múltiplos de 90° (π/2). */
  readonly x: number; readonly z: number; readonly yaw: number;
  /** Desfase en segundos, para que dos iguales no vayan al mismo tiempo. */
  readonly fase: number;
}
const q = Math.PI / 2;
export const obstaculoConfig = Object.freeze({
  /** Al tocarlo: aturdido (camina solo) este tiempo, sale despedido hacia atrás o de lado, y queda protegido otro rato. */
  stunSeconds: 2.5, shieldSeconds: 2, knockSpeed: 11, minBackward: 0.25,
  /** Cuánto se guarda el aviso de un golpe para dibujarlo (segundos). */
  memorySeconds: 2,
  /** La bola gigante cruza una vez cada tanto: este ciclo en segundos (el cruce dura 9 s y el resto espera fuera del campo). */
  cicloLargo: { BolaGiganteRodante: 30 } as Readonly<Record<string, number>>,
  /** Ritmo: casi siempre van lentos (×lento); cada `periodo` s tienen una ráfaga de `rafaga` s en que van más rápido (×rapido). Cada uno arranca la ráfaga en otro momento. */
  ritmo: { lento: 0.6, rapido: 1.8, periodo: 20, rafaga: 5 },
  /** Cuánto mide el cuerpo del corredor para los golpes (m). */
  cuerpoRadio: 0.35
});

/** Todos van sobre el campo de 80 m de ancho (x de −40 a 40) y 230 m de largo. Los de las orillas llevan una caja fija que sí bloquea. */
export const nominaObstaculos: readonly ObstaculoColocado[] = [
  { tipo: 'Torniquete', x: -18, z: 25, yaw: 0, fase: 0 }, { tipo: 'Torniquete', x: 18, z: 25, yaw: 0, fase: 1.5 },
  { tipo: 'BolaDemoledora', x: -14, z: 50, yaw: 0, fase: 0 }, { tipo: 'BolaDemoledora', x: 14, z: 50, yaw: 0, fase: 1.5 },
  { tipo: 'RolloDePapel', x: -30, z: 75, yaw: 0, fase: 0 }, { tipo: 'RolloDePapel', x: 0, z: 75, yaw: 0, fase: 2 }, { tipo: 'RolloDePapel', x: 30, z: 75, yaw: 0, fase: 4 },
  // La grúa grandota: la bola se balancea de lado a lado (a lo ancho del campo) y su brazo queda atrás, hacia la salida.
  { tipo: 'GruaDemoledora', x: 17, z: 112, yaw: 2 * q, fase: 0 }, { tipo: 'GruaDemoledora', x: -17, z: 112, yaw: 2 * q, fase: 4.5 },
  { tipo: 'SillaRodante', x: -20, z: 125, yaw: 0, fase: 0 }, { tipo: 'SillaRodante', x: 20, z: 125, yaw: 0, fase: 2.5 },
  { tipo: 'Engrapadora', x: -20, z: 150, yaw: 0, fase: 0 }, { tipo: 'Engrapadora', x: 0, z: 150, yaw: 0, fase: 1.3 }, { tipo: 'Engrapadora', x: 20, z: 150, yaw: 0, fase: 2.6 },
  { tipo: 'ArchiveroEmbolo', x: 27.8, z: 175, yaw: 0, fase: 0 }, { tipo: 'ArchiveroEmbolo', x: -27.8, z: 190, yaw: 2 * q, fase: 1.5 },
  { tipo: 'BolaGiganteRodante', x: 0, z: 208, yaw: 0, fase: 6 }
];

/** Qué suena en cada obstáculo y en qué segundo de su ciclo (el sonido sale de su lugar en el campo). */
export const obstaculoSonidos: Readonly<Record<string, { readonly nombre: string; readonly en: number }>> = {
  BolaDemoledora: { nombre: 'obs_balanceo', en: 0.4 }, GruaDemoledora: { nombre: 'obs_balanceo', en: 2 }, Torniquete: { nombre: 'obs_giro', en: 0.2 },
  RolloDePapel: { nombre: 'obs_rodar', en: 0.3 }, SillaRodante: { nombre: 'obs_rodar', en: 0.3 }, BolaGiganteRodante: { nombre: 'obs_rodar_grande', en: 0.2 },
  Engrapadora: { nombre: 'obs_golpe', en: 1.9 }, ArchiveroEmbolo: { nombre: 'obs_embolo', en: 0.8 }
};
/** Cada vez que el reloj pasa por el segundo del sonido de un obstáculo: devuelve si ahora toca sonar (t y antes son segundos dentro del ciclo). */
export const obstaculoSuena = (en: number, antes: number, t: number) => (antes <= t ? antes < en && en <= t : en > antes || en <= t);

export const obstaculoDatos = (tipo: ObstaculoTipo): ObstaculoDatos => nominaObstaculosData[tipo]!;

/** Segundos «de animación» transcurridos a los `seconds` de la ronda: el reloj del obstáculo corre lento y a ratos acelera. Lo usan el servidor y el cliente igual. */
export function obstaculoReloj(o: ObstaculoColocado, seconds: number) {
  const { lento, rapido, periodo, rafaga } = obstaculoConfig.ritmo, phase = Math.max(0, seconds) + o.fase * 3.7, k = Math.floor(phase / periodo), r = phase - k * periodo, calma = periodo - rafaga;
  return k * (calma * lento + rafaga * rapido) + (r <= calma ? r * lento : calma * lento + (r - calma) * rapido);
}

/** Cuánto dura un ciclo del obstáculo (s) y cuántos segundos del ciclo dura el movimiento (el resto espera quieto en el cuadro 0). */
export function obstaculoCiclo(tipo: ObstaculoTipo, fps = 30) {
  const movimiento = (obstaculoDatos(tipo).cuadros - 1) / fps;
  return { ciclo: obstaculoConfig.cicloLargo[tipo] ?? movimiento, movimiento };
}

/** Cajas fijas (sólidos) de todos los obstáculos, ya en el campo. Giros de 90°: la caja sigue alineada con los ejes. */
export function obstaculoSolidos() {
  const out: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }[] = [];
  for (const o of nominaObstaculos) for (const b of obstaculoDatos(o.tipo).solidos) {
    const c = Math.round(Math.cos(o.yaw)), s = Math.round(Math.sin(o.yaw));
    const at = (x: number, z: number) => ({ x: o.x + x * c + z * s, z: o.z - x * s + z * c });
    const a = at(b[0]!, b[2]!), d = at(b[3]!, b[5]!);
    out.push({ min: { x: Math.min(a.x, d.x), y: b[1]!, z: Math.min(a.z, d.z) }, max: { x: Math.max(a.x, d.x), y: b[4]!, z: Math.max(a.z, d.z) } });
  }
  return out;
}
