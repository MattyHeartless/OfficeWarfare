import { useEffect, useRef, useState } from 'react';
import { characterCategories } from '@office/game-config/characters';
import type { CharacterCategory } from '@office/game-config/characters';
import { itemPrice, rarityNames, rarityOf, shopPieces } from '@office/game-config/shop';
import type { createCharacterPreview } from '../game/character-preview';

export const categoryNames: Record<CharacterCategory, string> = { cabeza: 'Cabeza', torso: 'Torso', piernas: 'Pantalón', zapatos: 'Calzado', accesorio: 'Accesorios' };

/** Miniaturas de todas las piezas (las genera el mismo visor del creador, fuera de la vista). */
export function usePieceImages() {
  const host = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  useEffect(() => {
    const surface = host.current;
    if (!surface) return;
    const controller = new AbortController();
    let view: Awaited<ReturnType<typeof createCharacterPreview>> | null = null;
    void import('../game/character-preview').then(async ({ createCharacterPreview }) => {
      controller.signal.throwIfAborted();
      view = await createCharacterPreview(surface, controller.signal);
      if (controller.signal.aborted) return;
      const all: Record<string, string> = {};
      for (const category of characterCategories) for (const [id, image] of Object.entries(view.thumbnails(category))) all[`${category}:${id}`] = image;
      setImages(all);
      view.dispose(); view = null;
    }).catch((error: unknown) => { if (!controller.signal.aborted) console.warn('No se pudieron generar las miniaturas.', error); });
    return () => { controller.abort(); view?.dispose(); view = null; };
  }, []);
  return { images, studio: <div className="piece-studio" ref={host} aria-hidden="true" /> };
}

/** Lockers de la Tesorería: las piezas se compran directo con clips. */
export function PieceShop({ images, owned, coins, busy, confirming, onBuy }: {
  images: Record<string, string>; owned: readonly string[] | null; coins: number; busy: boolean; confirming: string | null; onBuy(item: string, name: string): void;
}) {
  const [category, setCategory] = useState<CharacterCategory | 'todos'>('todos');
  return <>
    <div className="treasury-subtabs" role="group" aria-label="Parte del godín">
      {(['todos', ...characterCategories] as const).map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item === 'todos' ? 'Todos' : categoryNames[item]}</button>)}
    </div>
    <div className="character-pieces treasury-items">
      {shopPieces.filter((piece) => category === 'todos' || piece.category === category).map((piece) => {
        const price = itemPrice(piece.item)!, mine = !!owned?.includes(piece.item), short = owned ? price - coins : 0;
        const rarity = rarityOf(piece.item);
        return <article key={piece.item} className={`treasury-item is-${rarity}${mine ? ' is-owned' : ''}`}>
          {images[piece.item] ? <img src={images[piece.item]} alt="" /> : <i className="character-piece-empty" aria-hidden="true" />}
          <strong>{piece.name}</strong>
          <small>{rarityNames[rarity]}</small>
          {mine ? <em>Tuya ✓</em> : <button type="button" className="treasury-buy" disabled={!owned || busy || short > 0} onClick={() => onBuy(piece.item, piece.name)}>
            {confirming === piece.item ? '¿Seguro? Pagar' : `📎 ${price}`}</button>}
          {!mine && short > 0 && <small>Te faltan {short}</small>}
        </article>;
      })}
    </div>
  </>;
}
