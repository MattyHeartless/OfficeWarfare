import { networkConfig } from '@office/game-config';
import { huntConfig } from '@office/game-config/prop-hunt';
import type { ArenaPlayer } from '@office/protocol';

/**
 * Los silbidos salen uno tras otro. Aquí se calcula cuántos pasos después del primero le toca a cada quien.
 * Cuentan también los ya encontrados: así a nadie se le mueve el turno a media ronda.
 */
export function noiseOffset(players: readonly Pick<ArenaPlayer, 'id' | 'slot' | 'role' | 'found'>[], id: string): number {
  const turns = players.filter((p) => p.role === 'hidden' || p.found).sort((a, b) => a.slot - b.slot);
  const index = turns.findIndex((p) => p.id === id);
  if (index <= 0) return 0;
  const hz = networkConfig.simulationHz;
  return index * Math.min(Math.round(huntConfig.noiseGapSeconds * hz), Math.floor(huntConfig.noiseSeconds * hz / turns.length));
}
