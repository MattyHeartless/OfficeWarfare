import { useEffect, useRef, useState } from 'react';
import {
  characterCatalog, characterCategories, characterPieceColor, characterStorageKey, fabricColors,
  cleanPlayerName, parseCharacterLook, playerNameStorageKey, randomCharacterLook, readCharacterLook, readPlayerName, selectCharacterPiece, skinColors,
} from '../assets/character-catalog';
import type { CharacterCategory, CharacterColor } from '../assets/character-catalog';
import type { createCharacterPreview } from '../game/character-preview';
import './character-creator.css';

const categoryLabels: Record<CharacterCategory, string> = {
  cabeza: 'Cabeza', torso: 'Torso', piernas: 'Pantalón', zapatos: 'Calzado', accesorio: 'Accesorios',
};

export function CharacterCreator({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<Awaited<ReturnType<typeof createCharacterPreview>> | null>(null);
  const [look, setLook] = useState(readCharacterLook);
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
  function save() {
    if (!nameReady) return;
    try {
      localStorage.setItem(characterStorageKey, JSON.stringify(look));
      localStorage.setItem(playerNameStorageKey, name.trim());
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
    <div className="character-layout">
      <section className="character-stage" aria-label="Vista previa">
        <div className="character-canvas" ref={host} />
        <button type="button" className="character-close" onClick={onClose} autoFocus>← Volver al menú</button>
        {(!ready || previewError) && <p role={previewError ? 'alert' : 'status'} className="character-preview-message">
          {previewError || 'Cargando el personaje…'}
        </p>}
        <div className="character-view-controls" role="group" aria-label="Controles de vista">
          <button type="button" disabled={!ready} onClick={() => preview.current?.rotate(-Math.PI / 6)} aria-label="Girar a la izquierda">↶</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.rotate(Math.PI / 6)} aria-label="Girar a la derecha">↷</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.zoom(1.18)} aria-label="Alejar">−</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.zoom(1 / 1.18)} aria-label="Acercar">+</button>
        </div>
      </section>
      <section className="character-workbench">
        <header className="character-heading">
          <h1 id="character-title">Crear personaje</h1>
          <button type="button" className="character-secondary" onClick={() => setLook(randomCharacterLook())}>Al azar</button>
        </header>
        <div className="character-name">
          <label htmlFor="player-name">Tu nombre</label>
          <input id="player-name" value={name} maxLength={20} placeholder="Escribe tu nombre" required autoComplete="nickname" onChange={(event) => setName(cleanPlayerName(event.target.value))} />
        </div>
        <div className="character-categories" role="group" aria-label="Categorías de vestuario">
          {characterCategories.map((item) => <button key={item} type="button"
            aria-pressed={category === item} onClick={() => setCategory(item)}>{categoryLabels[item]}</button>)}
        </div>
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
              onClick={() => setLook((current) => selectCharacterPiece(current, category, piece.id))}>
              {images[piece.id] && <img src={images[piece.id]} alt="" />}
              <span>{piece.nombre}</span>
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
        <footer className="character-footer">
          {saveError && <p className="error-message" role="alert">{saveError}</p>}
          {!nameReady && <p className="character-required" role="status">Escribe tu nombre para poder guardar.</p>}
          <button type="button" className="primary" disabled={!nameReady} onClick={save}>Guardar personaje <span aria-hidden="true">↗</span></button>
        </footer>
      </section>
    </div>
  </dialog>;
}
