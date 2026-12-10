import { useEffect, useRef, useState } from 'react';
import { maxGodines, readRoster, writeRoster } from '../assets/godin-roster';
import type { createCharacterPreview } from '../game/character-preview';
import './character-creator.css';

/** Tus godines guardados, con el mismo escritorio del creador: ver, usar, editar, borrar o hacer uno nuevo. */
export function GodinPicker({ onClose, onNew, onEdit, onChanged }: { onClose(): void; onNew(): void; onEdit(): void; onChanged(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<Awaited<ReturnType<typeof createCharacterPreview>> | null>(null);
  const [roster, setRoster] = useState(readRoster);
  const [selected, setSelected] = useState(roster.active);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const chosen = roster.list[selected];

  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  useEffect(() => {
    const surface = host.current;
    if (!surface) return;
    const controller = new AbortController();
    void import('../game/character-preview').then(async ({ createCharacterPreview }) => {
      controller.signal.throwIfAborted();
      const view = await createCharacterPreview(surface, controller.signal);
      if (controller.signal.aborted) { view.dispose(); return; }
      preview.current = view; setReady(true);
    }).catch((error: unknown) => { if (!controller.signal.aborted) { console.error('No se pudo mostrar a tus godines.', error); setFailed(true); } });
    return () => { controller.abort(); preview.current?.dispose(); preview.current = null; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { setImages(roster.list.map((godin) => preview.current?.portrait(godin.look) ?? '')); }
    catch (error) { console.warn('No se pudieron generar los retratos.', error); }
  }, [ready, roster]);
  useEffect(() => { if (ready && chosen) preview.current?.dress(chosen.look); }, [ready, chosen, images]);

  function use() { writeRoster({ ...roster, active: selected }); onChanged(); onClose(); }
  function edit() { writeRoster({ ...roster, active: selected }); onChanged(); onEdit(); }
  function remove() {
    if (!confirming) { setConfirming(true); return; }
    const list = roster.list.filter((_, index) => index !== selected);
    const active = roster.active > selected ? roster.active - 1 : Math.min(roster.active, list.length - 1);
    writeRoster({ active, list }); setRoster({ active, list }); setSelected(active); setConfirming(false); onChanged();
  }

  return <dialog className="character-creator" ref={dialog} aria-labelledby="picker-title" onCancel={onClose}>
    <div className="character-decor" aria-hidden="true">
      <i className="d-note yellow" /><i className="d-note pink" /><i className="d-note mint" />
      <i className="d-paper p1" /><i className="d-paper p2" /><i className="d-paper p3" />
      <i className="d-pin red" /><i className="d-pin teal" /><i className="d-pin gold" />
      <i className="d-binder b1" /><i className="d-binder b2" /><i className="d-binder b3" />
    </div>
    <div className="character-layout">
      <header className="character-top">
        <button type="button" className="character-close" onClick={onClose} autoFocus>← Volver al menú</button>
        <h1 id="picker-title"><span>Cambiar</span> <span>godín</span></h1>
        <button type="button" className="character-random" disabled={roster.list.length >= maxGodines} onClick={onNew} title={roster.list.length >= maxGodines ? `Máximo ${maxGodines}: borra uno primero` : undefined}>Nuevo godín ＋</button>
      </header>
      <section className="character-stage" aria-label="Vista previa">
        <div className="character-clipboard"><div className="character-paper"><div className="character-canvas" ref={host} /></div></div>
        {(!ready || failed) && <p role={failed ? 'alert' : 'status'} className="character-preview-message">{failed ? 'No se pudo abrir la vista 3D.' : 'Cargando tus godines…'}</p>}
        {chosen && <div className="character-badge"><label>Nombre</label><strong className="picker-name">{chosen.name}</strong></div>}
        <div className="character-view-controls" role="group" aria-label="Controles de vista">
          <button type="button" disabled={!ready} onClick={() => preview.current?.rotate(-Math.PI / 6)} aria-label="Girar a la izquierda">↶</button>
          <button type="button" disabled={!ready} onClick={() => preview.current?.rotate(Math.PI / 6)} aria-label="Girar a la derecha">↷</button>
        </div>
      </section>
      <section className="character-workbench">
        <div className="character-card">
          <div className="character-options">
            <h2 className="picker-count">Guardados {roster.list.length} de {maxGodines}</h2>
            <div className="character-pieces" role="group" aria-label="Godines guardados">
              {roster.list.map((godin, index) => <button key={`${index}-${godin.name}`} type="button" aria-pressed={selected === index}
                onClick={() => { setSelected(index); setConfirming(false); }}>
                {images[index] ? <img src={images[index]} alt="" /> : <i className="character-piece-empty" aria-hidden="true" />}
                <span>{godin.name}{index === roster.active && <small className="picker-current">en uso</small>}</span>
              </button>)}
            </div>
            {!roster.list.length && <p>Todavía no tienes godines. Crea el primero.</p>}
          </div>
        </div>
        <footer className="character-footer">
          <div className="picker-actions">
            <button type="button" className="character-secondary" disabled={!chosen} onClick={edit}>Editar</button>
            <button type="button" className="character-secondary picker-delete" disabled={!chosen || roster.list.length < 2} onClick={remove}>{confirming ? `¿Seguro? Borrar a ${chosen?.name}` : 'Borrar'}</button>
          </div>
          <button type="button" className="primary character-save" disabled={!chosen} onClick={use}>Usar este godín <span aria-hidden="true">↗</span></button>
        </footer>
      </section>
    </div>
  </dialog>;
}
