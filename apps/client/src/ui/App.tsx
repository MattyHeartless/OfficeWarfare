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
import { FfaMatch } from './FfaMatch';
import { DamageOverlay } from './DamageOverlay';
import { HomeMenu, HomeSettings } from './HomeMenu';
import { NetworkManager } from '../network/network-manager';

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
const selectedMap: MapId = mapIds.find((id) => id === requestedMap) ?? 'office-tower';
const initialMap = selectedMap;
export function App() {
  const [selectedMap, setSelectedMap] = useState<MapId>(initialMap);
  const [loadedMap, setLoadedMap] = useState<MapId | null>(null);
  const [sceneAttempt, setSceneAttempt] = useState(0);
  const inTower = isTower(selectedMap), propHunt = selectedMap === 'office-tower-props';

  const canvasRef = useRef<HTMLDivElement>(null);

  const session = useRef<GameSession | null>(null);
  const sceneQueue = useRef<Promise<void>>(Promise.resolve());

  const [area, setArea] = useState(0);
  const [combat, setCombat] = useState<CombatHUD | null>(null);
  // Mientras la vida sube sola, la pantalla se tiñe de verde (igual que el rojo del daño, pero suave).
  const [healing, setHealing] = useState(false);
  const lastHealth = useRef(0); const healTimer = useRef<number>(0);
  useEffect(() => {
    const health = combat?.alive ? combat.health : 0;
    if (health > lastHealth.current && lastHealth.current > 0) { setHealing(true); window.clearTimeout(healTimer.current); healTimer.current = window.setTimeout(() => setHealing(false), 700); }
    if (health < lastHealth.current) { setHealing(false); window.clearTimeout(healTimer.current); }
    lastHealth.current = health;
  }, [combat?.health, combat?.alive]);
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
  const [step, setStep] = useState<'home' | 'modes' | 'setup'>(startedInSetup ? 'setup' : 'home');

  const [lookRevision, setLookRevision] = useState(0);
  const [guestName, setGuestName] = useState(readPlayerName);

  const [network, setNetwork] = useState<NetworkStatus>(localNetworkStatus);
  const [connection] = useState(() => new NetworkManager((value) => {
    setNetwork(value);
    if (value.mapId) setSelectedMap(value.mapId);
    if (value.phase !== 'local') { setMode('group'); setStep('setup'); }
  }, setError, initialMap));
  useEffect(() => {
    void connection.restore().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
    return () => connection.dispose();
  }, [connection]);
  useEffect(() => {
    const ffa = network.lobby?.ffa;
    if (network.phase === 'connected' && network.lobby?.phase === 'loading' && ffa && loadedMap && loadedMap === network.mapId && loadedMap !== 'office-tower-props') connection.sendLobby({ type: 'loaded', revision: ffa.revision, mapId: loadedMap });
  }, [connection, loadedMap, network.phase, network.mapId, network.lobby?.phase, network.lobby?.ffa?.revision]);

  useEffect(() => {

    const canvas = canvasRef.current;

    if (!canvas) return;

    let disposed = false;
    setReady(false); setLoadedMap(null); setLocked(false);

    sceneQueue.current = sceneQueue.current.then(() => {
      if (disposed) return null;
      return import('../game/game-session').then(({ createGameSession }) => createGameSession(canvas, {

      onArea: (value) => { if (!disposed) setArea(value); },
      onCombat: (value) => { if (!disposed) setCombat(value); },
      onHunt: (value) => { if (!disposed) setHunt(value); },

      onLock: (value) => { if (!disposed) { setLocked(value); if (value) { setStarted(true); setError(''); } } },

      onError: (message) => { if (!disposed) setError(message); },

      onDiagnostics: (value) => { if (!disposed) setDiagnostics(value); },

      onNetwork: (value) => { if (!disposed) { setNetwork(value); if (value.phase !== 'local') { setMode('group'); setStep('setup'); } } }

    }, selectedMap, connection));
    }).then((game) => {
      if (!game) return;

      if (disposed) { game.dispose(); return; }

      session.current = game; setReady(true); setLoadedMap(selectedMap);

    }).catch((cause: unknown) => {

      console.error('No se pudo iniciar la arena.', cause);

      if (!disposed) { setFatal(true); setError(cause instanceof Error ? cause.message : String(cause)); }

    });

    return () => { disposed = true; session.current?.dispose(); session.current = null; };

  }, [selectedMap, connection, sceneAttempt]);

  useEffect(() => { session.current?.setSettings(settings); }, [settings, ready]);

  function update<K extends keyof ViewSettings>(key: K, value: ViewSettings[K]) { setSettings((current) => ({ ...current, [key]: value })); }

  const pending = network.phase === 'connecting' || network.phase === 'reconnecting';

  const inRoom = network.phase === 'connected';
  const inLobby = inRoom && network.lobby?.phase === 'lobby';
  const inResults = inRoom && network.lobby?.phase === 'results';
  const preparing = inRoom && (network.lobby?.phase === 'loading' || network.lobby?.phase === 'countdown');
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
  const paused = !locked && !inLobby && !inResults && !preparing && (inRoom || network.phase === 'reconnecting' || (network.phase === 'local' && started));
  const mainMenu = !locked && !inLobby && !inResults && !preparing && !paused;
  useEffect(() => { session.current?.setMenuView(mainMenu); }, [mainMenu, ready]);
  useEffect(() => { if (inLobby || inResults) setStarted(false); }, [inLobby, inResults]);
  useEffect(() => { if (locked || inLobby || inResults) setShowOptions(false); }, [locked, inLobby, inResults]);

  function quitToMenu() { setStarted(false); setShowOptions(false); setStep('home'); if (network.phase === 'local') session.current?.reset(); else void leave(); }

  async function leave() { try { await connection.leave(); session.current?.reset(); setMode('solo'); setStep('home'); setStarted(false); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } }

  return <main className={`arena ${locked ? 'is-playing' : ''} ${propHunt ? 'is-hunt' : ''} ${mainMenu ? 'is-home' : ''} ${mainMenu && step === 'setup' ? 'is-setup' : ''}`}>

    <div ref={canvasRef} className="game-view" />
    {healing && !inLobby && !preparing && (inRoom || locked) && <div className="heal-feedback" data-testid="heal-feedback" aria-hidden="true"><div className="heal-vignette" /></div>}
    {combat?.damage && !inLobby && !preparing && (inRoom || locked) && <DamageOverlay damage={combat.damage} />}
    {error && (inLobby || inResults || preparing) && <div className="room-error" role="alert">{error}{fatal && <button type="button" onClick={() => { setFatal(false); setError(''); setSceneAttempt(n => n + 1); }}>Volver a cargar el mapa</button>}</div>}
    {network.lobby?.ffa && <FfaMatch network={network} showScores={showScores} onAgain={() => connection.sendLobby({ type: 'again' })} onLeave={() => { void leave(); }} />}
    {combat?.deathNotice && !inLobby && !preparing && (inRoom || network.phase === 'local') && <div className="elimination-notice" role="status" data-testid="elimination-notice">{combat.deathNotice}</div>}
    {propHunt && hunt && <HuntBlind hunt={hunt} quiet={!locked} />}

    <header className="top-bar" aria-label="Estado de la práctica">

      <a className="wordmark" href="/" aria-label="Office Warfare, volver al inicio">OW<span>OFFICE<br />WARFARE</span></a>

      <div className="map-tag"><i />{maps[selectedMap].name}<span>{inTower ? towerData.pisos[area]?.nombre : 'ARENA DE PRÁCTICA'}</span></div>

      <div className="build-tag">{connectionLabels[network.phase]} <span>{mode === 'group' ? (propHunt ? 'PROP HUNT' : 'TODOS CONTRA TODOS') : 'PRÁCTICA'}</span></div>

    </header>

    {locked && <>

      {propHunt && hunt && <HuntOverlay hunt={hunt} />}

      {combat && <>

        {!(propHunt && hunt?.role === 'hidden') && <div className="combat-hud" aria-label="Estado de combate"><span>VIDA <strong data-testid="health">{combat.health}</strong>{combat.armor > 0 && <> + <strong className="armor" data-testid="armor" title="Chaleco antibalas">🦺 {combat.armor}</strong></>}</span><span>{combat.weapon} <strong data-testid="ammo">{combat.ammo} / {combat.reserve}</strong></span><span>{combat.eliminations} eliminaciones · {combat.deaths} caídas</span>

          <small>{combat.state === 'Reloading' ? 'Recargando…' : combat.ammo === 0 ? (combat.reserve > 0 ? 'Recarga automática…' : 'Sin munición de reserva') : combat.protected ? 'Protección de aparición' : `Click: disparar · R: recargar · 1-5: arma · G: taza ×${combat.mugs}${combat.mugs < 4 && combat.mug > 0 ? ` (+1 en ${combat.mug} s)` : ''}`}</small></div>}

        {combat.hit && <div className="hit-marker" data-testid="hit-marker">×</div>}

        {!combat.alive && <div className="respawn-message" role="status">{propHunt && hunt?.role === 'hunter' ? `Sales a cazar en ${combat.respawnSeconds} s` : `Vuelves en ${combat.respawnSeconds} s`}</div>}

        {combat.feed && <div className="combat-feed">{combat.feed}</div>}

      </>}

      {!(propHunt && hunt?.phase === 'hiding' && hunt.role === 'hunter') && <div className="crosshair" aria-hidden="true"><i /><b /></div>}

      <div className="play-help"><kbd>ESC</kbd> Menú <span>·</span> <kbd>C</kbd> Agacharte <span>·</span> <kbd>ESPACIO</kbd> Saltar{inTower && <><span>·</span><kbd>E</kbd> Usar puertas y botones</>}</div>

    </>}

    {propHunt && hunt && inRoom && locked && <HuntScoreboard hunt={hunt} />}

    {propHunt && hunt && locked && showScores && <ScoreTable hunt={hunt} />}

    {inResults && !network.lobby?.ffa && <Podium network={network} onAgain={() => session.current?.playAgain()} onLeave={() => { void leave(); }} />}

    {inLobby && <Lobby onSettings={(next) => connection.sendLobby({ type: 'settings', settings: next })} onFfaSettings={(settings) => connection.sendLobby({ type: 'ffa-settings', settings })} network={network} propHunt={propHunt} title={propHunt ? 'Prop Hunt' : 'Todos contra todos'}
      onReady={(ready) => connection.sendLobby({ type: 'ready', ready })} onStart={() => connection.sendLobby({ type: 'start' })} onLeave={() => { void leave(); }} />}

    {/* La partida ya empezó: sin menú. El navegador exige un clic para capturar el mouse, así que basta con un clic en cualquier parte. */}
    {paused && !started && !showOptions && <div className="click-to-play" role="button" tabIndex={0} aria-label="Haz clic para jugar" onClick={() => { void enter(); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') void enter(); }}><p>Haz clic para jugar</p></div>}

    {paused && (started || showOptions) && <div className="menu-backdrop pause-backdrop"><section className="pause-menu" aria-label="Menú de pausa">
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

    {mainMenu && showOptions && <HomeSettings onClose={() => setShowOptions(false)}>
      <ViewOptions settings={settings} onChange={update} onBack={() => setShowOptions(false)} />
    </HomeSettings>}

    {mainMenu && step !== 'setup' && error && <div className="room-error" role="alert">{error}{fatal && <button onClick={() => { setFatal(false); setError(''); setSceneAttempt(n => n + 1); }}>Volver a cargar la oficina</button>}</div>}

    {mainMenu && <HomeMenu blocked={showOptions} selecting={step === 'modes'} name={guestName} revision={String(lookRevision)} map={selectedMap} floor={inTower ? towerData.pisos[session.current?.menuFloor ?? 0]?.nombre ?? '' : 'Piso corporativo'} ready={ready} onStart={() => setStep('modes')} onBack={() => setStep('home')} onCharacter={() => setCreatingCharacter(true)} onOptions={() => setShowOptions(true)}>
      {step === 'setup' && <div className="office-preparation">
        <div className="folder-heading"><button className="folder-back" aria-label="Volver a los modos" onClick={() => setStep('modes')}>←</button><h2>{propHunt ? 'Prop Hunt' : selectedMap === 'corporate-floor-practice' ? 'Práctica' : 'Todos contra todos'}</h2></div>
        <p>{propHunt ? 'Escóndete como objeto o sal a cazar.' : mode === 'group' ? 'En la sala elegirán mapa, tiempo y eliminaciones.' : 'Recorre la oficina y prueba tus armas.'}</p>
        <div className="mode-choice" aria-label="Tipo de recorrido">
          <button aria-pressed={mode === 'solo'} disabled={inRoom || pending} onClick={() => { if (network.phase !== 'local') void leave(); else setMode('solo'); }}>Explorar solo</button>
          <button aria-pressed={mode === 'group'} disabled={inRoom || pending} onClick={() => setMode('group')}>Oficina en grupo</button>
        </div>
        <button className="setup-character" onClick={() => setCreatingCharacter(true)}>{hasCharacter ? 'Editar mi personaje' : 'Crea tu personaje'}</button>
        {error && <p role="alert" className="error-message">{error}</p>}
        {fatal ? <button className="primary" onClick={() => { setFatal(false); setError(''); setSceneAttempt(n => n + 1); }}>Volver a cargar</button> : <button className="primary" disabled={!ready || pending} onClick={() => { void enter(); }}>{!ready ? 'Preparando la oficina…' : pending ? connectionLabels[network.phase] : !hasCharacter ? 'Crea tu personaje para entrar' : mode === 'group' ? 'Conectar a una sala' : 'Entrar a la oficina'} <span>↗</span></button>}
        <button className="setup-options" onClick={() => setShowOptions(true)}>Opciones</button>
        <p className="setup-help">W A S D: moverte · Mouse: mirar<br />C: agacharte · Esc: pausa</p>
        {network.phase !== 'local' && <button className="setup-options" disabled={network.phase === 'connecting'} onClick={() => { void leave(); }}>Salir de la sala</button>}
      </div>}
    </HomeMenu>}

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

    {creatingCharacter && <CharacterCreator onClose={() => { setCreatingCharacter(false); setGuestName(readPlayerName()); setHasCharacter(hasPlayableCharacter()); setLookRevision(n => n + 1); }} />}

  </main>;

}

