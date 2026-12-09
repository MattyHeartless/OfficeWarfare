import { useEffect, useRef, useState } from 'react';
import type { MapId } from '@office/game-config/maps';
import { maps } from '@office/game-config/maps';
import { readCharacterLook } from '../assets/character-catalog';
import type { createLobbyPreview } from '../game/lobby-preview';
import { isMusicMuted, setMusicMuted, startHomeMusic } from '../game/home-music';
import { playUiSound, preloadUiSounds } from '../game/ui-sounds';
import type { ReactNode } from 'react';

/** Sonidos de los botones: un toque suave al pasar el mouse y un clic al presionar (más marcado en iniciar y elegir modo). */
export function useUiSounds() {
  const hovered = useRef<Element | null>(null);
  useEffect(() => { void preloadUiSounds(); }, []);
  return {
    onPointerOver(event: React.PointerEvent) {
      const button = (event.target as Element).closest('button');
      if (button === hovered.current) return;
      hovered.current = button;
      if (button && !button.disabled) playUiSound('hover');
    },
    onPointerLeave() { hovered.current = null; },
    onClick(event: React.MouseEvent) {
      const button = (event.target as Element).closest('button');
      if (!button || button.disabled) return;
      playUiSound(button.matches('.office-gold, .office-mode') ? 'start' : 'click');
    },
  };
}

export function HomeSettings({ children, onClose }: { children: ReactNode; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sounds = useUiSounds();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="home-settings" aria-label="Configuraciones" onCancel={onClose} {...sounds}>{children}</dialog>;
}

function MuteButton() {
  const [muted, setMuted] = useState(isMusicMuted);
  function toggle() { const next = !muted; setMusicMuted(next); setMuted(next); }
  return <button type="button" className="home-mute" onClick={toggle} aria-pressed={muted} aria-label={muted ? 'Activar la música' : 'Silenciar la música'} title={muted ? 'Activar la música' : 'Silenciar la música'}>
    <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span><small>{muted ? 'Música apagada' : 'Música'}</small>
  </button>;
}

export function OfficeLogo() {
  return <h1 className="office-logo" aria-label="Office Warfare.">
    <svg viewBox="0 0 220 125" aria-hidden="true"><path d="M34 95 16 55 42 42 56 14 93 25 125 8 145 29 181 20 185 53 210 75 186 104 112 117Z" fill="#f7ce69" stroke="#68452d" strokeWidth="5" />
      <path d="m54 77 20-37 82 6 20 23-14 12-85-3Z" fill="#e66c4e" stroke="#553b32" strokeWidth="5" /><path d="m54 80 110 2 16-14 5 20-20 15-116-3Z" fill="#4c9fbd" stroke="#344c55" strokeWidth="5" /><path d="m78 43 8-14 24 2 7 14" fill="#416b80" stroke="#344c55" strokeWidth="5" /><path d="m63 80 7-13 82 5-3 10" fill="#f9e9c4" stroke="#553b32" strokeWidth="4" /><path d="m133 41-8 43m17-42-8 43" stroke="#3a4350" strokeWidth="5" /><path d="M31 22 47 45m141-31-20 28" stroke="#f5b02e" strokeWidth="9" strokeLinecap="round" /></svg>
    <span>Office<span>Warfare</span></span>
  </h1>;
}

const modes = [
  { id: 'office-tower', label: 'Todos contra todos', icon: '✦', note: 'Cada godín por su cuenta.', detail: 'Gana por eliminaciones o tiempo.' },
  { id: 'office-tower-props', label: 'Prop Hunt', icon: '▣', note: 'Aquí hasta la silla se esconde.', detail: 'Escóndete como objeto o sal a cazar.' },
  { id: 'corporate-floor-practice', label: 'Práctica', icon: '◎', note: 'Conoce tu lugar de trabajo.', detail: 'Recorre la oficina y prueba las armas.' },
] as const;

function GodinPreview({ revision }: { revision: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState('Preparando a tu godín…');
  useEffect(() => {
    let disposed = false;
    let preview: Awaited<ReturnType<typeof createLobbyPreview>> | undefined;
    const surface = host.current;
    if (!surface) return;
    void import('../game/lobby-preview').then(async ({ createLobbyPreview }) => {
      const view = await createLobbyPreview(surface, undefined, true);
      if (disposed) { view.dispose(); return; }
      preview = view; view.show([{ id: 'home', look: readCharacterLook() }]); setState('');
    }).catch((error: unknown) => { console.error('No se pudo mostrar a tu godín.', error); if (!disposed) setState('No se pudo mostrar a tu godín. Vuelve a abrir el menú.'); });
    return () => { disposed = true; preview?.dispose(); };
  }, [revision]);
  return <div className="home-godin"><div className="home-godin-shadow" /><div className="home-godin-canvas" ref={host} />{state && <p role="status">{state}</p>}</div>;
}

interface Props {
  selecting: boolean; name: string; revision: string; map: MapId; floor: string; ready: boolean;
  children?: ReactNode;
  blocked?: boolean;
  onStart(): void; onBack(): void; onCharacter(): void; onOptions(): void;
}
export function HomeMenu({ selecting, name, revision, map, floor, ready, onStart, onBack, onCharacter, onOptions, children, blocked }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(selecting);
  useEffect(() => startHomeMusic(), []);
  const sounds = useUiSounds();
  useEffect(() => {
    if (previous.current !== selecting) panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    previous.current = selecting;
  }, [selecting]);
  function select(id: MapId) {
    const url = new URL(location.href);
    url.searchParams.set('map', id); url.searchParams.set('entrada', id === 'corporate-floor-practice' ? 'solo' : 'grupo');
    location.assign(url);
  }
  return <section className="office-home" aria-label="Menú principal" inert={blocked} aria-hidden={blocked || undefined} {...sounds}>
    <div className="home-scenery" aria-hidden="true" />
    <MuteButton />
    <div className="home-person"><GodinPreview revision={revision} /><div className="employee-badge"><span className="badge-avatar" aria-hidden="true">☺</span><div><strong>{name || 'Tu próximo godín'}</strong><span>{name ? 'LISTO PARA EL TURNO' : 'CREA TU GODÍN PARA ENTRAR'}</span></div><i aria-hidden="true">☕</i></div></div>
    <div className="home-actions" ref={panel}><OfficeLogo />
      {children ? <div className="mode-folder setup-folder menu-panel">{children}</div> : !selecting ? <nav className="office-buttons menu-panel" aria-label="Menú principal" data-open="true">
        <button className="office-button office-gold" onClick={onStart}><span aria-hidden="true">➜</span>Iniciar partida<b aria-hidden="true">↗</b></button>
        <button className="office-button office-blue" onClick={onCharacter}><span aria-hidden="true">☺</span>Crea tu godín<b aria-hidden="true">＋</b></button>
        <button className="office-button office-coral" onClick={onOptions}><span aria-hidden="true">⚙</span>Configuraciones<b aria-hidden="true">≡</b></button>
      </nav> : <div className="mode-folder menu-panel" data-open="true" aria-label="Seleccionar modo de juego">
        <div className="folder-heading"><button className="folder-back" onClick={onBack} aria-label="Volver al menú principal">←</button><h2>Elige tu turno</h2></div>
        {modes.map(item => <button className="office-mode" key={item.id} onClick={() => select(item.id)}><span className="mode-stamp" aria-hidden="true">{item.icon}</span><span><strong>{item.label}</strong><small>{item.note}</small><small>{item.detail}</small></span><b aria-hidden="true">↗</b></button>)}
      </div>}
      {!selecting && !children && <p className="desk-note">La junta puede esperar.<br /><strong>La partida, no.</strong></p>}
    </div>
    <div className="home-location"><i aria-hidden="true">●</i><div><small>{ready ? 'HOY TRABAJAMOS EN' : 'PREPARANDO LA OFICINA…'}</small><strong>{maps[map].name}</strong><span>{floor}</span></div></div>
  </section>;
}
