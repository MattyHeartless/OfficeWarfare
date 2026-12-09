import rawCatalog from '../../../assets/source/characters/office-worker/catalogo.json';

export const characterCategories = ['cabeza', 'torso', 'piernas', 'zapatos', 'accesorio'] as const;
export type CharacterCategory = typeof characterCategories[number];
export type CharacterColor = Exclude<CharacterCategory, 'cabeza'> | 'piel';
export interface CharacterPiece { id: string; nombre: string; nodo: string | null; color?: string }
export type CharacterLook = Record<CharacterCategory, string> & { colores: Partial<Record<CharacterColor, string>> };

export const characterCatalog: Record<CharacterCategory, readonly CharacterPiece[]> = rawCatalog;
export const skinColors = rawCatalog.pieles;
export const fabricColors = ['#f4f4f0', '#cfe3f5', '#e58aa4', '#c62828', '#e0731a', '#e0b21a', '#2e7d4f',
  '#1b7fd1', '#3d5a7a', '#6a3d9a', '#8a5a2b', '#8a7a55', '#2e3338', '#14161c'];
export const characterStorageKey = 'ow.character-look.v1';

export function parseCharacterLook(value: unknown): CharacterLook | null {
  if (typeof value !== 'object' || value === null) return null;
  const supplied = value as Record<string, unknown>;
  const look: CharacterLook = { cabeza: '', torso: '', piernas: '', zapatos: '', accesorio: '', colores: {} };
  const colors = supplied['colores'];
  if (colors !== undefined && (typeof colors !== 'object' || colors === null || Array.isArray(colors))) return null;
  const suppliedColors = colors as Record<string, unknown> | undefined;
  for (const category of characterCategories) {
    const piece = characterCatalog[category].find(({ id }) => id === supplied[category]);
    if (!piece) return null;
    look[category] = piece.id;
    if (category === 'cabeza') continue;
    const color = suppliedColors?.[category];
    if (color !== undefined) {
      if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null;
      look.colores[category] = color.toLowerCase();
    }
  }
  const skin = suppliedColors?.['piel'];
  if (skin !== undefined) {
    if (typeof skin !== 'string' || !skinColors.includes(skin.toLowerCase())) return null;
    look.colores.piel = skin.toLowerCase();
  }
  return look;
}

export const defaultCharacterLook: CharacterLook = {
  cabeza: 'queso', torso: 'camisa', piernas: 'vestir', zapatos: 'vestir', accesorio: 'ninguno', colores: {},
};

export function characterPieceColor(look: CharacterLook, color: CharacterColor): string {
  if (color === 'piel') return look.colores.piel ?? skinColors[2]!;
  return look.colores[color] ?? characterCatalog[color].find(({ id }) => id === look[color])?.color ?? fabricColors[0]!;
}

export function selectCharacterPiece(look: CharacterLook, category: CharacterCategory, id: string): CharacterLook {
  if (id === look[category]) return look;
  const colores = { ...look.colores };
  if (category !== 'cabeza') delete colores[category];
  return { ...look, [category]: id, colores };
}

export function randomCharacterLook(): CharacterLook {
  const look = { ...defaultCharacterLook, colores: { piel: skinColors[Math.floor(Math.random() * skinColors.length)]! } };
  for (const category of characterCategories) {
    const pieces = characterCatalog[category];
    look[category] = pieces[Math.floor(Math.random() * pieces.length)]!.id;
  }
  return look;
}
