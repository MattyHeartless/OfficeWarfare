import type { CharacterLook } from '@office/game-config/characters';
import { characterStorageKey, parseCharacterLook, defaultCharacterLook } from '@office/game-config/characters';
export * from '@office/game-config/characters';

export function readCharacterLook(): CharacterLook {
  try {
    const stored = localStorage.getItem(characterStorageKey);
    return stored ? parseCharacterLook(JSON.parse(stored)) ?? defaultCharacterLook : defaultCharacterLook;
  } catch (error) {
    console.warn('No se pudo leer el aspecto guardado.', error);
    return defaultCharacterLook;
  }
}

export const playerNameStorageKey = 'ow.player-name.v1';
/** Solo letras, números, espacios, guion y guion bajo (lo mismo que valida el servidor), máximo 20. */
export function cleanPlayerName(value: string): string { return value.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 20); }
/** Nombre guardado, o vacío si todavía no se ha elegido. */
export function readPlayerName(): string {
  try { return cleanPlayerName(localStorage.getItem(playerNameStorageKey) ?? '').trim(); }
  catch { return ''; }
}
/** Para entrar a una oficina hacen falta un personaje guardado y un nombre. */
export function hasPlayableCharacter(): boolean {
  try {
    const stored = localStorage.getItem(characterStorageKey);
    return stored !== null && parseCharacterLook(JSON.parse(stored)) !== null && readPlayerName() !== '';
  } catch { return false; }
}

