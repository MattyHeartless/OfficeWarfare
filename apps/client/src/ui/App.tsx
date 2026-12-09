import { maps, mapIds, isTower, towerData } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { useEffect, useRef, useState } from 'react';

import { defaultViewSettings, networkConfig } from '@office/game-config';

import type { ViewSettings } from '@office/game-config';

import type { CombatHUD } from '../game/combat-presentation';

import type { GameSession } from '../game/game-session';
import type { HuntHUD } from '../game/hunt-presentation';
import { HuntOverlay, HuntBlind } from './HuntOverlay';
import { HuntScoreboard } from './HuntScoreboard';
import { Lobby } from './Lobby';
import { Podium } from './Podium';
import { ScoreTable } from './ScoreTable';
import { ViewOptions } from './ViewOptions';

import type { Diagnostics } from '../game/performance-monitor';

import { CharacterCreator } from './CharacterCreator';

import { localNetworkStatus } from '../network/network-status';

import type { NetworkStatus } from '../network/network-status';

import { hasPlayableCharacter, readPlayerName } from '../assets/character-catalog';
import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';

const connectionLabels = { local: 'Práctica local', connecting: 'Conectando…', connected: 'En sala', reconnecting: 'Reconectando…', disconnected: 'Sin conexión' } as const;

const params = new URLSearchParams(location.search);
const requestedMap = params.get('map');
// Con ?map= o ?entrada= se salta la portada y se abre directo la preparación.
const startedInSetup = params.has('map') || params.has('entrada');
const gameModes: { id: MapId; name: string; text: string }[] = [
  { id: 'office-tower', name: 'Shooter · todos contra todos', text: 'Edificio de 6 pisos. Dispara a quien veas.' },
  { id: 'office-tower-props', name: 'Prop Hunt', text: 'Escóndete como un objeto de la oficina o caza a quien lo haga.' },
  { id: 'corporate-floor-practice', name: 'Práctica · piso corporativo', text: 'Recorre los pasillos y prueba el arma.' },
];
const selectedMap: MapId = mapIds.find((id) => id === requestedMap) ?? 'office-tower';
const inTower = isTower(selectedMap), propHunt = selectedMap === 'office-tower-props';
export function App() {

  const canvasRef = useRef<HTMLDivElement>(null);

  const session = useRef<GameSession | null>(null);

  const [area, setArea] = useState(0);
  const [combat, setCombat] = useState<CombatHUD | null>(null);
  const [hunt, setHunt] = useState<HuntHUD | null>(null);

  const [ready, setReady] = useState(false);

  const [locked, setLocked] = useState(false);

  const [started, setStarted] = useState(false);

  const [error, setError] = useState('');

  const [fatal, setFatal] = useState(false);

  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);

  const [settings, setSettings] = useState<ViewSettings>({ ...defaultViewSettings });

  const [creatingCharacter, setCreatingCharacter] = useState(false);
  // El personaje se guarda en este navegador; sin guardar, todos salen con el predeterminado.
  const [hasCharacter, setHasCharacter] = useState(hasPlayableCharacter);

  const [mode, setMode] = useState<'solo' | 'group'>(params.get('entrada') === 'grupo' ? 'group' : 'solo');
  const [step, setStep] = useState<'home' | 'setup'>(startedInSetup ? 'setup' : 'home');

  const [guestName, setGuestName] = useState(readPlayerName);

  const [network, setNetwork] = useState<NetworkStatus>(localNetworkStatus);

  useEffect(() => {

    const canvas = canvasRef.current;

    if (!canvas) return;

    let disposed = false;

    void import('../game/game-session').then(({ createGameSession }) => createGameSession(canvas, {

      onArea: (value) => { if (!disposed) setArea(value); },
      onCombat: (value) => { if (!disposed) setCombat(value); },
      onHunt: (value) => { if (!disposed) setHunt(value); },

      onLock: (value) => { if (!disposed) { setLocked(value); if (value) { setStarted(true); setError(''); } } },

      onError: (message) => { if (!disposed) setError(message); },

      onDiagnostics: (value) => { if (!disposed) setDiagnostics(value); },

      onNetwork: (value) => { if (!disposed) { setNetwork(value); if (value.phase !== 'local') { setMode('group'); setStep('setup'); } } }

    }, selectedMap)).then((game) => {

      if (disposed) { game.dispose(); return; }

      session.current = game; setReady(true);

    }).catch((cause: unknown) => {

      console.error('No se pudo iniciar la arena.', cause);

      if (!disposed) { setFatal(true); setError(cause instanceof Error ? cause.message : String(cause)); }

    });

    return () => { disposed = true; session.current?.dispose(); session.current = null; };

  }, []);

  useEffect(() => { session.current?.setSettings(settings); }, [settings, ready]);

  function update<K extends keyof ViewSettings>(key: K, value: ViewSettings[K]) { setSettings((current) => ({ ...current, [key]: value })); }

  const pending = network.phase === 'connecting' || network.phase === 'reconnecting';

  const inRoom = network.phase === 'connected';
  const inLobby = inRoom && network.lobby?.phase === 'lobby';
  const inResults = inRoom && network.lobby?.phase === 'results';
  const [showScores, setShowScores] = useState(false);
  useEffect(() => {
    const key = (down: boolean) => (event: KeyboardEvent) => { if (event.code === 'Tab' && locked) { event.preventDefault(); setShowScores(down); } };
    const down = key(true), up = key(false);
    if (!locked) setShowScores(false);
    document.addEventListener('keydown', down); document.addEventListener('keyup', up);
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); };
  }, [locked]);

  async function enter() {

    setError('');
    // Sin personaje y nombre no se entra: se abre el creador.
    if (!hasCharacter) { setCreatingCharacter(true); return; }

    try { if (mode === 'group' && !inRoom) await session.current?.join(guestName); else await session.current?.lock(); }

    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }

  }

  const [showOptions, setShowOptions] = useState(false);
  // Esc dentro de una partida abre la pausa; el menú principal es solo para antes de entrar.
  const paused = !locked && !inLobby && !inResults && (inRoom || network.phase === 'reconnecting' || (network.phase === 'local' && started));
  const mainMenu = !locked && !inLobby && !inResults && !paused;
  useEffect(() => { if (inLobby || inResults) setStarted(false); }, [inLobby, inResults]);
  useEffect(() => { if (locked || inLobby || inResults) setShowOptions(false); }, [locked, inLobby, inResults]);

  function quitToMenu() { setStarted(false); setShowOptions(false); setStep('home'); if (network.phase === 'local') session.current?.reset(); else void leave(); }

  async function leave() { try { await session.current?.leave(); setMode('solo'); setStep('home'); setStarted(false); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } }

  return <main className={`arena ${locked ? 'is-playing' : ''} ${propHunt ? 'is-hunt' : ''}`}>

    <div ref={canvasRef} className="game-view" />
    {propHunt && hunt && <HuntBlind hunt={hunt} quiet={!locked} />}

    <header className="top-bar" aria-label="Estado de la práctica">

      <a className="wordmark" href="/" aria-label="Office Warfare, volver al inicio">OW<span>OFFICE<br />WARFARE</span></a>

      <div className="map-tag"><i />{maps[selectedMap].name}<span>{inTower ? towerData.pisos[area]?.nombre : 'ARENA DE PRÁCTICA'}</span></div>

      <div className="build-tag">{connectionLabels[network.phase]} <span>{mode === 'group' ? 'FASE 03 / COMBATE' : 'FASE 03 / PRÁCTICA'}</span></div>

    </header>

    {locked && <>

      {propHunt && hunt && <HuntOverlay hunt={hunt} />}

      {combat && <>

        {!(propHunt && hunt?.role === 'hidden') && <div className="combat-hud" aria-label="Estado de combate"><span>VIDA <strong data-testid="health">{combat.health}</strong></span><span>{combat.weapon} <strong data-testid="ammo">{combat.ammo} / {combat.reserve}</strong></span><span>{combat.eliminations} eliminaciones · {combat.deaths} caídas</span>

          <small>{combat.state === 'Reloading' ? 'Recargando…' : combat.ammo === 0 ? 'Pulsa R para recargar' : combat.protected ? 'Protección de aparición' : `Click: disparar · R: recargar · 1/2: arma · G: taza ${combat.mug > 0 ? `(${combat.mug} s)` : 'lista'}`}</small></div>}

        {combat.hit && <div className="hit-marker" data-testid="hit-marker">×</div>}

        {!combat.alive && <div className="respawn-message" role="status">{propHunt && hunt?.role === 'hunter' ? `Sales a cazar en ${combat.respawnSeconds} s` : `Vuelves en ${combat.respawnSeconds} s`}</div>}

        {combat.feed && <div className="combat-feed">{combat.feed}</div>}

      </>}

      {!(propHunt && hunt?.phase === 'hiding' && hunt.role === 'hunter') && <div className="crosshair" aria-hidden="true"><i /><b /></div>}

      <div className="play-help"><kbd>ESC</kbd> Menú <span>·</span> <kbd>CTRL</kbd> Agacharte <span>·</span> <kbd>ESPACIO</kbd> Saltar{inTower && <><span>·</span><kbd>E</kbd> Usar puertas y botones</>}</div>

    </>}

    {propHunt && hunt && inRoom && locked && <HuntScoreboard hunt={hunt} />}

    {propHunt && hunt && locked && showScores && <ScoreTable hunt={hunt} />}

    {inResults && <Podium network={network} onAgain={() => session.current?.playAgain()} onLeave={() => { void leave(); }} />}

    {inLobby && <Lobby onSettings={(next) => session.current?.setMatch(next)} network={network} propHunt={propHunt} title={propHunt ? 'Prop Hunt' : maps[selectedMap].name}
      onReady={(ready) => session.current?.setReady(ready)} onStart={() => session.current?.startMatch()} onLeave={() => { void leave(); }} />}

    {paused && <div className="menu-backdrop pause-backdrop"><section className="pause-menu" aria-label="Menú de pausa">
      {showOptions ? <ViewOptions settings={settings} onChange={update} onBack={() => setShowOptions(false)} /> : <>
        <h2>{started ? 'Pausa' : '¡Empezó la partida!'}</h2>
        {network.phase !== 'local' && <p className="connection-status" role="status">{connectionLabels[network.phase]}{inRoom && <> · <span data-testid="player-count">{network.players.length}/{networkConfig.maxPlayers}</span> personas · Sala <strong>{network.roomId}</strong></>}</p>}
        {error && <p role="alert" className="error-message">{error}</p>}
        <button className="primary" disabled={!ready || pending} onClick={() => { void enter(); }}>{pending ? connectionLabels[network.phase] : network.phase === 'local' ? 'Continuar recorrido' : !network.lobby ? 'Entrar a la sala' : started ? 'Seguir jugando' : 'Entrar a la partida'} <span>↗</span></button>
        <button type="button" className="secondary" onClick={() => setShowOptions(true)}>Opciones</button>
        {network.phase === 'local' && <button type="button" className="secondary" onClick={() => session.current?.reset()}>Volver al punto de inicio</button>}
        <button type="button" className="secondary" onClick={quitToMenu}>{network.phase === 'local' ? 'Salir al menú principal' : 'Salir de la partida'}</button>
      </>}
    </section></div>}

    {mainMenu && showOptions && <div className="menu-backdrop pause-backdrop"><section className="pause-menu" aria-label="Opciones">
      <ViewOptions settings={settings} onChange={update} onBack={() => setShowOptions(false)} />
    </section></div>}

    {mainMenu && !showOptions && <div className="menu-backdrop"><section className="menu" aria-label="Menú de práctica">

      <div className="intro"><p className="eyebrow">TU OFICINA. OTRO RITMO.</p>

        <h1>Office<br /><em>Warfare.</em></h1>

        {step === 'home' ? <>
          <p className="intro-text">Conoce el lugar antes de competir. Escóndete como un objeto de la oficina o caza a quien lo haga, o dispara en el edificio de seis pisos.</p>

          <div className="home-choice" aria-label="Tipo de recorrido">
            <button type="button" className="primary" onClick={() => { setMode('solo'); setStep('setup'); }}><span className="home-choice-text">Explorar solo<small>A solas, para practicar</small></span><span>↗</span></button>
            <button type="button" className="primary" onClick={() => { setMode('group'); setStep('setup'); }}><span className="home-choice-text">Oficina en grupo<small>Hasta {networkConfig.maxPlayers} personas</small></span><span>↗</span></button>
          </div>
        </> : <>
          {network.phase === 'local' && <button type="button" className="text-button back-button" onClick={() => setStep('home')}>← Atrás</button>}

          <div className="mode-choice" aria-label="Tipo de recorrido">

            <button aria-pressed={mode === 'solo'} disabled={inRoom || pending} onClick={() => { if (network.phase !== 'local') void leave(); else setMode('solo'); }}>Explorar solo</button>

            <button aria-pressed={mode === 'group'} disabled={inRoom || pending} onClick={() => setMode('group')}>Oficina en grupo</button>

          </div>

          <p className="mode-title">Modo de juego</p>
          <div className="game-modes" role="group" aria-label="Modo de juego">
            {gameModes.map((item) => <button key={item.id} type="button" aria-pressed={selectedMap === item.id} disabled={network.phase !== 'local'}
              onClick={() => { if (item.id === selectedMap) return; const url = new URL(location.href); url.searchParams.set('map', item.id); url.searchParams.set('entrada', mode === 'group' ? 'grupo' : 'solo'); location.assign(url); }}>
              <strong>{item.name}</strong><small>{item.text}</small></button>)}
          </div>

          <div className="mode-line"><span>{mode === 'group' ? '02' : '01'}</span><div><strong>{propHunt ? (mode === 'group' ? 'Prop Hunt' : 'Prueba de disfraces') : mode === 'group' ? 'Recorrido compartido' : 'Turno de práctica'}</strong><small>{propHunt ? (mode === 'group' ? `De 2 a ${networkConfig.maxPlayers} personas · al encontrado le toca cazar` : 'A solas, para probar. La partida necesita 2 personas') : mode === 'group' ? `Hasta ${networkConfig.maxPlayers} personas · combate libre` : 'Práctica de arma · sin objetivos'}</small></div></div>
        </>}

        {step === 'setup' && mode === 'group' && <div className="room-options">

          <p className="connection-status" role="status">{network.phase === 'local' ? 'Sin sala' : connectionLabels[network.phase]}</p>

        </div>}

        {network.phase === 'local' && <button type="button" className="character-menu-action" onClick={() => setCreatingCharacter(true)}><span>{hasCharacter ? 'Editar mi personaje' : 'Crea tu personaje'}</span><small>{hasCharacter ? `Jugarás como ${guestName} · se guarda en este navegador` : 'Necesitas uno para entrar: elige tu nombre y tu aspecto'}</small><i aria-hidden="true">☻</i></button>}

        {error && <p role="alert" className="error-message">{error}</p>}

        {fatal ? <button className="primary" onClick={() => location.reload()}>Volver a cargar <span>↻</span></button> : step === 'home' ? null :

          <button className="primary" disabled={!ready || pending} onClick={() => { void enter(); }}>{!ready ? 'Preparando la oficina…' : pending ? connectionLabels[network.phase] : !hasCharacter ? 'Crea tu personaje para entrar' : mode === 'group' ? 'Conectar a una sala' : 'Entrar a la oficina'} <span>↗</span></button>}

        <button type="button" className="text-button" onClick={() => setShowOptions(true)}>Opciones</button>

        {step === 'setup' && <p className="mouse-note">Al entrar, el mouse controla la vista. Pulsa Esc para soltarlo.</p>}

        {network.phase !== 'local' && <button className="text-button" disabled={network.phase === 'connecting'} onClick={() => { void leave(); }}>Salir de la sala</button>}

      </div>

      <div className="setup"><div className="section-heading controls-heading"><span>DOMINA EL RECORRIDO</span></div>

        <dl className="controls"><div><dt><kbd>W A S D</kbd></dt><dd>Moverte</dd></div><div><dt><kbd>SHIFT</kbd></dt><dd>Correr</dd></div><div><dt><kbd>ESPACIO</kbd></dt><dd>Saltar</dd></div><div><dt><kbd>CTRL</kbd></dt><dd>Agacharte</dd></div><div><dt><kbd>MOUSE</kbd></dt><dd>Mirar</dd></div><div><dt><kbd>CLICK DER.</kbd></dt><dd>Apuntar</dd></div><div><dt><kbd>CLICK IZQ.</kbd></dt><dd>Disparar</dd></div><div><dt><kbd>R</kbd></dt><dd>Recargar</dd></div>{propHunt && <><div><dt><kbd>F</kbd></dt><dd>Convertirte</dd></div><div><dt><kbd>X</kbd></dt><dd>Volver a ser godín</dd></div><div><dt><kbd>T</kbd></dt><dd>Quedarte quieto</dd></div><div><dt><kbd>Q / R</kbd></dt><dd>Girar disfrazado</dd></div><div><dt><kbd>TAB</kbd></dt><dd>Ver puntos</dd></div></>}</dl>

      </div>

    </section></div>}

    <footer className="bottom-bar">

      <div className="floor-label"><span>{inTower ? String(area+1).padStart(2,'0') : '01'} /</span> {inTower ? towerData.pisos[area]?.nombre.toUpperCase() : 'PISO CORPORATIVO'}</div>

      <div className="performance" aria-label="Rendimiento" aria-live="off">

        <span data-testid="fps">{diagnostics ? Math.round(diagnostics.fps) : '—'} <small>FPS</small></span>

        <span>{diagnostics ? diagnostics.frameMs.toFixed(1) : '—'} <small>MS</small></span>

        <span data-testid="backend">{diagnostics?.backend ?? 'Cargando'}</span>

        {network.phase !== 'local' && <><span data-testid="connection-state">{connectionLabels[network.phase]}</span><span>{network.latencyMs === null ? '—' : Math.round(network.latencyMs)} <small>MS RED</small></span></>}

      </div>

    </footer>

    {import.meta.env.DEV && ready && !inLobby && !inResults && <details className="weapon-inspector" onToggle={(event) => session.current?.setWeaponPreviewVisible(event.currentTarget.open)}><summary>Modelo {weaponAssets[initialWeaponAssetId].name}</summary>

      <p>Prueba visual de las animaciones importadas.</p><div>

        {Object.entries(weaponAssets[initialWeaponAssetId].animations).map(([action, clip]) => <button key={clip} onClick={() => session.current?.previewWeaponAnimation(clip)}>{({ fire: 'Ver disparo', fireLast: 'Ver último disparo', reload: 'Ver recarga', reloadEmpty: 'Ver recarga vacía' } as Record<string, string>)[action]}</button>)}

        <button onClick={() => session.current?.resetWeaponPreview()}>Restablecer modelo</button>

      </div></details>}

    {import.meta.env.DEV && diagnostics && <details className="diagnostics"><summary>Diagnóstico</summary><dl>

      <dt>Vista</dt><dd>{diagnostics.resolution}</dd><dt>Frame p95</dt><dd>{diagnostics.frameP95Ms.toFixed(1)} ms</dd>

      <dt>Llamadas de dibujo</dt><dd>{diagnostics.drawCalls}</dd><dt>Triángulos visibles</dt><dd>{Math.round(diagnostics.triangles)}</dd>

      <dt>Mallas activas</dt><dd>{diagnostics.meshes}</dd><dt>Paso de movimiento</dt><dd>{diagnostics.simulationMs.toFixed(2)} ms</dd>

      <dt>Pasos procesados</dt><dd>{diagnostics.tick}</dd><dt>Red</dt><dd>{connectionLabels[network.phase]}</dd>

      {network.phase !== 'local' && <><dt>Pasos/s del servidor</dt><dd>{network.serverTickRate.toFixed(1)}</dd><dt>Simulación servidor</dt><dd>{network.serverSimulationMs.toFixed(2)} ms</dd><dt>Correcciones</dt><dd>{network.corrections}</dd><dt>Mensajes recibidos / enviados</dt><dd>{Math.round(network.receivedBytesPerSecond)} / {Math.round(network.sentBytesPerSecond)} B/s*</dd><dt>*Carga estimada</dt><dd>Representación JSON</dd></>}

    </dl></details>}

    {creatingCharacter && <CharacterCreator onClose={() => { setCreatingCharacter(false); setGuestName(readPlayerName()); setHasCharacter(hasPlayableCharacter()); }} />}

  </main>;

}

