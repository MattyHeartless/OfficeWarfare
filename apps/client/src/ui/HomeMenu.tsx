import { useEffect, useRef, useState } from 'react';
import { readCharacterLook } from '../assets/character-catalog';
import { isMusicMuted, setMusicMuted } from '../game/home-music';
import logoUrl from '../../../../assets/optimized/ui/logo-office-warfare.webp?url';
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
  return <button type="button" className="home-mute" onClick={toggle} aria-pressed={muted} aria-label={muted ? 'Activar el sonido de oficina' : 'Silenciar el sonido de oficina'} title={muted ? 'Activar la música' : 'Silenciar la música'}>
    <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span><small>{muted ? 'Sonido apagado' : 'Sonido'}</small>
  </button>;
}

/** Logo del menú: solo el nombre, con las letras crema y contorno azul del emblema. */
export function OfficeLogo() {
  return <h1 className="office-logo"><img src={logoUrl} alt="Office Warfare." width={1251} height={270} /></h1>;
}

/** Los cajones del anaquel: cada uno es una opción del menú y su letrero se coloca sobre el frente del cajón 3D. */
const drawers = [
  { id: 'start', label: 'Iniciar partida', icon: '➜', mark: '↗' },
  { id: 'character', label: 'Crea tu godín', icon: '☺', mark: '＋' },
  { id: 'shop', label: 'Tesorería', icon: '📎', mark: '$' },
  { id: 'options', label: 'Configuraciones', icon: '⚙', mark: '≡' },
  { id: 'exit', label: 'Salir', icon: '⎋', mark: '' },
] as const;

/** Escena 3D de la pantalla inicial y, encima, un botón por cajón que sigue al cajón mientras se abre. */
function HomeStage({ revision, menu, rooms, hideGodin, onArrive, onChoose, children }: { revision: string; menu: boolean; rooms: boolean; hideGodin: boolean; onArrive(): void; onChoose(id: typeof drawers[number]['id']): void; children?: ReactNode }) {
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
  const seenDesk = useRef(false);
  useEffect(() => {
    let disposed = false;
    let scene: Awaited<ReturnType<typeof import('../game/home-scene').createHomeScene>> | undefined;
    const surface = host.current;
    if (!surface) return;
    // Al cambiar de godín la escena se rehace: al estar lista hay que volver a decirle dónde debe estar (sin carrera).
    setState('Preparando tu escritorio…'); seenDesk.current = false;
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
  // Si la pantalla ya estaba en las salas cuando la escena terminó de cargar (enlace directo), no hay carrera: se aparece ahí.
  const failed = state.startsWith('No se pudo');
  useEffect(() => {
    if (failed) { if (rooms) onArrive(); return; }
    const scene = view.current;
    if (!scene) return;
    if (rooms) scene.goToRooms(!seenDesk.current, onArrive);
    else { scene.goHome(); seenDesk.current = true; }
  }, [rooms, state]); // eslint-disable-line react-hooks/exhaustive-deps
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
  /** En las salas (tras «Iniciar partida»); si no, en el escritorio. */
  rooms: boolean; name: string; revision: string;
  children?: ReactNode;
  blocked?: boolean;
  /** Oculta al godín del escritorio (el creador de personajes muestra el suyo). */
  hideGodin?: boolean;
  onStart(): void; onCharacter(): void; onSwitch(): void; onShop(): void; onOptions(): void; onExit(): void;
}
export function HomeMenu({ rooms, name, revision, onStart, onCharacter, onSwitch, onShop, onOptions, onExit, children, blocked, hideGodin = false }: Props) {
  const panel = useRef<HTMLElement>(null);
  const previous = useRef(rooms);
  // El panel de salas aparece cuando el godín termina de llegar.
  const [arrived, setArrived] = useState(false);
  useEffect(() => { if (!rooms) setArrived(false); }, [rooms]);
  useEffect(() => {
    if (previous.current !== rooms) panel.current?.querySelector<HTMLButtonElement>(rooms ? '.home-actions button' : '.home-drawer')?.focus();
    if (!rooms || arrived) previous.current = rooms;
  }, [rooms, arrived]);
  const choose = (id: typeof drawers[number]['id']) => ({ start: onStart, character: onCharacter, shop: onShop, options: onOptions, exit: onExit })[id]();
  return <section className={`office-home ${rooms ? 'is-rooms' : ''}`} ref={panel} aria-label="Menú principal" inert={blocked} aria-hidden={blocked || undefined}>
    <HomeStage revision={revision} menu={!rooms} rooms={rooms} hideGodin={hideGodin} onArrive={() => setArrived(true)} onChoose={choose} />
    <MuteButton key={revision} />
    <div className="home-title"><OfficeLogo /></div>
    {!rooms && <div className="home-name"><small>{name ? 'TURNO DE' : 'CREA TU GODÍN PARA ENTRAR'}</small>{name && <strong>{name}</strong>}<button type="button" onClick={onSwitch}>⇄ Cambiar godín</button></div>}
    {rooms && arrived && <div className="home-actions">{children}</div>}
  </section>;
}
