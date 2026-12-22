import { networkConfig } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import type { ArenaPlayer } from '@office/protocol';

/** Con qué arma fue, ya con su artículo: «con el teclado». */
const withWeapon: Record<WeaponId, string> = {
  'ow-2000': 'con la pistola OW-2000', 'ow-m4': 'con la M4', 'ow-engrapadora': 'con la engrapadora',
  'ow-rayo': 'con el rayo', 'ow-impresora': 'con la impresora', 'ow-teclado': 'con el teclado', 'ow-te-sientas': 'con el Te Sientas', 'ow-50': 'con el francotirador', 'ow-bazooka': 'con la bazooka'
};
const how = (event: { cause: string; weapon?: WeaponId | undefined }) => event.cause === 'grenade' ? ' con una taza' : event.weapon ? ` ${withWeapon[event.weapon]}` : '';

/** El nombre se conserva en el resultado oficial aunque quien disparó salga de la sala. */
export function personalElimination(player: Pick<ArenaPlayer, 'id' | 'combat'>, tick: number): string {
  const event = player.combat.lastElimination;
  if (!event || (player.combat.alive && tick - event.tick >= 6 * networkConfig.simulationHz)) return '';
  if (event.cause === 'drown') return 'Se te acabó el aire';
  if (event.cause === 'fall') return 'Te caíste desde muy alto';
  return event.byId === player.id ? (event.weapon === 'ow-bazooka' ? 'Tu propio cohete te sacó de la junta' : 'Tu propia taza te sacó de la junta') : `${event.byName} te sacó de la junta${how(event)}`;
}

export function eliminationFeed(player: Pick<ArenaPlayer, 'id' | 'name' | 'combat'>): string {
  const event = player.combat.lastElimination;
  if (!event) return `${player.name} salió de la junta`;
  if (event.cause === 'drown') return `${player.name} se quedó sin aire en la alberca`;
  if (event.cause === 'fall') return `${player.name} se cayó desde muy alto`;
  return event.byId === player.id ? `${player.name} salió de la junta por ${event.weapon === 'ow-bazooka' ? 'su propio cohete' : 'su propia taza'}` : `${event.byName} sacó de la junta a ${player.name}${how(event)}`;
}
