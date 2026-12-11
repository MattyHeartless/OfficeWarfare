import { useEffect, useState } from 'react';
import { canBind, conflicts, defaultBindings, keyActions, keyLabel, normalizeCode, rebind, setBindings } from '../game/key-bindings';
import type { KeyAction } from '../game/key-bindings';
import { useBindings } from './useBindings';

const groups = [['general', 'Moverte y generales'], ['combat', 'Armas y arrojables'], ['prop', 'Prop Hunt (disfrazado)']] as const;

/** Elegir las teclas: se toca una acción y luego la tecla o el botón del mouse que se quiere. */
export function KeySettings({ onBack }: { onBack(): void }) {
  const bindings = useBindings(), clashing = conflicts(bindings);
  const [waiting, setWaiting] = useState<KeyAction | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!waiting) return;
    // En captura, antes que los menús: así Escape solo cancela y la tecla elegida no hace otra cosa.
    const stop = (event: Event) => { event.preventDefault(); event.stopPropagation(); };
    const take = (code: string) => {
      if (!canBind(code)) { setNote('Esa tecla la usa el navegador. Elige otra.'); return; }
      setBindings(rebind(bindings, waiting, code)); setWaiting(null); setNote('');
    };
    const key = (event: KeyboardEvent) => {
      stop(event);
      if (event.code === 'Escape') { setWaiting(null); setNote(''); } else take(normalizeCode(event.code));
    };
    const mouse = (event: MouseEvent) => {
      stop(event);
      if (event.button > 2) return;
      // El clic que completa este botón no debe volver a pulsar lo que haya debajo.
      window.addEventListener('click', stop, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', stop, true), 300);
      take(`Mouse${event.button}`);
    };
    window.addEventListener('keydown', key, true); window.addEventListener('mousedown', mouse, true); window.addEventListener('contextmenu', stop, true);
    return () => {
      window.removeEventListener('keydown', key, true); window.removeEventListener('mousedown', mouse, true);
      window.setTimeout(() => window.removeEventListener('contextmenu', stop, true), 100);
    };
  }, [waiting, bindings]);

  return <div className="view-options key-settings">
    <h2>Teclas</h2>
    <p className="key-help" role="status">{note || (waiting ? 'Presiona la tecla o el botón del mouse · Esc cancela' : 'Toca una acción para cambiar su tecla.')}</p>
    {groups.map(([group, title]) => <fieldset key={group}>
      <legend>{title}</legend>
      {keyActions.filter((action) => action.group === group).map((action) => <button key={action.id} type="button" className={`key-row${waiting === action.id ? ' is-waiting' : ''}${clashing.has(action.id) ? ' is-clash' : ''}`}
        onClick={() => { setWaiting(action.id); setNote(''); }}>
        <span>{action.label}{clashing.has(action.id) && ' (repetida)'}</span><kbd>{waiting === action.id ? '…' : keyLabel(bindings[action.id])}</kbd></button>)}
    </fieldset>)}
    <button type="button" className="key-reset" onClick={() => { setWaiting(null); setNote(''); setBindings(defaultBindings); }}>Restaurar teclas de fábrica</button>
    <button type="button" className="primary" onClick={onBack}>Volver <span>←</span></button>
  </div>;
}
