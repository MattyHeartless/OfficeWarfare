import { defaultHuntSettings } from '@office/game-config/prop-hunt';
import { maps, mapIds, isTower, isBalneario, isVecindario, isEscritorios, isHuntMap, towerData } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { useCallback, useEffect, useRef, useState } from 'react';

import { networkConfig } from '@office/game-config';

import type { ViewSettings } from '@office/game-config';

import type { CombatHUD } from '../game/combat-presentation';

import type { GameSession } from '../game/game-session';
import type { JoinTarget } from '../network/network-manager';
import { RoomBrowser } from './RoomBrowser';
import type { HuntHUD } from '../game/hunt-presentation';
import { HuntOverlay, HuntBlind } from './HuntOverlay';
import { HuntScoreboard } from './HuntScoreboard';
import { Lobby } from './Lobby';
import { Podium } from './Podium';
import { ScoreTable } from './ScoreTable';
import { ViewOptions } from './ViewOptions';
import { FfaMatch } from './FfaMatch';
import { DamageOverlay } from './DamageOverlay';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { useBindings } from './useBindings';
import { keyLabel, normalizeCode } from '../game/key-bindings';
import { HomeMenu, HomeSettings } from './HomeMenu';
import { IntroSplash } from './IntroSplash';
import { AccountChip, LoginScreen } from './LoginScreen';
import { RewardNote } from './RewardNote';
import type { Reward } from './RewardNote';
import { isMusicMuted, setMusicMuted, startHomeMusic } from '../game/home-music';
import { isGuest, loadSession, readViewSettings, setGuest, signOut, storeViewSettings, syncProfile } from '../network/account';
import type { SessionState } from '../network/account';
import { PauseBoard, WbIcon } from './PauseBoard';
import { HudAmmo, HudBadge, HudCrosshair, HudFeedNote, HudHint, HudScoreNote, HudWeaponBar } from './CombatHud';
import { NetworkManager } from '../network/network-manager';

import type { Diagnostics } from '../game/performance-monitor';

import { CharacterCreator } from './CharacterCreator';
import { GodinPicker } from './GodinPicker';
import { Treasury } from './Treasury';
import { keepSaved, maxGodines, readRoster } from '../assets/godin-roster';

import { localNetworkStatus } from '../network/network-status';
import { ConnectionBadge } from './ConnectionBadge';
import { KickList, KickVote, isRoomHost } from './KickVote';

import type { NetworkStatus } from '../network/network-status';

import { hasPlayableCharacter, readPlayerName, readCharacterLook } from '../assets/character-catalog';
import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';

const connectionLabels = { local: 'Práctica local', connecting: 'Conectando…', connected: 'En sala', reconnecting: 'Reconectando…', disconnected: 'Sin conexión' } as const;

const params = new URLSearchParams(location.search);
const requestedMap = params.get('map');
// Con ?map= o ?entrada= se salta la portada y se abre directo la preparación.
const startedInSetup = params.has('map') || params.has('entrada');
const selectedMap: MapId = mapIds.find((id) => id === requestedMap) ?? 'office-tower';
const initialMap = selectedMap;
// La portada animada solo sale al abrir el menú principal; las pruebas automáticas (navigator.webdriver) la omiten.
// Las herramientas de diagnóstico y el visor de modelo solo salen con ?debug en la dirección (y en desarrollo).
const debugTools = import.meta.env.DEV && params.has('debug');
const showIntro = !startedInSetup && !navigator.webdriver;
export function App() {
  const [intro, setIntro] = useState(showIntro);
  const [selectedMap, setSelectedMap] = useState<MapId>(initialMap);
  const [loadedMap, setLoadedMap] = useState<MapId | null>(null);
  const [sceneAttempt, setSceneAttempt] = useState(0);
  const inTower = isTower(selectedMap), propHunt = isHuntMap(selectedMap);
  const flatArea = isBalneario(selectedMap) ? 'Alberca y palapas' : isVecindario(selectedMap) ? 'Calles y casas' : isEscritorios(selectedMap) ? 'Mesas y cosas gigantes' : 'Piso corporativo';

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
  const [stamina, setStamina] = useState<{ value: number; tired: boolean } | null>(null);
  /** «Corre por tu nómina»: a quién puedes empujar ahora y si ya está lista la espera. */
  const [push, setPush] = useState<{ name: string; ready: boolean } | null>(null);

  const [error, setError] = useState('');

  const [fatal, setFatal] = useState(false);

  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);

  const [settings, setSettings] = useState<ViewSettings>(readViewSettings);
  const [underwater, setUnderwater] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [freeCamera, setFreeCamera] = useState(false);
  const bindings = useBindings();
  // Cuenta: undefined mientras se pregunta al servidor; null si no responde.
  const [account, setAccount] = useState<SessionState | null | undefined>(undefined);
  const [guest, setGuestMode] = useState(isGuest);
  const [reward, setReward] = useState<Reward | null>(null);
  // Pedida a mano (gafete o cerrar sesión): la entrada sale aunque se haya llegado por un enlace directo.
  const [askLogin, setAskLogin] = useState(false);

  const [creatingCharacter, setCreatingCharacter] = useState(false);
  const [freshGodin, setFreshGodin] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [shopping, setShopping] = useState(false);
  // El personaje se guarda en este navegador; sin guardar, todos salen con el predeterminado.
  const [hasCharacter, setHasCharacter] = useState(hasPlayableCharacter);

  const [mode, setMode] = useState<'solo' | 'group'>(
    // La práctica es local; cualquier otro modo se juega en una sala. Con un enlace directo (`?map=` o `?entrada=`) se decide aquí.
    params.get('entrada') === 'solo' || initialMap === 'corporate-floor-practice' || !startedInSetup ? 'solo' : 'group');
  const [step, setStep] = useState<'home' | 'setup'>(startedInSetup ? 'setup' : 'home');

  const [lookRevision, setLookRevision] = useState(0);
  // La colección tal como estaba al abrir el creador (al guardar, el creador ya pisó las claves del godín activo).
  const rosterBefore = useRef(readRoster());
  useEffect(() => { if (creatingCharacter) rosterBefore.current = readRoster(); }, [creatingCharacter]);
  const [guestName, setGuestName] = useState(readPlayerName);

  const [network, setNetwork] = useState<NetworkStatus>(localNetworkStatus);
  const payrollMode = network.lobby?.ffa?.settings.mapId === 'nomina' && network.phase !== 'local';
  const [connection] = useState(() => new NetworkManager((value) => {
    setNetwork(value);
    if (value.mapId) setSelectedMap(value.mapId);
    if (value.phase !== 'local' && value.phase !== 'disconnected') { setMode('group'); setStep('setup'); }
  }, setError, initialMap));
  useEffect(() => {
    void connection.restore().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
    return () => connection.dispose();
  }, [connection]);
  useEffect(() => {
    const ffa = network.lobby?.ffa;
    if (network.phase === 'connected' && network.lobby?.phase === 'loading' && ffa && loadedMap && loadedMap === network.mapId && loadedMap !== 'office-tower-props' && loadedMap !== 'balneario-props') connection.sendLobby({ type: 'loaded', revision: ffa.revision, mapId: loadedMap });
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
      onUnderwater: (value) => { if (!disposed) setUnderwater(value); },
      onFreeCamera: (value) => { if (!disposed) setFreeCamera(value); },
      onStamina: (value, tired) => { if (!disposed) setStamina({ value, tired }); },
      onPush: (value) => { if (!disposed) setPush(value); },
      onHunt: (value) => { if (!disposed) setHunt(value); },

      onLock: (value) => { if (!disposed) { setLocked(value); if (value) { setStarted(true); setError(''); } } },

      onError: (message) => { if (!disposed) setError(message); },

      onDiagnostics: (value) => { if (!disposed) setDiagnostics(value); },

      onNetwork: (value) => { if (!disposed) { setNetwork(value); if (value.phase !== 'local' && value.phase !== 'disconnected') { setMode('group'); setStep('setup'); } } }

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
  useEffect(() => { session.current?.measureGpu(showStats); }, [showStats, ready]);

  // Los cambios de configuración se guardan aquí y, con sesión, en la cuenta.
  useEffect(() => { storeViewSettings(settings); syncProfile(); }, [settings]);
  /** Lo guardado en la cuenta reemplaza lo local: hay que volver a leerlo en pantalla. */
  function refreshProfile(state: SessionState) {
    setAccount(state); setSettings(readViewSettings()); setGuestName(readPlayerName()); setHasCharacter(hasPlayableCharacter()); setLookRevision(n => n + 1);
  }
  useEffect(() => { loadSession().then(refreshProfile).catch(() => setAccount(null)); }, []);
  useEffect(() => {
    connection.onReward = (paid) => { setReward(paid); setAccount((state) => state?.account ? { ...state, account: { ...state.account, coins: paid.balance } } : state); };
  }, [connection]);
  /** Vuelve a leer el godín en uso (menú, gafete) y lo sube a la cuenta. */
  function godinChanged() { setGuestName(readPlayerName()); setHasCharacter(hasPlayableCharacter()); setLookRevision(n => n + 1); syncProfile(); }
  function newGodin() {
    const roster = readRoster();
    // Sin lugar para otro: se elige cuál editar o borrar.
    if (roster.list.length >= maxGodines) { setSwitching(true); return; }
    setSwitching(false); setFreshGodin(roster.list.length > 0); setCreatingCharacter(true);
  }
  function toggleAccount() {
    if (!account?.account) { setGuest(false); setGuestMode(false); setAskLogin(true); return; }
    signOut().then((state) => { setAccount(state); setGuestMode(false); setAskLogin(true); }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  }
  function update<K extends keyof ViewSettings>(key: K, value: ViewSettings[K]) { setSettings((current) => ({ ...current, [key]: value })); }

  const pending = network.phase === 'connecting' || network.phase === 'reconnecting';

  const inRoom = network.phase === 'connected';
  const inLobby = inRoom && network.lobby?.phase === 'lobby';
  const inResults = inRoom && network.lobby?.phase === 'results';
  const preparing = inRoom && (network.lobby?.phase === 'loading' || network.lobby?.phase === 'countdown');
  const [showScores, setShowScores] = useState(false);
  useEffect(() => {
    const key = (down: boolean) => (event: KeyboardEvent) => { if (normalizeCode(event.code) === bindings.scores && locked) { event.preventDefault(); setShowScores(down); } };
    const down = key(true), up = key(false);
    if (!locked) setShowScores(false);
    document.addEventListener('keydown', down); document.addEventListener('keyup', up);
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); };
  }, [locked, bindings.scores]);

  /** Jugando solo: otro modo o mapa se carga aquí mismo, sin salir de la pantalla. */
  function chooseSolo(id: MapId) {
    const url = new URL(location.href);
    url.searchParams.set('map', id); url.searchParams.set('entrada', 'solo'); history.replaceState(null, '', url);
    connection.mapId = id; setReady(false); setSelectedMap(id);
  }

  async function enter() {

    setError('');
    // Sin personaje y nombre no se entra: se abre el creador.
    if (!hasCharacter) { setCreatingCharacter(true); return; }

    try { if (mode === 'group' && !inRoom) await session.current?.join(guestName); else await session.current?.lock(); }

    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }

  }

  /** En grupo: entrar a una sala de la lista o crear una nueva. */
  async function joinRoom(target: JoinTarget) {
    setError('');
    if (!hasCharacter) { setCreatingCharacter(true); return; }
    try { await session.current?.join(guestName, target); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  /** «Corre por tu nómina» a solas: se abre una sala propia con una sola persona y se pone ese modo; quien la creó la inicia cuando quiera. */
  async function startSoloPayroll() {
    await joinRoom({ create: `Nómina de ${guestName}`.slice(0, 24), solo: true });
    if (connection.connected) connection.sendLobby({ type: 'mode', mode: 'payroll' });
  }
  const listRooms = useCallback(() => connection.listRooms(), [connection]);

  const [showOptions, setShowOptions] = useState(false);
  const [showKick, setShowKick] = useState(false);
  // Esc dentro de una partida abre la pausa; el menú principal es solo para antes de entrar.
  // Ya conectado pero aún sin el estado de la sala: unos instantes en que no se muestra ningún menú (así no sale un «Entrar a la sala» de más).
  const joining = inRoom && !network.lobby;
  const paused = !locked && !inLobby && !inResults && !preparing && !joining && (inRoom || network.phase === 'reconnecting' || (network.phase === 'local' && started));
  const mainMenu = !locked && !inLobby && !inResults && !preparing && !paused && !joining;
  // La entrada (Google o invitado) sale en el menú principal; los enlaces directos y las pruebas la omiten.
  const loginOpen = mainMenu && account !== undefined && !account?.account && (askLogin || (!startedInSetup && !navigator.webdriver && !guest));
  // Jugar solo tiene su propia sala de espera, con modo y mapa.
  const soloLobby = mainMenu && step === 'setup' && mode === 'solo' && network.phase === 'local';
  const homeScreen = mainMenu && !soloLobby;
  // Escritorio: ambiente de oficina. Salas y sala de espera (tras «Iniciar partida»): la canción. En partida, silencio.
  const menuTrack = homeScreen ? (step === 'home' ? 'office' : 'battle') : inLobby || soloLobby ? 'battle' : null;
  useEffect(() => menuTrack ? startHomeMusic(menuTrack) : undefined, [menuTrack]);
  const [musicOff, setMusicOff] = useState(isMusicMuted);
  const toggleMusic = () => { const off = !isMusicMuted(); setMusicMuted(off); setMusicOff(off); syncProfile(); };
  useEffect(() => { session.current?.setMenuView(mainMenu); }, [mainMenu, ready]);
  useEffect(() => { session.current?.setMenuAside(creatingCharacter); }, [creatingCharacter, ready]);
  useEffect(() => { if (inLobby || inResults) setStarted(false); }, [inLobby, inResults]);
  useEffect(() => { if (locked || inLobby || inResults) setShowOptions(false); }, [locked, inLobby, inResults]);

  // En la sala de espera (en grupo o solo), el engrane y Escape abren el mismo menú.
  const [lobbyMenu, setLobbyMenu] = useState<'menu' | 'options' | 'kick' | null>(null);
  useEffect(() => { setMusicOff(isMusicMuted()); }, [lobbyMenu]);
  const waitingRoom = inLobby || soloLobby;
  useEffect(() => {
    if (!waitingRoom) { setLobbyMenu(null); return; }
    const onKey = (event: KeyboardEvent) => {
      // Con una ventana abierta (el Archivero), Escape es de esa ventana.
      if (event.code !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setLobbyMenu((current) => current === null ? 'menu' : current === 'menu' ? null : 'menu');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [waitingRoom]);

  // En partida, Escape abre la pausa (lo hace el navegador al soltar el mouse) y Escape otra vez la cierra. Para volver a
  // capturar el mouse el navegador exige un clic, así que al cerrarla queda la pantalla de «clic para seguir».
  const [pauseHidden, setPauseHidden] = useState(false);
  // Al terminar el contador la partida empieza sola: se captura el mouse sin pedir otro botón. El navegador solo lo permite si hubo un clic
  // reciente (el de «Iniciar»); si lo rechaza, queda el aviso de «Haz clic para jugar» como respaldo.
  const matchPhase = network.lobby?.phase;
  useEffect(() => {
    if ((matchPhase === 'countdown' || matchPhase === 'playing') && !locked) void session.current?.autoLock?.();
  }, [matchPhase]); // eslint-disable-line react-hooks/exhaustive-deps
  // Si no se pudo, el primer clic o tecla desbloquea el sonido.
  useEffect(() => {
    const once = () => session.current?.unlockAudio?.();
    window.addEventListener('pointerdown', once, { once: true }); window.addEventListener('keydown', once, { once: true });
    return () => { window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); };
  }, []);
  useEffect(() => { if (!paused) setPauseHidden(false); }, [paused]);
  useEffect(() => {
    if (!paused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      if (showOptions) setShowOptions(false);
      else if (showKick) setShowKick(false);
      else if (started) {
        // Al cerrar el menú se intenta devolver el mouse al juego de una vez; si el navegador lo rechaza, queda el aviso de «Haz clic para seguir».
        if (!pauseHidden) void session.current?.autoLock?.();
        setPauseHidden((hidden) => !hidden);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [paused, showOptions, showKick, started, pauseHidden]);

  function quitToMenu() { setStarted(false); setShowOptions(false); setStep('home'); if (network.phase === 'local') session.current?.reset(); else void leave(); }

  async function leave() { try { await connection.leave(); session.current?.reset(); setMode('solo'); setStep('home'); setStarted(false); setError(''); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } }
  // Si la votación te saca de la sala, vuelves al menú con el motivo (y la conexión ya la cerró el servidor).
  useEffect(() => { if (network.kickedOut) void leave().then(() => setError('Te expulsaron de la sala por votación.')); }, [network.kickedOut]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!paused) setShowKick(false); }, [paused]);

  return <main className={`arena ${locked ? 'is-playing' : ''} ${propHunt ? 'is-hunt' : ''} ${homeScreen ? 'is-home' : ''} ${homeScreen && step === 'setup' ? 'is-setup' : ''}`}>

    <div ref={canvasRef} className="game-view" />
    {underwater && <div className="underwater-veil" aria-hidden="true" />}
    {healing && !inLobby && !preparing && (inRoom || locked) && <div className="heal-feedback" data-testid="heal-feedback" aria-hidden="true"><div className="heal-vignette" /></div>}
    {combat?.damage && !inLobby && !preparing && (inRoom || locked) && <DamageOverlay damage={combat.damage} />}
    {error && (inLobby || inResults || preparing) && <div className="room-error" role="alert">{error}{fatal && <button type="button" onClick={() => { setFatal(false); setError(''); setSceneAttempt(n => n + 1); }}>Volver a cargar el mapa</button>}</div>}
    {network.phase !== 'local' && <KickVote network={network} onVote={(yes) => connection.sendKick({ type: 'vote', yes })} />}
    {network.lobby?.ffa && <FfaMatch network={network} showScores={showScores} onAgain={() => connection.sendLobby({ type: 'again' })} onLeave={() => { void leave(); }} />}
    {payrollMode && push && locked && <div className={`push-prompt ${push.ready ? '' : 'is-waiting'}`} role="status" aria-live="polite"><kbd>{keyLabel(bindings.interact)}</kbd> {push.ready ? `Empujar a ${push.name}` : `Empujar a ${push.name} (esperando)`}</div>}
    {payrollMode && stamina && locked && network.players.find(p => p.id === network.sessionId)?.alive !== false && <div className={`stamina ${stamina.tired ? 'is-tired' : ''}`} role="meter" aria-label="Aire para correr" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(stamina.value * 100)}><span><i style={{ width: `${stamina.value * 100}%` }} /></span><small>{stamina.tired ? 'AGOTADO: solo caminas' : 'Shift: correr'}</small></div>}

    {propHunt && hunt && <HuntBlind hunt={hunt} quiet={!locked} />}

    <header className="top-bar" aria-label="Estado de la práctica">

      <a className="wordmark" href="/" aria-label="Office Warfare, volver al inicio">OW<span>OFFICE<br />WARFARE</span></a>

      {!(payrollMode && network.lobby?.phase !== 'lobby') && <div className="map-tag"><i />{maps[selectedMap].name}<span>{inTower ? towerData.pisos[area]?.nombre : isBalneario(selectedMap) ? 'TEAM BUILDING' : isVecindario(selectedMap) ? 'COLONIA LOS GODINES' : 'ARENA DE PRÁCTICA'}</span></div>}

      <div className="build-tag">{connectionLabels[network.phase]} <span>{mode === 'group' ? (propHunt ? 'PROP HUNT' : 'TODOS CONTRA TODOS') : 'PRÁCTICA'}</span></div>

    </header>

    {locked && <>

      {propHunt && hunt && <HuntOverlay hunt={hunt} freeCamera={freeCamera} />}

      {combat && <>

        {(underwater || combat.air < 1) && <div className={`air-meter ${combat.air <= 0.25 ? 'is-low' : ''}`} role="meter" aria-label="Aire" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(combat.air * 100)}>
          <strong>{combat.air > 0 ? 'AIRE' : '¡SIN AIRE!'}</strong><span><i style={{ width: `${combat.air * 100}%` }} /></span><small>{keyLabel(bindings.jump)}: subir · {keyLabel(bindings.crouch)}: hundirte</small>
        </div>}

        {!(propHunt && hunt?.role === 'hidden') && <>
          {!payrollMode && <HudBadge combat={combat} name={guestName} modeLabel={propHunt ? 'Prop Hunt' : mode === 'group' ? 'Todos contra todos' : 'Práctica'} />}
          {!payrollMode && <><HudAmmo combat={combat} />
          <HudWeaponBar active={combat.weaponId} loadout={combat.loadout} />
          <HudScoreNote eliminations={combat.eliminations} deaths={combat.deaths} />
          <HudHint inTower={inTower || isVecindario(selectedMap)} /></>}
        </>}

        {combat.hit && <div className="hit-marker" data-testid="hit-marker">×</div>}

        {!combat.alive && <div className={`respawn-message ${network.lobby?.ffa?.settings.mapId === 'nomina' ? 'is-free-camera' : ''}`} role="status">{network.lobby?.ffa?.settings.mapId === 'nomina' ? 'WASD: volar · Espacio / C: subir y bajar' : propHunt && hunt?.role === 'hunter' ? `Sales a cazar en ${combat.respawnSeconds} s` : `Vuelves en ${combat.respawnSeconds} s`}</div>}

        {/* Un solo aviso: si te sacaron a ti, sale en segunda persona («X te sacó…»); si no, el de quien salió. */}
        {(combat.deathNotice || combat.feed) && <HudFeedNote text={combat.deathNotice || combat.feed} />}

      </>}

      {!payrollMode && !(propHunt && hunt?.phase === 'hiding' && hunt.role === 'hunter') && <HudCrosshair hit={!!combat?.hit} />}

    </>}

    {propHunt && hunt && inRoom && locked && <HuntScoreboard hunt={hunt} />}

    {propHunt && hunt && locked && showScores && <ScoreTable hunt={hunt} />}

    {inResults && !network.lobby?.ffa && <Podium network={network} onAgain={() => session.current?.playAgain()} onLeave={() => { void leave(); }} />}

    {soloLobby && <Lobby onMenu={() => setLobbyMenu('menu')} blocked={lobbyMenu !== null} network={{ ...network, roomId: '', mapId: selectedMap, sessionId: 'solo', players: [{ id: 'solo', name: guestName, appearance: readCharacterLook(), connected: true }] as unknown as NetworkStatus['players'], lobby: { phase: 'lobby', host: 'solo', ready: [], round: 0, settings: { ...defaultHuntSettings }, maxPlayers: networkConfig.defaultPlayers } }}
      propHunt={propHunt} title={propHunt ? 'Prop Hunt' : 'Todos contra todos'} solo={{ canEnter: ready && !pending && loadedMap === selectedMap, onMap: chooseSolo }}
      onMode={(next) => next === 'payroll' ? void startSoloPayroll() : chooseSolo(next === 'prop-hunt' ? (isBalneario(selectedMap) ? 'balneario-props' : 'office-tower-props') : (isBalneario(selectedMap) ? 'balneario' : 'office-tower'))}
      onStart={() => { void enter(); }} onLeave={() => setStep('home')} onReady={() => {}} onSettings={() => {}} onFfaSettings={() => {}} onHuntMap={() => {}} onLoadout={() => {}} />}

    {inLobby && <Lobby onMaxPlayers={(maxPlayers) => connection.sendLobby({ type: 'max-players', maxPlayers })} onMenu={() => setLobbyMenu('menu')} blocked={lobbyMenu !== null} onMode={(next) => connection.sendLobby({ type: 'mode', mode: next })} onSettings={(next) => connection.sendLobby({ type: 'settings', settings: next })} onFfaSettings={(settings) => connection.sendLobby({ type: 'ffa-settings', settings })} onHuntMap={(mapId) => connection.sendLobby({ type: 'hunt-map', mapId })} network={network} propHunt={propHunt} title={propHunt ? 'Prop Hunt' : 'Todos contra todos'}
      onChat={(text) => connection.sendChat(text)} onKick={(id) => connection.sendKick({ type: 'start', targetId: id })} onLoadout={(weapons) => connection.sendLobby({ type: 'loadout', weapons })} onReady={(ready) => connection.sendLobby({ type: 'ready', ready })} onStart={() => connection.sendLobby({ type: 'start' })} onLeave={() => { void leave(); }} />}

    {waitingRoom && lobbyMenu && <div className="menu-backdrop pause-backdrop lobby-menu"><PauseBoard>
      {lobbyMenu === 'options' ? <ViewOptions settings={settings} onChange={update} onBack={() => setLobbyMenu('menu')} /> : lobbyMenu === 'kick' ? <KickList network={network} onStart={(id) => connection.sendKick({ type: 'start', targetId: id })} onBack={() => setLobbyMenu('menu')} /> : <>
        <h2>Menú</h2>
        <button type="button" autoFocus className="primary wb-btn wb-yellow" onClick={() => setLobbyMenu(null)}>Seguir en la sala <span>↗</span><WbIcon name="stapler" /></button>
        <button type="button" className="secondary wb-btn wb-blue" onClick={() => setLobbyMenu('options')}>Opciones<WbIcon name="gear" /></button>
        <button type="button" className="secondary wb-btn wb-ink" onClick={toggleMusic}>{musicOff ? 'Activar la música' : 'Silenciar la música'}<span aria-hidden="true">{musicOff ? '🔇' : '🔊'}</span></button>
        {inLobby && isRoomHost(network) && network.players.filter(p => !p.bot).length > 1 && <button type="button" className="secondary wb-btn wb-ink" onClick={() => setLobbyMenu('kick')}>Expulsar a alguien</button>}
        <button type="button" className="secondary wb-btn wb-red" onClick={() => { setLobbyMenu(null); if (inLobby) void leave(); else setStep('home'); }}>{inLobby ? 'Salir de la sala' : 'Volver al menú'}<WbIcon name="exit" /></button>
      </>}
    </PauseBoard></div>}

    {joining && <div className="click-to-play" role="status"><p>Entrando a la sala…</p></div>}

    {/* La partida ya empezó: sin menú. El navegador exige un clic para capturar el mouse, así que basta con un clic en cualquier parte. */}
    {paused && (!started || pauseHidden) && !showOptions && <div className="click-to-play" role="button" tabIndex={0} aria-label="Haz clic para jugar" onClick={() => { void enter(); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') void enter(); }}><p>{started ? 'Haz clic para seguir · Esc: menú' : 'Haz clic para jugar'}</p></div>}

    {paused && ((started && !pauseHidden) || showOptions) && <div className="menu-backdrop pause-backdrop"><PauseBoard>
      {showOptions ? <ViewOptions settings={settings} onChange={update} onBack={() => setShowOptions(false)} /> : showKick ? <KickList network={network} onStart={(id) => connection.sendKick({ type: 'start', targetId: id })} onBack={() => setShowKick(false)} /> : <>
        <h2>{started ? 'Pausa' : '¡Empezó la partida!'}</h2>
        {network.phase !== 'local' && <p className="connection-status" role="status">{connectionLabels[network.phase]}{inRoom && <> · <span data-testid="player-count">{network.players.filter(p => !p.bot).length}/{network.lobby?.maxPlayers ?? networkConfig.defaultPlayers}</span> personas · Sala <strong>{network.roomId}</strong></>}</p>}
        {error && <p role="alert" className="error-message">{error}</p>}
        <button className="primary wb-btn wb-yellow" disabled={!ready || pending} onClick={() => { void enter(); }}>{pending ? connectionLabels[network.phase] : network.phase === 'local' ? 'Continuar recorrido' : !network.lobby ? 'Entrar a la sala' : started ? 'Seguir jugando' : 'Entrar a la partida'} <span>↗</span><WbIcon name="stapler" /></button>
        <button type="button" className="secondary wb-btn wb-blue" onClick={() => setShowOptions(true)}>Opciones<WbIcon name="gear" /></button>
        {isRoomHost(network) && network.lobby && network.lobby.phase !== 'lobby' && network.lobby.phase !== 'results' && <button type="button" className="secondary wb-btn wb-ink" onClick={() => { connection.sendLobby({ type: 'stop' }); setStarted(false); }}>Terminar y volver a la sala de espera<WbIcon name="undo" /></button>}
        {isRoomHost(network) && network.players.filter(p => !p.bot).length > 1 && <button type="button" className="secondary wb-btn wb-ink" onClick={() => setShowKick(true)}>Expulsar a alguien</button>}
        {network.phase === 'local' && <button type="button" className="secondary wb-btn wb-ink" onClick={() => session.current?.reset()}>Volver al punto de inicio<WbIcon name="undo" /></button>}
        {network.phase === 'local' && <button type="button" className="secondary wb-btn wb-ink" onClick={() => { setStarted(false); setShowOptions(false); setMode('solo'); setStep('setup'); session.current?.reset(); }}>Volver a la sala de espera<WbIcon name="undo" /></button>}
        <button type="button" className="secondary wb-btn wb-red" onClick={quitToMenu}>{network.phase === 'local' ? 'Salir al menú principal' : 'Salir de la partida'}<WbIcon name="exit" /></button>
      </>}
    </PauseBoard></div>}

    {mainMenu && showOptions && <HomeSettings onClose={() => setShowOptions(false)}>
      <ViewOptions settings={settings} onChange={update} onBack={() => setShowOptions(false)} />
    </HomeSettings>}

    {mainMenu && step !== 'setup' && error && <div className="room-error" role="alert">{error}{fatal && <button onClick={() => { setFatal(false); setError(''); setSceneAttempt(n => n + 1); }}>Volver a cargar la oficina</button>}</div>}

    {homeScreen && step === 'setup' && <div className="setup-tools" inert={showOptions}>
      <button type="button" aria-label={hasCharacter ? 'Editar mi personaje' : 'Crea tu personaje'} title={hasCharacter ? 'Editar mi personaje' : 'Crea tu personaje'} onClick={() => setCreatingCharacter(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.5 3.6-7 8-7s8 2.5 8 7" /></svg></button>
      <button type="button" aria-label="Opciones" title="Opciones" onClick={() => setShowOptions(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M9.8 5L10.2 2.4L13.8 2.4L14.2 5L15.3 5.5L17.6 3.9L20.1 6.4L18.5 8.7L19 9.8L21.6 10.2L21.6 13.8L19 14.2L18.5 15.3L20.1 17.6L17.6 20.1L15.3 18.5L14.2 19L13.8 21.6L10.2 21.6L9.8 19L8.7 18.5L6.4 20.1L3.9 17.6L5.5 15.3L5 14.2L2.4 13.8L2.4 10.2L5 9.8L5.5 8.7L3.9 6.4L6.4 3.9L8.7 5.5Z" /></svg></button>
    </div>}

    {homeScreen && <HomeMenu blocked={showOptions || loginOpen} hideGodin={creatingCharacter} rooms={step === 'setup'} name={guestName} revision={String(lookRevision)} onStart={() => { setMode('group'); setStep('setup'); }} onCharacter={newGodin} onSwitch={() => setSwitching(true)} onShop={() => setShopping(true)} onOptions={() => setShowOptions(true)} onExit={toggleAccount}>
      <div className="rooms-board menu-panel">
        <header className="rooms-title"><h2>Partidas multijugador</h2></header>
        {mode === 'group' && (network.phase === 'local' || network.phase === 'disconnected') && !fatal ? <>
          {!hasCharacter && <p className="room-note">Primero crea tu godín: al elegir una sala se abre el creador.</p>}
          {error && <p role="alert" className="error-message">{error}</p>}
          {ready || pending ? <RoomBrowser onList={listRooms} onJoin={(target) => { void joinRoom(target); }} disabled={pending} /> : <p className="room-loading" role="status">Preparando la oficina… En un momento puedes crear una sala o unirte.</p>}
        </> : <>
          <p>{error ? 'No se pudo entrar. Inténtalo otra vez.' : !hasCharacter ? 'Primero crea tu godín.' : 'Entrando a la sala…'}</p>
          {error && <p role="alert" className="error-message">{error}</p>}
          {fatal ? <button className="primary" onClick={() => { setFatal(false); setError(''); setSceneAttempt(n => n + 1); }}>Volver a cargar</button> : <button className="primary" disabled={!ready || pending} onClick={() => { void enter(); }}>{!ready ? 'Preparando la oficina…' : pending ? 'Entrando…' : 'Entrar a sala'}</button>}
          {network.phase !== 'local' && <button className="setup-options" disabled={network.phase === 'connecting'} onClick={() => { void leave(); }}>Salir de la sala</button>}
        </>}
        <footer className="rooms-footer">
          <button type="button" className="character-close" onClick={() => setStep('home')}>← Volver al menú</button>
          {network.phase === 'local' && <button type="button" className="rooms-solo" onClick={() => setMode('solo')}>Jugar solo →</button>}
        </footer>
      </div>
    </HomeMenu>}

    <footer className="bottom-bar">

      <div className="floor-label"><span>{inTower ? String(area+1).padStart(2,'0') : '01'} /</span> {inTower ? towerData.pisos[area]?.nombre.toUpperCase() : flatArea.toUpperCase()}</div>

      <div className="performance" aria-label="Rendimiento" aria-live="off">

        <span data-testid="fps">{diagnostics ? Math.round(diagnostics.fps) : '—'} <small>FPS</small></span>

        <span>{diagnostics ? diagnostics.frameMs.toFixed(1) : '—'} <small>MS</small></span>

        <span data-testid="backend">{diagnostics?.backend ?? 'Cargando'}</span>

        {network.phase !== 'local' && <><span data-testid="connection-state">{connectionLabels[network.phase]}</span><span>{network.latencyMs === null ? '—' : Math.round(network.latencyMs)} <small>MS RED</small></span></>}

      </div>

    </footer>

    {debugTools && ready && !inLobby && !inResults && <details className="weapon-inspector" onToggle={(event) => session.current?.setWeaponPreviewVisible(event.currentTarget.open)}><summary>Modelo {weaponAssets[initialWeaponAssetId].name}</summary>

      <p>Prueba visual de las animaciones importadas.</p><div>

        {Object.entries(weaponAssets[initialWeaponAssetId].animations).map(([action, clip]) => <button key={clip} onClick={() => session.current?.previewWeaponAnimation(clip)}>{({ fire: 'Ver disparo', fireLast: 'Ver último disparo', reload: 'Ver recarga', reloadEmpty: 'Ver recarga vacía' } as Record<string, string>)[action]}</button>)}

        <button onClick={() => session.current?.resetWeaponPreview()}>Restablecer modelo</button>

      </div></details>}

    {debugTools && diagnostics && <details className="diagnostics"><summary>Diagnóstico</summary><dl>

      <dt>Vista</dt><dd>{diagnostics.resolution}</dd><dt>Frame p95</dt><dd>{diagnostics.frameP95Ms.toFixed(1)} ms</dd>

      <dt>Llamadas de dibujo</dt><dd>{diagnostics.drawCalls}</dd><dt>Triángulos visibles</dt><dd>{Math.round(diagnostics.triangles)}</dd>

      <dt>Mallas activas</dt><dd>{diagnostics.meshes}</dd><dt>Paso de movimiento</dt><dd>{diagnostics.simulationMs.toFixed(2)} ms</dd>

      <dt>Pasos procesados</dt><dd>{diagnostics.tick}</dd><dt>Red</dt><dd>{connectionLabels[network.phase]}</dd>

      {network.phase !== 'local' && <><dt>Pasos/s del servidor</dt><dd>{network.serverTickRate.toFixed(1)}</dd><dt>Simulación servidor</dt><dd>{network.serverSimulationMs.toFixed(2)} ms</dd><dt>Correcciones</dt><dd>{network.corrections}</dd><dt>Mensajes recibidos / enviados</dt><dd>{Math.round(network.receivedBytesPerSecond)} / {Math.round(network.sentBytesPerSecond)} B/s*</dd><dt>*Carga estimada</dt><dd>Representación JSON</dd></>}

    </dl></details>}

    {mainMenu && account !== undefined && !showOptions && !switching && !creatingCharacter && !shopping && <AccountChip name={account?.account?.name ?? null} coins={account?.account?.coins} onClick={toggleAccount} />}
    {reward && !locked && <RewardNote reward={reward} onClose={() => setReward(null)} />}
    {loginOpen && <LoginScreen session={account} onSignedIn={(state) => { setAskLogin(false); refreshProfile(state); }} onGuest={() => { setGuest(true); setGuestMode(true); setAskLogin(false); }} />}
    {!intro && inRoom && network.connection && <ConnectionBadge connection={network.connection} />}
    {!intro && <DiagnosticsPanel open={showStats} onToggle={() => setShowStats((open) => !open)} diagnostics={diagnostics} inRoom={inRoom} roomLatencyMs={network.latencyMs} />}
    {intro && <IntroSplash ready={ready} onDone={() => setIntro(false)} />}

    {shopping && <Treasury session={account ?? null} onBought={setAccount} onClose={() => setShopping(false)} onLogin={() => { setShopping(false); toggleAccount(); }} />}
    {switching && <GodinPicker onClose={() => setSwitching(false)} onNew={newGodin} onEdit={() => { setSwitching(false); setFreshGodin(false); setCreatingCharacter(true); }} onChanged={godinChanged} />}
    {creatingCharacter && <CharacterCreator owned={account?.account ? account.account.pieces : null} fresh={freshGodin} onSaved={() => keepSaved(rosterBefore.current, freshGodin)} onClose={() => { setCreatingCharacter(false); setFreshGodin(false); godinChanged(); }} />}

  </main>;

}

