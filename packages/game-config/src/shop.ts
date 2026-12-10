import { characterCatalog, characterCategories } from './characters';
import type { CharacterCategory, CharacterLook } from './characters';
import { weaponPrices } from './index';
import type { WeaponId } from './index';

/** Lo que cualquier cuenta trae desde el inicio: lo "godín básico". Lo demás se compra o sale en la Tanda. */
export const freePieces: Readonly<Record<CharacterCategory, readonly string[]>> = Object.freeze({
  cabeza: ['godin', 'chongo'], torso: ['camisa', 'polo'], piernas: ['vestir', 'mezclilla'], zapatos: ['vestir', 'tenis'], accesorio: ['ninguno', 'mochila', 'cangurera']
});
export type Rarity = 'comun' | 'rara' | 'legendaria';
export const piecePrices: Readonly<Record<Rarity, number>> = Object.freeze({ comun: 150, rara: 300, legendaria: 600 });
export const rarityNames: Readonly<Record<Rarity, string>> = Object.freeze({ comun: 'Común', rara: 'Rara', legendaria: 'Legendaria' });
const legendary = ['cabeza:taco', 'cabeza:concha', 'cabeza:tiburon', 'cabeza:zorro', 'cabeza:mantis', 'cabeza:alien', 'torso:supergodin', 'piernas:charro', 'zapatos:patines', 'accesorio:raton_electrico', 'accesorio:escusado', 'accesorio:guitarra', 'accesorio:alas'];
const rare = ['cabeza:queso', 'cabeza:calaca', 'cabeza:luchador', 'cabeza:aguacate', 'cabeza:foco', 'cabeza:cactus', 'cabeza:taza', 'cabeza:monitor', 'cabeza:galleta', 'cabeza:payaso', 'torso:saco', 'torso:guayabera', 'torso:desnudo', 'piernas:tanga', 'piernas:pijama', 'zapatos:payaso', 'accesorio:capa', 'accesorio:armadura', 'accesorio:garrafon', 'accesorio:cola_zorro'];

/** Una pieza se guarda y se vende como `categoria:id`. */
export const pieceItem = (category: CharacterCategory, id: string) => `${category}:${id}`;
export const rarityOf = (item: string): Rarity => legendary.includes(item) ? 'legendaria' : rare.includes(item) ? 'rara' : 'comun';
export const shopPieces: readonly { item: string; category: CharacterCategory; id: string; name: string }[] = characterCategories.flatMap((category) =>
  characterCatalog[category].filter(({ id }) => !freePieces[category].includes(id)).map(({ id, nombre }) => ({ item: pieceItem(category, id), category, id, name: nombre })));
/** Precio en clips de un arma o pieza; `undefined` si no está a la venta. */
export function itemPrice(item: string): number | undefined {
  if (Object.hasOwn(weaponPrices, item)) return weaponPrices[item as WeaponId];
  return shopPieces.some((piece) => piece.item === item) ? piecePrices[rarityOf(item)] : undefined;
}
export const hasPiece = (owned: readonly string[], category: CharacterCategory, id: string) => freePieces[category].includes(id) || owned.includes(pieceItem(category, id));
export const lockedPieces = (look: CharacterLook, owned: readonly string[]) => characterCategories.filter((category) => !hasPiece(owned, category, look[category]));
/** Cambia lo que no se tiene por la pieza básica. */
export function restrictLook(look: CharacterLook, owned: readonly string[]): CharacterLook {
  const result: CharacterLook = { ...look, colores: { ...look.colores } };
  for (const category of lockedPieces(look, owned)) {
    result[category] = freePieces[category][0]!;
    if (category !== 'cabeza') delete result.colores[category];
  }
  return result;
}

/** La Tanda: cada tiro cuesta clips (el primero de la cuenta es gratis); una repetida devuelve algunos. */
export const tandaConfig = Object.freeze({ cost: 100, duplicate: 50 });
export type PrizeKind = 'nada' | 'clips' | Rarity | 'arma';
/** Probabilidades por tipo de premio, en por ciento. Es lo mismo que se enseña en la ruleta. */
export const tandaOdds: readonly { kind: PrizeKind; label: string; percent: number; color: string }[] = Object.freeze([
  { kind: 'nada', label: 'Cosas de godín', percent: 30, color: '#c9c2b4' },
  { kind: 'clips', label: 'Clips', percent: 32.5, color: '#ffd96a' },
  { kind: 'comun', label: 'Pieza común', percent: 20, color: '#b7e3c6' },
  { kind: 'rara', label: 'Pieza rara', percent: 10, color: '#b7d8f3' },
  { kind: 'arma', label: 'Arma', percent: 4.5, color: '#f9bfca' },
  { kind: 'legendaria', label: 'Pieza legendaria', percent: 3, color: '#c9a7f0' }
]);
const nothing = ['Horas extra en la oficina', 'Una junta que pudo ser un correo', 'Te toca lavar las tazas', 'Se acabó el café', 'Tu tupper desapareció del refri', '“¿Tienes cinco minutitos?”'];
/** `weight` es la probabilidad real en por ciento; juntos suman lo del tipo "clips". */
const clipPrizes = [{ clips: 10, weight: 14, title: 'Clips olvidados en el cajón' }, { clips: 50, weight: 10, title: 'Cambio de la máquina de café' }, { clips: 100, weight: 6, title: 'Vales de despensa' }, { clips: 500, weight: 2, title: 'Bono de puntualidad' }, { clips: 1000, weight: 0.5, title: '¡AGUINALDO!' }];
export interface Prize { kind: PrizeKind; title: string; clips?: number; item?: string }
/** `random` devuelve un número en [0, 1). Solo el servidor tira. */
export function rollTanda(random: () => number): Prize {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const weighted = <T,>(list: readonly T[], weight: (item: T) => number) => {
    let left = random() * list.reduce((sum, item) => sum + weight(item), 0);
    return list.find((item) => (left -= weight(item)) < 0) ?? list.at(-1)!;
  };
  const { kind } = weighted(tandaOdds, (odd) => odd.percent);
  if (kind === 'nada') return { kind, title: pick(nothing) };
  if (kind === 'clips') { const prize = weighted(clipPrizes, (item) => item.weight); return { kind, title: prize.title, clips: prize.clips }; }
  if (kind === 'arma') { const item = pick(Object.keys(weaponPrices)); return { kind, item, title: 'Arma nueva' }; }
  const piece = pick(shopPieces.filter((entry) => rarityOf(entry.item) === kind));
  return { kind, item: piece.item, title: piece.name };
}

export interface TandaItem { name: string; percent: number; item?: string; clips?: number }
/** Todo lo que puede salir, por tipo de premio, con la probabilidad de cada cosa en un tiro. */
export function tandaTable(weaponName: (id: WeaponId) => string): ((typeof tandaOdds)[number] & { items: TandaItem[] })[] {
  return tandaOdds.map((odd) => {
    const even = (list: readonly { name: string; item?: string }[]): TandaItem[] => list.map((entry) => ({ ...entry, percent: odd.percent / list.length }));
    const items = odd.kind === 'nada' ? even(nothing.map((name) => ({ name })))
      : odd.kind === 'clips' ? clipPrizes.map((prize) => ({ name: `${prize.clips} clips`, percent: prize.weight, clips: prize.clips }))
      : odd.kind === 'arma' ? even((Object.keys(weaponPrices) as WeaponId[]).map((id) => ({ name: weaponName(id), item: id })))
      : even(shopPieces.filter((piece) => rarityOf(piece.item) === odd.kind).map((piece) => ({ name: piece.name, item: piece.item })));
    return { ...odd, items };
  });
}
