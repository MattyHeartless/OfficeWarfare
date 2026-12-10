import { networkConfig } from '@office/game-config';
import type { ArenaPlayer } from '@office/protocol';

/** El nombre se conserva en el resultado oficial aunque quien disparó salga de la sala. */
export function personalElimination(player: Pick<ArenaPlayer, 'id' | 'combat'>, tick: number): string {
  const event = player.combat.lastElimination;
  if (!event || (player.combat.alive && tick - event.tick >= 6 * networkConfig.simulationHz)) return '';
  if (event.cause === 'drown') return 'Se te acabó el aire';
  return event.byId === player.id ? 'Tu propia taza te sacó de la junta' : `${event.byName} te sacó de la junta`;
}

export function eliminationFeed(player: Pick<ArenaPlayer, 'id' | 'name' | 'combat'>): string {
  const event = player.combat.lastElimination;
  if (!event) return `${player.name} salió de la junta`;
  if (event.cause === 'drown') return `${player.name} se quedó sin aire en la alberca`;
  return event.byId === player.id ? `${player.name} salió de la junta por su propia taza` : `${event.byName} sacó de la junta a ${player.name}`;
}
