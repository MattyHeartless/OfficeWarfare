import { useEffect, useRef, useState } from 'react';
import { readCharacterLook } from '../assets/character-catalog';
import { isMusicMuted, setMusicMuted, startHomeMusic } from '../game/home-music';
import type { ReactNode } from 'react';
import { syncProfile } from '../network/account';

export function HomeSettings({ children, onClose }: { children: ReactNode; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="home-settings" aria-label="Configuraciones" onCancel={onClose}>{children}</dialog>;
}

function MuteButton() {
  const [muted, setMuted] = useState(isMusicMuted);
  function toggle() { const next = !muted; setMusicMuted(next); setMuted(next); syncProfile(); }
  return <button type="button" className="home-mute" onClick={toggle} aria-pressed={muted} aria-label={muted ? 'Activar la música' : 'Silenciar la música'} title={muted ? 'Activar la música' : 'Silenciar la música'}>
    <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span><small>{muted ? 'Música apagada' : 'Música'}</small>
  </button>;
}

/** Logo del menú: solo el nombre, con las letras crema y contorno azul del emblema. */
export function OfficeLogo() {
  return <h1 className="office-logo" aria-label="Office Warfare."><span aria-hidden="true">OfficeWarfare</span></h1>;
}

const entries = [
  { id: 'solo', label: 'Solo', icon: '◎', note: 'Tú y la oficina.', detail: 'Elige modo y mapa y recórrelo sin rivales.' },
  { id: 'grupo', label: 'En grupo', icon: '✦', note: 'Con tus compañeros de trabajo.', detail: 'En la sala eligen modo, mapa y ajustes.' },
] as const;

/** Los cajones del anaquel: cada uno es una opción del menú y su letrero se coloca sobre el frente del cajón 3D. */
const drawers = [
  { id: 'start', label: 'Iniciar partida', icon: '➜', mark: '↗' },
  { id: 'character', label: 'Crea tu godín', icon: '☺', mark: '＋' },
  { id: 'shop', label: 'Tesorería', icon: '📎', mark: '$' },
  { id: 'options', label: 'Configuraciones', icon: '⚙', mark: '≡' },
  { id: 'exit', label: 'Salir', icon: '⎋', mark: '' },
] as const;

/** Escena 3D de la pantalla inicial y, encima, un botón por cajón que sigue al cajón mientras se abre. */
function HomeStage({ revision, menu, hideGodin, onChoose, children }: { revision: string; menu: boolean; hideGodin: boolean; onChoose(id: typeof drawers[number]['id']): void; children?: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const lastSpots = useRef<{ x: number; y: number; width: number; height: number }[]>([]);
  const place = (button: HTMLButtonElement | null, spot?: { x: number; y: number; width: number; height: number }) => {
    if (!button || !spot) return;
    button.style.width = `${spot.width}px`; button.style.height = `${spot.height}px`; button.style.fontSize = `${Math.max(11, Math.min(spot.height * 0.58, spot.width / 13))}px`;
    button.style.transform = `translate(${spot.x - spot.width / 2}px, ${spot.y - spot.height / 2}px)`; button.style.opacity = '1';
  };
  const view = useRef<Awaited<ReturnType<typeof import('../game/home-scene').createHomeScene>> | null>(null);
  const [state, setState] = useState('Preparando tu escritorio…');
  useEffect(() => {
    let disposed = false;
    let scene: Awaited<ReturnType<typeof import('../game/home-scene').createHomeScene>> | undefined;
    const surface = host.current;
    if (!surface) return;
    // Un instante de espera: así, el montaje doble de React en desarrollo no crea dos motores gráficos.
    const timer = setTimeout(() => void import('../game/home-scene').then(async ({ createHomeScene }) => {
      const created = await createHomeScene(surface, readCharacterLook(), () => disposed);
      if (disposed) { created.dispose(); return; }
      scene = created; view.current = created; setState('');
      if (import.meta.env.DEV) (window as unknown as { __homeScene?: unknown }).__homeScene = created.scene;
      created.onFrame((spots) => { lastSpots.current = spots; spots.forEach((spot, i) => place(buttons.current[i] ?? null, spot)); });
    }).catch((error: unknown) => { if (disposed) return; console.error('No se pudo mostrar la pantalla inicial.', error); if (!disposed) setState('No se pudo preparar la pantalla inicial. Vuelve a abrir el menú.'); }), 0);
    return () => { clearTimeout(timer); disposed = true; view.current = null; scene?.dispose(); surface.replaceChildren(); };
  }, [revision]);
  useEffect(() => { view.current?.setGodinVisible(!hideGodin); }, [hideGodin, state]);
  return <div className="home-stage"><div className="home-stage-canvas" ref={host} />
    {state && <p className="home-stage-status" role="status">{state}</p>}
    {menu && <nav className="home-drawers" aria-label="Menú principal">
      {drawers.map((drawer, i) => <button key={drawer.id} ref={(element) => { buttons.current[i] = element; place(element, lastSpots.current[i]); }} className={`home-drawer home-drawer-${drawer.id}`} style={{ opacity: 0 }}
        onPointerEnter={() => view.current?.setOpen(i)} onPointerLeave={() => view.current?.setOpen(null)} onFocus={() => view.current?.setOpen(i)} onBlur={() => view.current?.setOpen(null)}
        onClick={() => onChoose(drawer.id)}><span aria-hidden="true">{drawer.icon}</span>{drawer.label}{drawer.mark && <b aria-hidden="true">{drawer.mark}</b>}</button>)}
    </nav>}
    {children}
  </div>;
}

interface Props {
  selecting: boolean; name: string; revision: string;
  children?: ReactNode;
  blocked?: boolean;
  /** Oculta al godín del escritorio (el creador de personajes muestra el suyo). */
  hideGodin?: boolean;
  onStart(): void; onBack(): void; onCharacter(): void; onSwitch(): void; onShop(): void; onOptions(): void; onExit(): void;
}
export function HomeMenu({ selecting, name, revision, onStart, onBack, onCharacter, onSwitch, onShop, onOptions, onExit, children, blocked, hideGodin = false }: Props) {
  const panel = useRef<HTMLElement>(null);
  const previous = useRef(selecting);
  useEffect(() => startHomeMusic(), []);
  useEffect(() => {
    if (previous.current !== selecting) panel.current?.querySelector<HTMLButtonElement>(selecting ? '.home-actions button' : '.home-drawer')?.focus();
    previous.current = selecting;
  }, [selecting]);
  function select(entry: typeof entries[number]['id']) {
    const url = new URL(location.href);
    url.searchParams.set('map', 'office-tower'); url.searchParams.set('entrada', entry);
    location.assign(url);
  }
  const choose = (id: typeof drawers[number]['id']) => ({ start: onStart, character: onCharacter, shop: onShop, options: onOptions, exit: onExit })[id]();
  const showDrawers = !children && !selecting;
  return <section className="office-home" ref={panel} aria-label="Menú principal" inert={blocked} aria-hidden={blocked || undefined}>
    <HomeStage revision={revision} menu={showDrawers} hideGodin={hideGodin} onChoose={choose} />
    <MuteButton key={revision} />
    <div className="home-title"><OfficeLogo /></div>
    <div className="home-name"><small>{name ? 'TURNO DE' : 'CREA TU GODÍN PARA ENTRAR'}</small>{name && <strong>{name}</strong>}<button type="button" onClick={onSwitch}>⇄ Cambiar godín</button></div>
    {!showDrawers && <div className="home-actions">
      {children ? <div className="mode-folder setup-folder menu-panel">{children}</div> : <div className="mode-folder menu-panel" data-open="true" aria-label="Seleccionar modo de juego">
        <div className="folder-heading"><button className="folder-back" onClick={onBack} aria-label="Volver al menú principal">←</button><h2>Elige tu turno</h2></div>
        {entries.map(item => <button className="office-mode" key={item.id} onClick={() => select(item.id)}><span className="mode-stamp" aria-hidden="true">{item.icon}</span><span><strong>{item.label}</strong><small>{item.note}</small><small>{item.detail}</small></span><b aria-hidden="true">↗</b></button>)}
      </div>}
    </div>}
  </section>;
}
