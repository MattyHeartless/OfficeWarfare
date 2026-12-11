import { connectionConfig } from '@office/game-config';
export type ConnectionQuality = 'good' | 'fair' | 'bad';
export interface Connection { quality: ConnectionQuality; pingMs: number }
/**
 * Resume la conexión con lo que de verdad se nota: cuánto tarda en ir y volver (el valor del medio de
 * los últimos pings, para que un pico suelto no haga parpadear) y qué tan a tirones llegan los envíos
 * (cuánto colchón tuvo que pedir el suavizado). Gana el peor de los dos.
 */
export function connectionQuality(pings: readonly number[], cushionMs: number, silenceMs: number): Connection | null {
  if (!pings.length) return null;
  const pingMs = [...pings].sort((a, b) => a - b)[Math.floor(pings.length / 2)]!;
  const { fairPingMs, badPingMs, fairCushionMs, badCushionMs, silenceMs: tooQuiet } = connectionConfig;
  const quality = pingMs >= badPingMs || cushionMs >= badCushionMs || silenceMs >= tooQuiet ? 'bad'
    : pingMs >= fairPingMs || cushionMs >= fairCushionMs ? 'fair' : 'good';
  return { quality, pingMs };
}
