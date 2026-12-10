import { characterStorageKey, hasPlayableCharacter, parseCharacterLook, playerNameStorageKey, cleanPlayerName, readCharacterLook, readPlayerName } from './character-catalog';
import type { CharacterLook } from './character-catalog';

export interface Godin { name: string; look: CharacterLook }
export interface Roster { active: number; list: Godin[] }
export const maxGodines = 8;
const rosterKey = 'ow.godines.v1';

/** Deja guardada la colección; el godín activo se copia a las claves que lee el resto del juego. */
export function writeRoster(roster: Roster) {
  const list = roster.list.slice(0, maxGodines);
  const active = Math.max(0, Math.min(list.length - 1, Math.trunc(roster.active) || 0));
  try {
    localStorage.setItem(rosterKey, JSON.stringify({ active, list }));
    const chosen = list[active];
    if (chosen) { localStorage.setItem(characterStorageKey, JSON.stringify(chosen.look)); localStorage.setItem(playerNameStorageKey, chosen.name); }
  } catch { /* sin almacenamiento */ }
}

/** Tus godines guardados. Quien solo tenía uno (de antes) lo conserva como el primero. */
export function readRoster(): Roster {
  try {
    const stored = JSON.parse(localStorage.getItem(rosterKey) ?? 'null') as { active?: unknown; list?: unknown } | null;
    if (stored && Array.isArray(stored.list)) {
      const list = stored.list.flatMap((item: { name?: unknown; look?: unknown }) => {
        const look = parseCharacterLook(item?.look), name = typeof item?.name === 'string' ? cleanPlayerName(item.name).trim() : '';
        return look && name ? [{ name, look }] : [];
      });
      if (list.length) return { active: Math.max(0, Math.min(list.length - 1, Number(stored.active) || 0)), list };
    }
  } catch { /* colección dañada: se rearma con el actual */ }
  if (!hasPlayableCharacter()) return { active: 0, list: [] };
  const roster = { active: 0, list: [{ name: readPlayerName(), look: readCharacterLook() }] };
  writeRoster(roster);
  return roster;
}

/** El creador acaba de guardar: como godín nuevo o encima del activo. `before` es la colección de antes de guardar. */
export function keepSaved(before: Roster, fresh: boolean) {
  const saved = { name: readPlayerName(), look: readCharacterLook() };
  const list = [...before.list];
  if (fresh || !list.length) { list.push(saved); writeRoster({ active: list.length - 1, list }); return; }
  list[before.active] = saved;
  writeRoster({ active: before.active, list });
}
