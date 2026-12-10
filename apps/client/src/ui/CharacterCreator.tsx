import { useEffect, useRef, useState } from 'react';
import {
  characterCatalog, characterCategories, characterPieceColor, characterStorageKey, fabricColors,
  cleanPlayerName, defaultCharacterLook, parseCharacterLook, playerNameStorageKey, randomCharacterLook, readCharacterLook, readPlayerName, selectCharacterPiece, skinColors,
} from '../assets/character-catalog';
import type { CharacterCategory, CharacterColor } from '../assets/character-catalog';
import type { createCharacterPreview } from '../game/character-preview';
import './character-creator.css';
import { freePieces, hasPiece, itemPrice, lockedPieces, pieceItem, restrictLook } from '@office/game-config/shop';

const categoryLabels: Record<CharacterCategory, string> = {
  cabeza: 'Cabeza', torso: 'Torso', piernas: 'Pantalón', zapatos: 'Calzado', accesorio: 'Accesorios',
};

/** `fresh` = godín nuevo (empieza en blanco); `onSaved` avisa que se guardó, no solo que se cerró. */
export function CharacterCreator({ onClose, onSaved, fresh = false, owned = null }: { onClose(): void; onSaved?(): void; fresh?: boolean; owned?: readonly string[] | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<Awaited<ReturnType<typeof createCharacterPreview>> | null>(null);
  // `owned` = piezas de la cuenta; null (invitado) = todo abierto.
  const [look, setLook] = useState(() => { const start = fresh ? defaultCharacterLook : readCharacterLook(); return fresh && owned ? restrictLook(start, owned) : start; });
  const [name, setName] = useState(readPlayerName);
  const [category, setCategory] = useState<CharacterCategory>('cabeza');
  const [ready, setReady] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [importError, setImportError] = useState('');
  const [recipe, setRecipe] = useState('');
  const [images, setImages] = useState<Record<string, string>>({});

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const surface = host.current;
    if (!surface) return;
    const controller = new AbortController();
    void import('../game/character-preview').then(async ({ createCharacterPreview }) => {
      controller.signal.throwIfAborted();
      const view = await createCharacterPreview(surface, controller.signal);
      if (controller.signal.aborted) { view.dispose(); return; }
      preview.current = view;
      setReady(true);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      console.error('No se pudo iniciar el creador.', error);
      setPreviewError('No se pudo abrir la vista 3D. Cierra y vuelve a abrir el creador.');
    });
    return () => {
      controller.abort();
      preview.current?.dispose();
      preview.current = null;
    };
  }, []);

  useEffect(() => { if (ready) preview.current?.dress(look); }, [ready, look]);
  useEffect(() => {
    if (!ready) return;
    try { setImages(preview.current?.thumbnails(category) ?? {}); }
    catch (error) {
      console.warn('No se pudieron generar las miniaturas.', error);
      setImages({});
    }
  }, [ready, category]);

  const nameReady = name.trim().length > 0;
  const locked = owned ? lockedPieces(look, owned) : [];
  /** "Al azar" solo combina lo que ya es tuyo. */
  function shuffle() {
    const random = randomCharacterLook();
    if (owned) for (const group of characterCategories) {
      const mine = characterCatalog[group].filter(({ id }) => hasPiece(owned, group, id));
      random[group] = mine[Math.floor(Math.random() * mine.length)]?.id ?? freePieces[group][0]!;
    }
    setLook(random);
  }
  function save() {
    if (!nameReady || locked.length) return;
    try {
      localStorage.setItem(characterStorageKey, JSON.stringify(look));
      localStorage.setItem(playerNameStorageKey, name.trim());
      onSaved?.();
      onClose();
    } catch (error) {
      console.error('No se pudo guardar el personaje.', error);
      setSaveError('El navegador no pudo guardar el personaje. Revisa si permite guardar datos en este sitio.');
    }
  }

  function importLook() {
    try {
      const imported = parseCharacterLook(JSON.parse(recipe));
      if (!imported) {
        setImportError('La receta tiene piezas o colores que el juego no reconoce.');
        return;
      }
      setLook(imported);
      setRecipe('');
      setImportError('Aspecto cargado. Pulsa Guardar personaje para conservarlo.');
    } catch (error) {
      if (!(error instanceof SyntaxError)) console.error('No se pudo importar el aspecto.', error);
      setImportError('Pega la receta completa que copiaste de la demo.');
    }
  }

  const color: CharacterColor = category === 'cabeza' ? 'piel' : category;
  const palette = color === 'piel' ? skinColors : fabricColors;
  const showPalette = category !== 'accesorio' || look.accesorio !== 'ninguno';
  return <dialog className="character-creator" ref={dialog} aria-labelledby="character-title" onCancel={onClose}>
    <div className="character-decor" aria-hidden="true">
      <i className="d-note yellow" /><i className="d-note pink" /><i className="d-note mint" />
      <i className="d-paper p1" /><i className="d-paper p2" /><i className="d-paper p3" />
      <i className="d-pin red" /><i className="d-pin teal" /><i className="d-pin gold" />
      <i className="d-binder b1" /><i className="d-binder b2" /><i className="d-binder b3" />
    </div>
    <div className="character-layout">
      <header className="character-top">
        <button type="button" className="character-close" onClick={onClose} autoFocus>← Volver al menú</button>
        <h1 id="character-title"><span>Crear</span> <span>personaje</span></h1>
        <button type="button" className="character-random" onClick={shuffle}>Al azar <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="8.5" cy="15.5" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" /></svg></button>
      </header>
      <section className="character-stage" aria-label="Vista previa">
        <div className="character-rug" aria-hidden="true" />
        <div className="character-clipboard"><div className="character-paper"><div className="character-canvas" ref={host} /></div></div>
        {(!ready || previewError) && <p role={previewError ? 'alert' : 'status'} className="character-preview-message">
          {previewError || 'Cargando el personaje…'}
        </p>}
        <div className="character-badge">
          <label htmlFor="player-name">Tu nombre</label>
          <input id="player-name" value={name} maxLength={20} placeholder="Escribe tu nombre" required autoComplete="nickname" onChange={(event) => setName(cleanPlayerName(event.target.value))} />
        </div>
        <div className="character-view-controls" role="group" aria-label="Controles de vista">
          <button type="button" disabled={!ready} onClick={() => preview.current?.rotate(-Math.PI / 6)} aria-label="Girar a la izquierda">↶</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.rotate(Math.PI / 6)} aria-label="Girar a la derecha">↷</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.zoom(1.18)} aria-label="Alejar">−</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.zoom(1 / 1.18)} aria-label="Acercar">+</button>
        </div>
      </section>
      <section className="character-workbench">
        <div className="character-categories" role="group" aria-label="Categorías de vestuario">
          {characterCategories.map((item) => <button key={item} type="button" data-tab={item}
            aria-pressed={category === item} onClick={() => setCategory(item)}>{categoryLabels[item]}</button>)}
        </div>
        <div className="character-card">
          <div className="character-options">
            {showPalette && <div className="character-palette">
              <h2>{color === 'piel' ? 'Tono de piel' : 'Color'}</h2>
              <div className="character-swatches">
                {palette.map((hex, index) => <button key={hex} type="button"
                  style={{ backgroundColor: hex }} title={hex}
                  aria-label={color === 'piel' ? `Tono de piel ${index + 1}` : `Color ${hex}`}
                  aria-pressed={characterPieceColor(look, color) === hex}
                  onClick={() => setLook((current) => ({ ...current, colores: { ...current.colores, [color]: hex } }))} />)}
              </div>
            </div>}
            <div className="character-pieces" role="group" aria-label={categoryLabels[category]}>
              {characterCatalog[category].map((piece) => <button key={piece.id} type="button"
                aria-pressed={look[category] === piece.id}
                className={owned && !hasPiece(owned, category, piece.id) ? 'is-locked' : undefined}
                onClick={() => setLook((current) => selectCharacterPiece(current, category, piece.id))}>
                {images[piece.id] ? <img src={images[piece.id]} alt="" /> : <i className="character-piece-empty" aria-hidden="true" />}
                <span>{piece.nombre}{owned && !hasPiece(owned, category, piece.id) && <small>🔒 📎 {itemPrice(pieceItem(category, piece.id))}</small>}</span>
              </button>)}
            </div>
            <details className="character-import">
              <summary>Importar desde la demo</summary>
              <label htmlFor="character-recipe">Receta copiada</label>
              <textarea id="character-recipe" value={recipe} maxLength={2000}
                onChange={(event) => { setRecipe(event.target.value); setImportError(''); }} />
              <button type="button" className="character-secondary" disabled={!recipe.trim()} onClick={importLook}>Cargar receta</button>
              {importError && <p role="status">{importError}</p>}
            </details>
          </div>
        </div>
        <footer className="character-footer">
          {saveError && <p className="error-message" role="alert">{saveError}</p>}
          {!!locked.length && <p className="character-required" role="status">Te la estás probando: para guardar, quita lo que tiene 🔒 o consíguelo en la Tesorería.</p>}
          {!nameReady && <p className="character-required" role="status">Escribe tu nombre para poder guardar.</p>}
          <button type="button" className="primary character-save" disabled={!nameReady || !!locked.length} onClick={save}>Guardar personaje <span aria-hidden="true">↗</span></button>
        </footer>
      </section>
    </div>
  </dialog>;
}
