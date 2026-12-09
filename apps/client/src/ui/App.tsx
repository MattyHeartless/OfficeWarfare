import { maps, mapIds, isTower, towerData } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { useEffect, useRef, useState } from 'react';

import { defaultViewSettings, fpsConfig, networkConfig } from '@office/game-config';

import type { ViewSettings } from '@office/game-config';

import type { CombatHUD } from '../game/combat-presentation';

import type { GameSession } from '../game/game-session';
import type { HuntHUD } from '../game/hunt-presentation';
import { HuntOverlay, HuntBlind } from './HuntOverlay';
import { HuntScoreboard } from './HuntScoreboard';
import { Lobby } from './Lobby';
import { Podium } from './Podium';
import { ScoreTable } from './ScoreTable';

import type { Diagnostics } from '../game/performance-monitor';

import { CharacterCreator } from './CharacterCreator';

import { localNetworkStatus } from '../network/network-status';

import type { NetworkStatus } from '../network/network-status';

import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';

const connectionLabels = { local: 'Práctica local', connecting: 'Conectando…', connected: 'En sala', reconnecting: 'Reconectando…', disconnected: 'Sin conexión' } as const;

const requestedMap = new URLSearchParams(location.search).get('map');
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

  const [mode, setMode] = useState<'solo' | 'group'>('solo');

  const [guestName, setGuestName] = useState('Invitado');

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

      onNetwork: (value) => { if (!disposed) { setNetwork(value); if (value.phase !== 'local') setMode('group'); const own = value.players.find((player) => player.id === value.sessionId); if (own) setGuestName(own.name); } }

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

    try { if (mode === 'group' && !inRoom) await session.current?.join(guestName); else await session.current?.lock(); }

    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }

  }

  async function leave() { try { await session.current?.leave(); setMode('solo'); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } }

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

        {!(propHunt && hunt?.role === 'hidden') && <div className="combat-hud" aria-label="Estado de combate"><span>VIDA <strong data-testid="health">{combat.health}</strong></span><span>OW-2000 <strong data-testid="ammo">{combat.ammo} / {combat.reserve}</strong></span><span>{combat.eliminations} eliminaciones · {combat.deaths} caídas</span>

          <small>{combat.state === 'Reloading' ? 'Recargando…' : combat.ammo === 0 ? 'Pulsa R para recargar' : combat.protected ? 'Protección de aparición' : 'Click: disparar · R: recargar'}</small></div>}

        {combat.hit && <div className="hit-marker" data-testid="hit-marker">×</div>}

        {!combat.alive && <div className="respawn-message" role="status">{propHunt && hunt?.role === 'hunter' ? `Sales a cazar en ${combat.respawnSeconds} s` : `Vuelves en ${combat.respawnSeconds} s`}</div>}

        {combat.feed && <div className="combat-feed">{combat.feed}</div>}

      </>}

      {!(propHunt && hunt?.phase === 'hiding' && hunt.role === 'hunter') && <div className="crosshair" aria-hidden="true"><i /><b /></div>}

      <div className="play-help"><kbd>ESC</kbd> Pausar y ajustar <span>·</span> <kbd>CTRL</kbd> Agacharte <span>·</span> <kbd>ESPACIO</kbd> Saltar{inTower && <><span>·</span><kbd>E</kbd> Usar puertas y botones</>}</div>

    </>}

    {propHunt && hunt && inRoom && locked && <HuntScoreboard hunt={hunt} />}

    {propHunt && hunt && locked && showScores && <ScoreTable hunt={hunt} />}

    {inResults && <Podium network={network} onAgain={() => session.current?.playAgain()} onLeave={() => { void leave(); }} />}

    {inLobby && <Lobby onSettings={(next) => session.current?.setMatch(next)} network={network} propHunt={propHunt} title={propHunt ? 'Prop Hunt' : maps[selectedMap].name}
      onReady={(ready) => session.current?.setReady(ready)} onStart={() => session.current?.startMatch()} onLeave={() => { void leave(); }} />}

    {!locked && !inLobby && !inResults && <div className="menu-backdrop"><section className="menu" aria-label="Menú de práctica">

      <div className="intro"><div className="map-choice"><label htmlFor="map-choice">Escenario</label><select id="map-choice" value={selectedMap} disabled={network.phase !== 'local'} onChange={(event) => { const url = new URL(location.href); url.searchParams.set('map', event.target.value); location.assign(url); }}>
        <option value="office-tower">Edificio Office Warfare · 6 pisos</option><option value="office-tower-props">Prop Hunt · esconderse y cazar</option><option value="corporate-floor-practice">Corporate Floor · práctica</option>
      </select></div><p className="eyebrow">TU OFICINA. OTRO RITMO.</p>

        <h1>Office<br /><em>Warfare.</em></h1>

        <p className="intro-text">{started ? 'Tu recorrido está en pausa.' : 'Conoce el lugar antes de competir.'} {propHunt ? 'Escóndete como un objeto de la oficina o caza a quien lo haga. Los objetos cambian de lugar en cada ronda.' : inTower ? 'Explora seis pisos. Usa E junto a las puertas y botones; dentro del ascensor, elige piso con 1–6.' : 'Recorre los pasillos, salta las plataformas y encuentra el paso bajo.'}</p>

        <div className="mode-line"><span>{mode === 'group' ? '02' : '01'}</span><div><strong>{propHunt ? (mode === 'group' ? 'Prop Hunt' : 'Prueba de disfraces') : mode === 'group' ? 'Recorrido compartido' : 'Turno de práctica'}</strong><small>{propHunt ? (mode === 'group' ? `De 2 a ${networkConfig.maxPlayers} personas · al encontrado le toca cazar` : 'A solas, para probar. La partida necesita 2 personas') : mode === 'group' ? `Hasta ${networkConfig.maxPlayers} personas · combate libre` : 'Práctica de arma · sin objetivos'}</small></div></div>

        <div className="mode-choice" aria-label="Tipo de recorrido">

          <button aria-pressed={mode === 'solo'} disabled={inRoom || pending} onClick={() => { if (network.phase !== 'local') void leave(); else setMode('solo'); }}>Explorar solo</button>

          <button aria-pressed={mode === 'group'} disabled={inRoom || pending} onClick={() => setMode('group')}>Recorrer en grupo</button>

        </div>

        {mode === 'group' && <div className="room-options">

          <label htmlFor="guest-name">Tu nombre</label><input id="guest-name" maxLength={20} value={guestName} disabled={inRoom || pending} onChange={(event) => setGuestName(event.target.value)} autoComplete="nickname" />

          <p className="connection-status" role="status">{network.phase === 'local' ? 'Sin sala' : connectionLabels[network.phase]}{inRoom && <> · <span data-testid="player-count">{network.players.length}/{networkConfig.maxPlayers}</span> personas · Sala <strong>{network.roomId}</strong></>}</p>

          {inRoom && <details className="roster"><summary>Personas en la sala</summary><ul>{network.players.map((player) => <li key={player.id}>{player.name}{!player.connected && ' · reconectando'}</li>)}</ul></details>}

        </div>}

        {network.phase === 'local' && <button type="button" className="text-button character-menu-action" onClick={() => setCreatingCharacter(true)}>Crear personaje</button>}

        {error && <p role="alert" className="error-message">{error}</p>}

        {fatal ? <button className="primary" onClick={() => location.reload()}>Volver a cargar <span>↻</span></button> :

          <button className="primary" disabled={!ready || pending} onClick={() => { void enter(); }}>{!ready ? 'Preparando la oficina…' : pending ? connectionLabels[network.phase] : mode === 'group' ? inRoom ? (network.lobby ? 'Entrar a la partida' : 'Entrar a la sala') : 'Conectar a una sala' : started ? 'Continuar recorrido' : 'Entrar a la oficina'} <span>↗</span></button>}

        <p className="mouse-note">Al entrar, el mouse controla la vista. Pulsa Esc para soltarlo.</p>

        {started && network.phase === 'local' && <button className="text-button" onClick={() => session.current?.reset()}>Volver al punto de inicio</button>}

        {network.phase !== 'local' && <button className="text-button" disabled={network.phase === 'connecting'} onClick={() => { void leave(); }}>Salir de la sala</button>}

      </div>

      <div className="setup"><div className="section-heading"><span>AJUSTA TU ESPACIO</span><small>ANTES DEL TURNO</small></div>

        <label className="range-label" htmlFor="fov">Campo de visión <output>{settings.fov}°</output></label>

        <input id="fov" type="range" min={fpsConfig.minFov} max={fpsConfig.maxFov} value={settings.fov} onChange={(event) => update('fov', Number(event.target.value))} />

        <label className="range-label" htmlFor="sensitivity">Sensibilidad del mouse <output>{settings.sensitivity.toFixed(1)}</output></label>

        <input id="sensitivity" type="range" min={fpsConfig.minSensitivity} max={fpsConfig.maxSensitivity} step="0.1" value={settings.sensitivity} onChange={(event) => update('sensitivity', Number(event.target.value))} />

        <label className="range-label" htmlFor="render-scale">Resolución de la vista <output>{Math.round(settings.renderScale * 100)}%</output></label>

        <input id="render-scale" type="range" min={fpsConfig.minRenderScale} max={fpsConfig.maxRenderScale} step="0.1" value={settings.renderScale} onChange={(event) => update('renderScale', Number(event.target.value))} />

        <div className="checks"><label><input type="checkbox" checked={settings.shadows} onChange={(event) => update('shadows', event.target.checked)} />Sombras</label>

          <label><input type="checkbox" checked={settings.headBob} onChange={(event) => update('headBob', event.target.checked)} />Balanceo al caminar</label></div>

        <div className="section-heading controls-heading"><span>DOMINA EL RECORRIDO</span></div>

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

    {creatingCharacter && <CharacterCreator onClose={() => setCreatingCharacter(false)} />}

  </main>;

}

