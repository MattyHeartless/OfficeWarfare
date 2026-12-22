/** Cuánto se queda en pantalla la flecha de cada silbido. */
export const whistleMarkSeconds = 1.8;

export interface WhistleMark { id: string; angle: number; opacity: number }

/**
 * Hacia dónde queda un silbido respecto a la vista: 0 = al frente, 90 = a la derecha. Apunta al sitio donde sonó,
 * no sigue a la persona si después se mueve. Devuelve null cuando ya pasó.
 */
export function whistleMark(id: string, source: { x: number; z: number }, listener: { x: number; z: number }, yaw: number, ageSeconds: number): WhistleMark | null {
  const left = 1 - ageSeconds / whistleMarkSeconds;
  if (left <= 0) return null;
  const radians = Math.atan2(source.x - listener.x, source.z - listener.z) - yaw;
  // En pasos de 5° y ocho niveles: así la pantalla no se redibuja en cada cuadro.
  const angle = Math.round(Math.atan2(Math.sin(radians), Math.cos(radians)) * 180 / Math.PI / 5) * 5;
  return { id, angle, opacity: Math.ceil(Math.min(1, left * 2) * 8) / 8 };
}
