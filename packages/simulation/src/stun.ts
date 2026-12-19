import type { PlayerInput } from '@office/protocol';
import { blastConfig } from '@office/game-config/payroll';

/** Quien está aturdido: las entradas con número de secuencia entre `from` (sin incluir) y `to` se cambian por pasos al azar. */
export interface Stun { readonly from: number; readonly to: number; readonly seed: number }
export const isStunned = (stun: Stun | undefined, sequence: number) => !!stun && sequence > stun.from && sequence <= stun.to;

/**
 * Lo que hace el personaje aturdido: camina solo, sin correr ni saltar, cambiando de rumbo cada tanto. Depende solo de la semilla y del
 * número de secuencia de la entrada, así que el servidor y el cliente (que predice) calculan exactamente lo mismo.
 */
export function stumbleInput(input: PlayerInput, seed: number): PlayerInput {
  let a = (seed ^ Math.imul(Math.floor(input.sequence / blastConfig.turnEveryTicks) + 1, 0x9e3779b1)) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 0x85ebca6b) >>> 0; a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35) >>> 0; a = (a ^ (a >>> 16)) >>> 0;
  const heading = (a / 4294967296) * Math.PI * 2;
  return { ...input, moveX: Math.sin(heading) * blastConfig.walkStrength, moveZ: Math.cos(heading) * blastConfig.walkStrength,
    sprint: false, jump: false, crouch: false, interact: false, aim: false };
}
