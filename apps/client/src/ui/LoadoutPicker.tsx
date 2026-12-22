import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanLoadout, loadoutLimits, weaponCategory, weaponSlots } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import { mugPreview, weaponNames, weaponPreview } from '../assets/weapon-previews';
import './character-creator.css';
import './cabinet.css';

const storageKey = 'ow.loadout.v1';
const remembered = (): WeaponId[] => {
  try { const value = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as unknown; return Array.isArray(value) ? weaponSlots.filter((id) => value.includes(id)) : []; }
  catch { return []; }
};

/** El Archivero: botón de la sala de espera que abre la ventana para armar tu equipo, solo con lo que tienes. El servidor valida. */
export function LoadoutPicker({ owned, loadout, onChange }: { owned?: readonly WeaponId[] | undefined; loadout?: readonly WeaponId[] | undefined; onChange(weapons: WeaponId[]): void }) {
  const restored = useRef(false);
  const [open, setOpen] = useState(false);
  // El último equipo que armaste se vuelve a pedir al entrar a otra sala.
  useEffect(() => {
    if (restored.current || !loadout) return;
    restored.current = true;
    const saved = remembered();
    if (saved.length) onChange(saved);
  }, [loadout]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!loadout) return null;
  const available = owned ?? weaponSlots;

  function pick(id: WeaponId) {
    const chosen = [...loadout!], category = weaponCategory(id), same = chosen.filter((item) => weaponCategory(item) === category);
    let next: WeaponId[];
    if (chosen.includes(id)) next = chosen.filter((item) => item !== id);
    // Con el cupo lleno, la nueva reemplaza a la última de su tipo.
    else next = [...chosen.filter((item) => same.length < loadoutLimits[category] || item !== same.at(-1)), id];
    const valid = cleanLoadout(next, available);
    try { localStorage.setItem(storageKey, JSON.stringify(valid)); } catch { /* sin almacenamiento */ }
    onChange(valid);
  }

  const card = (id: WeaponId) => <button key={id} type="button" aria-pressed={loadout.includes(id)} onClick={() => pick(id)}>
    <img src={weaponPreview(id)} alt="" /><span>{weaponNames[id]}</span></button>;
  const drawer = (category: 'ranged' | 'melee', title: string) => <section className="cabinet-drawer" aria-label={title}>
    <h2>{title} <small>{loadout.filter((id) => weaponCategory(id) === category).length}/{loadoutLimits[category]}</small></h2>
    <p className="cabinet-help">{category === 'ranged'
      ? <>Tu gafete autoriza <b>2 herramientas</b>. <b>Para dar de baja una, toca la que tiene ✓</b> (la pistola también se devuelve) y luego solicita otra. Recursos Humanos exige quedarse con al menos una.</>
      : <>El reglamento permite <b>1</b> por escritorio. Toca la que tiene ✓ si hoy prefieres llegar con las manos vacías.</>}</p>
    <div className="character-pieces">{weaponSlots.filter((id) => weaponCategory(id) === category && available.includes(id)).map(card)}</div>
    {!available.some((id) => weaponCategory(id) === category) && <p>Sin existencias a tu nombre: haz tu requisición en la Tesorería.</p>}
  </section>;

  return <>
    <button type="button" className="cabinet-button" onClick={() => setOpen(true)}>
      <span aria-hidden="true">🗄️</span>
      <span><b>Archivero</b><small>{loadout.map((id) => weaponNames[id]).join(' · ')}</small></span>
    </button>
    {open && createPortal(<Cabinet onClose={() => setOpen(false)}>
      {drawer('ranged', 'De rango')}
      <section className="cabinet-drawer" aria-label="Arrojables">
        <h2>Arrojables <small>1/1</small></h2>
        <div className="character-pieces"><button type="button" aria-pressed="true"><img src={mugPreview} alt="" /><span>Taza</span></button></div>
        <p>El garrafón es propiedad de la empresa: no se solicita, se toma de la oficina.</p>
      </section>
      {drawer('melee', 'Cuerpo a cuerpo')}
    </Cabinet>, document.body)}
  </>;
}

function Cabinet({ children, onClose }: { children: React.ReactNode; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog className="character-creator cabinet" ref={dialog} aria-labelledby="cabinet-title" onCancel={onClose}>
    <div className="treasury-layout">
      <div className="character-top">
        <button type="button" className="character-close" onClick={onClose} autoFocus>← Volver a la sala</button>
        <h1 id="cabinet-title"><span>El</span> <span>Archivero</span></h1>
      </div>
      <div className="character-card"><div className="character-options">{children}</div></div>
      <button type="button" className="primary character-save cabinet-done" onClick={onClose}>Guardar equipo <span aria-hidden="true">↗</span></button>
    </div>
  </dialog>;
}
