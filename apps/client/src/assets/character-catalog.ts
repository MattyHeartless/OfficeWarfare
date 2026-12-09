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
