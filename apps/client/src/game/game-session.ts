import { WaterSounds, isWet } from './water-sounds';
import { runCappedRenderLoop } from './render-cap';
import { waterSurface, findPushTarget } from '@office/simulation';
import { nominaObstaculos, obstaculoCiclo, obstaculoConfig, obstaculoCruce, obstaculoReloj, obstaculoRelojCruce, obstaculoSonidos, obstaculoSuena } from '@office/game-config/nomina-obstaculos';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { createMovementState, ArenaSimulation, aimOrigin, liftHeight, cabinShell, pickupSpots, heliCamera } from '@office/simulation';
import { createPickupEffects } from './pickup-effects';
import { createEjections } from './ejections';
import { createJugEffects } from './jug-effects';
import { releasePoint } from './throwable-view';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { mugModelUrl } from '../assets/weapon-resources';
import jugModelUrl from '../../../../assets/optimized/effects/garrafon/OWGarrafon.glb?url';
import type { PickupKind } from '@office/game-config';
import { createPropView } from './prop-view';
import { HuntPresentation } from './hunt-presentation';
import type { HuntHUD } from './hunt-presentation';
import { isTower, isArena, isBalneario, isVecindario, isEscritorios, isHuntMap, isPayroll, liftSpec, heliSpawn } from '@office/game-config/maps';
import { createNominaScene } from './nomina-scene';
import { PayrollSong } from './payroll-song';
import { nominaData } from '@office/game-config/nomina-data';
import type { HuntSettings } from '@office/game-config/prop-hunt';
import type { FfaSettings } from '@office/game-config/ffa';
import type { MovementState } from '@office/simulation';
import { defaultViewSettings, fpsConfig, grenadeConfig, pickupConfig, networkConfig } from '@office/game-config';
import type { ViewSettings, WeaponId } from '@office/game-config';
import { weaponAssets } from '@office/game-config/weapon-assets';
import type { WeaponAssetDefinition } from '@office/game-config/weapon-assets';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { maps } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { createBuildingScene } from './building-scene';
import { createBalnearioScene } from './balneario-scene';
import { createVecindarioScene } from './vecindario-scene';
import { createEscritoriosScene } from './escritorios-scene';
import { createHelicopterView } from './helicopter-view';
import { createHeliKeyView } from './heli-key-view';
import { createRocketEffects } from './rocket-effects';
import { createRenderEngine } from './render-engine';
import { createPracticeScene } from './practice-scene';
import { CameraController } from './camera-controller';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { InputManager } from './input-manager';
import { FixedLoop } from './fixed-loop';
import { PerformanceMonitor } from './performance-monitor';
import { flyCamera, stillInput } from './free-camera';
import type { PropView } from './free-camera';
import type { Diagnostics } from './performance-monitor';
import { NetworkManager } from '../network/network-manager';
import type { JoinTarget } from '../network/network-manager';
import type { NetworkStatus } from '../network/network-status';
import { RemoteAvatars } from './remote-avatars';
import { createWeaponArsenal } from './weapon-arsenal';
import { createBulletEffects } from './bullet-effects';
import type { BulletEffects } from './bullet-effects';
import { neutralInput } from '@office/protocol';
import type { CombatState } from '@office/protocol';
import { CombatAudio } from './combat-audio';
import { createGrenadeEffects } from './grenade-effects';
import { blastWalls, clearance } from './blast-walls';
import { occlusion } from './sound-occlusion';
import { aimPoint } from './impact';
import { Footsteps, gaits, surfaceAt } from './footsteps';
import type { GrenadeEffects } from './grenade-effects';
import { CombatPresentation } from './combat-presentation';
import type { CombatHUD } from './combat-presentation';
import type { WeaponModelSnapshot } from './weapon-model';
export interface SessionCallbacks { onFreeCamera(active: boolean): void; onStamina(value: number, tired: boolean): void; onPush(target: { name: string; ready: boolean } | null): void; onUnderwater(under: boolean): void; onHunt(hud: HuntHUD): void; onArea(floor: number): void; onCombat(hud: CombatHUD): void; onLock(locked: boolean): void; onError(message: string): void; onDiagnostics(data: Diagnostics): void; onNetwork(status: NetworkStatus): void }
export interface DebugSnapshot { mug: ReturnType<GrenadeEffects['stats']>; state: MovementState; intent: ReturnType<InputManager['read']>; effects: ReturnType<BulletEffects['stats']>; yaw: number; pitch: number; locked: boolean; tick: number; backend: string; fov: number; cameraY: number; renderScale: number; diagnostics: Diagnostics | null; network: ReturnType<NetworkManager['debug']>; remoteAvatars: number; avatarModels: ReturnType<RemoteAvatars['snapshot']>; weapon: WeaponModelSnapshot; combat: CombatState; audio: ReturnType<CombatAudio['snapshot']>; map: { id: string; environment: ArenaSimulation['environment']['state']; visual: unknown }; hunt: unknown }
declare global { interface Window { __officeDebug?: { snapshot(): DebugSnapshot } } }
export async function createGameSession(host: HTMLElement, callbacks: SessionCallbacks, mapId: MapId = 'office-tower', sharedNetwork?: NetworkManager) {
  const map = maps[mapId];
  const { engine, backend, fallback, canvas } = await createRenderEngine(host);
  canvas.setAttribute('aria-label', `Arena ${map.name}`);
  try {
    const world = isEscritorios(mapId) ? await createEscritoriosScene(engine) : isTower(mapId) ? await createBuildingScene(engine, isHuntMap(mapId)) : isBalneario(mapId) ? await createBalnearioScene(engine, isHuntMap(mapId)) : isVecindario(mapId) ? await createVecindarioScene(engine) : isPayroll(mapId) ? await createNominaScene(engine) : { ...createPracticeScene(engine), update: undefined, snapshot: undefined, enableAudio: undefined, setAudioSink: undefined, dispose: undefined };
    const camera = new CameraController(world.scene);
    // El edificio tiene cielo y ciudad a lo lejos: hay que ver más allá de los 100 m.
    if (isArena(mapId)) camera.camera.maxZ = 1500;
    // Cámara de presentación: nunca modifica la posición de la simulación.
    const vista = map.spawns[Math.floor(Math.random() * map.spawns.length)] ?? map.spawn;
    const menuCamera = new FreeCamera('menu-camera', new Vector3(vista.x, vista.y + 1.7, vista.z), world.scene);
    menuCamera.maxZ = 1500;
    menuCamera.setTarget(new Vector3(0, vista.y + 1.45, isArena(mapId) ? 0 : 3));
    let menuView = false;
    // Con el creador abierto la cámara del menú mira hacia otro lado de la oficina, para que no se vea otro personaje detrás.
    const menuTarget = new Vector3(0, vista.y + 1.45, isArena(mapId) ? 0 : 3);
    const setMenuAside = (aside: boolean) => {
      const dx = menuTarget.x - vista.x, dz = menuTarget.z - vista.z, turn = aside ? 2.2 : 0;
      menuCamera.setTarget(new Vector3(vista.x + dx * Math.cos(turn) - dz * Math.sin(turn), menuTarget.y, vista.z + dx * Math.sin(turn) + dz * Math.cos(turn)));
    };
    // El cañón se dibuja con otra cámara (la del arma). Para que la bala salga de él, se proyecta su punto
    // en pantalla sobre un rayo de la cámara del mundo, un poco por delante de los ojos.
    const muzzleInWorld = (id: WeaponId) => {
      const m = weapon.muzzleView(), cam = camera.camera;
      if (m[2] < 0.05) return null;
      const weaponHalf = Math.tan(weaponAssets[id].firstPerson.fovDegrees * Math.PI / 360), distance = 0.45;
      const k = distance * Math.tan(cam.fov / 2) / (m[2] * weaponHalf);
      const right = cam.getDirection(Vector3.Right()), up = cam.getDirection(Vector3.Up()), forward = cam.getDirection(Vector3.Forward()), eye = cam.globalPosition;
      return { x: eye.x + right.x * m[0] * k + up.x * m[1] * k + forward.x * distance, y: eye.y + right.y * m[0] * k + up.y * m[1] * k + forward.y * distance, z: eye.z + right.z * m[0] * k + up.z * m[1] * k + forward.z * distance };
    };
    const weapon = await createWeaponArsenal(engine);
    const props = isHuntMap(mapId) ? await createPropView(world.scene, mapId) : null;
    // Las paredes apagan la pista menos que otros ruidos: si no, desde otro cuarto no habría qué seguir.
    const huntView = new HuntPresentation(callbacks.onHunt, mapId, (name, source) => { const ear = earPosition(); combatAudio.spatial(name, source, ear, input.yaw, occlusion(ear, source, worldSolids()) * 0.5); });
    const local = new ArenaSimulation(mapId, Math.floor(Math.random() * 2 ** 31));
    let localPlayer = local.addPlayer('local', 'Invitado');
    const combatAudio = await CombatAudio.load();
    const bulletEffects = await createBulletEffects(world.scene);
    // Todo sonido que viene de un punto del mundo se oye según dónde estás: más bajo si está lejos, del lado
    // donde queda y apagado si hay un muro en medio.
    const footsteps = new Footsteps();
    const waterSounds = new WaterSounds();
    const earPosition = () => ({ x: current.position.x, y: current.position.y + 1.6, z: current.position.z });
    const worldSolids = () => network.active ? network.solids() : local.environment.solids(local.tick);
    const payrollSeen = new Set<string>();
    const obstacleClock = new Map<number, number>();
    let lastStamina = -1, lastTired = false, lastPush = '';
    const payrollSong = isPayroll(mapId) ? new PayrollSong() : null;
    const emitSound = (name: string, source: { x: number; y: number; z: number }) => { const ear = earPosition(); combatAudio.spatial(name, source, ear, input.yaw, occlusion(ear, source, worldSolids())); };
    let deathStart: number | null = null; const deathRoll = (Math.random() < 0.5 ? -1 : 1) * 1.1;
    const pickupEffects = await createPickupEffects(world.scene);
    const pickupSeen: Partial<Record<PickupKind, boolean[]>> = {};
    let pickupMapKey = '', pickupPositions: Record<PickupKind, ReturnType<typeof pickupSpots>> = { vest: [], mug: [], medkit: [], jug: [], sniper: [], bazooka: [] };
    const grenadeEffects = await createGrenadeEffects(world.scene, (name, source) => {
      emitSound(name, source);
      // La taza al explotar deja una mancha de café en el piso.
      if (name === 'explode') {
        // La mancha se achica junto a una pared para no asomar del otro lado.
        const near = clearance({ x: source.x, y: source.y + 0.2, z: source.z }, blastWalls(source, worldSolids(), 2), 0.9);
        bulletEffects.splat('coffee', { x: source.x, y: source.y - grenadeConfig.radius + 0.01, z: source.z }, { x: 0, y: 1, z: 0 }, Math.max(0.3, 2 * near), performance.now());
      }
    }, worldSolids);
    const emitNearest = (name: string, sources: { x: number; y: number; z: number }[]) => {
      const ear = earPosition(); let best = sources[0]; let bestD = Infinity;
      for (const s of sources) { const d = Math.hypot(s.x - ear.x, s.y - ear.y, s.z - ear.z); if (d < bestD) { bestD = d; best = s; } }
      if (best) emitSound(name, best);
    };
    world.setAudioSink?.({ play: emitSound, playNearest: emitNearest, motor: {
      start: () => combatAudio.loopStart('ascensor_motor'),
      move: (source) => { const ear = earPosition(); combatAudio.loopMove('ascensor_motor', source, ear, input.yaw, occlusion(ear, source, worldSolids())); },
      stop: () => combatAudio.loopStop('ascensor_motor') } });
    const heliView = heliSpawn(mapId) ? await createHelicopterView(world.scene) : null;
    const keyView = heliSpawn(mapId) ? createHeliKeyView(world.scene) : null;
    let keyHolder: string | null = null;
    const heliSounds = { once: (name: string, source: { x: number; y: number; z: number }) => emitSound(name, source), loopStart: (name: string) => combatAudio.loopStart(name), loopStop: (name: string) => combatAudio.loopStop(name),
      loopMove: (name: string, source: { x: number; y: number; z: number }) => { const ear = earPosition(); combatAudio.loopMove(name, source, ear, input.yaw, occlusion(ear, source, worldSolids())); } };
    const rocketView = await createRocketEffects(world.scene);
    // Casquillos de los demás: el piso es el de la planta donde caen.
    const worldEjections = await createEjections(world.scene, {
      suelo: (pos) => isTower(mapId) ? Math.max(0, Math.floor((pos.y + 0.05) / 3.6)) * 3.6 : 0,
      alRebotar: (weaponId, pos) => { const ear = earPosition(), at = { x: pos.x, y: pos.y, z: pos.z }; combatAudio.ejection(weaponId === 'ow-m4' || weaponId === 'ow-50' ? 'casing_rifle' : weaponId === 'ow-engrapadora' ? 'casing_staple' : 'casing_pistol', at, ear, input.yaw, occlusion(ear, at, worldSolids())); }
    });
    const jugEffects = await createJugEffects(world.scene, camera.camera, emitSound, worldSolids);
    let underwater = false;
    const dryFog = { mode: world.scene.fogMode, color: world.scene.fogColor.clone(), density: world.scene.fogDensity };
    const combatView = new CombatPresentation(world.scene, weapon, callbacks.onCombat, combatAudio, bulletEffects);
    // Tus propios residuos también caen al piso del mundo: salen a la altura de la cadera, a la derecha.
    combatView.onOwnShot = (player) => {
      const p = player.state.position, fx = Math.sin(input.yaw), fz = Math.cos(input.yaw), y = p.y + (player.state.crouched ? 0.55 : 0.9);
      const node = (at: Vector3) => ({ computeWorldMatrix: () => undefined, getAbsolutePosition: () => at }) as unknown as TransformNode;
      const port = new Vector3(p.x + fx * 0.25 + fz * 0.28, y, p.z + fz * 0.25 - fx * 0.28);
      worldEjections.disparar(player.combat.weapon, { puerto: node(port), boca: node(new Vector3(port.x + fx * 0.2, y, port.z + fz * 0.2)) });
    };
    combatView.muzzleSource = muzzleInWorld;
    combatView.aimSource = (range) => {
      const cam = camera.camera, forward = cam.getDirection(Vector3.Forward()), eye = cam.globalPosition;
      return aimPoint(eye, forward, range, worldSolids());
    };
    // Babylon cancela el «pointerdown» del lienzo y con eso Firefox ya no manda «mousedown»: no se podía disparar.
    // El juego lee el mouse por su cuenta, así que ninguna escena necesita cancelarlo.
    for (const scene of engine.scenes) { scene.preventDefaultOnPointerDown = false; scene.preventDefaultOnPointerUp = false; }
    const input = new InputManager(canvas, callbacks.onLock, callbacks.onError);
    input.yaw = map.spawnYaw;
    let lastArea = -1;
    const monitor = new PerformanceMonitor(world.scene, backend);
    const loop = new FixedLoop();
    let current = createMovementState(map.spawn), previous = current;
    let settings: ViewSettings = { ...defaultViewSettings };
    let lastFrame = performance.now(), tick = 0, simulationMs = 0;
    let lastRender = lastFrame;
    let latestDiagnostics: Diagnostics | null = null;
    let weaponPreviewVisible = false;
    let wasAlive = true;
    let freeCamera: PropView | null = null;
    const endFreeCamera = () => { if (!freeCamera) return; input.yaw = freeCamera.bodyYaw; input.pitch = freeCamera.bodyPitch; freeCamera = null; callbacks.onFreeCamera(false); };
    const avatars = await RemoteAvatars.load(world.scene, world.shadows);
    avatars.unarmed = isPayroll(mapId);
    combatView.othersMuzzle = (id) => avatars.muzzle(id);
    combatView.othersDelayMs = () => network.active ? network.buffer.delayMs : 0;
    // Los casquillos y demás que expulsa un arma solo los ve quien dispara: los avatares de los demás no los sueltan (avatars.ejections queda sin asignar).
    for (const [kind, url] of [['mug', mugModelUrl], ['jug', jugModelUrl]] as const)
      avatars.throwables[kind] = await LoadAssetContainerAsync(url, world.scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
    let lastConnection = 'local';
    let lastLobby: string | undefined;
    const network = sharedNetwork ?? new NetworkManager(() => undefined, callbacks.onError, mapId);
    const unsubscribe = network.subscribe((status) => {
      if (status.phase !== lastConnection) {
        input.clear();
        if (status.phase === 'connected') {
          current = network.predictor.state; previous = current;
          input.yaw = network.localPlayer?.yaw ?? 0; input.pitch = network.localPlayer?.pitch ?? 0;
        }
        if (status.phase === 'reconnecting' || status.phase === 'disconnected') { if (input.locked) document.exitPointerLock(); }
        lastConnection = status.phase;
      }
      if (status.lobby?.phase !== lastLobby) {
        // Al volver a la sala de espera se suelta el mouse; al empezar se mira hacia donde indica el servidor.
        if (status.lobby && status.lobby.phase !== 'playing' && input.locked) document.exitPointerLock();
        if (status.lobby?.phase === 'playing') { input.clear(); input.yaw = network.localPlayer?.yaw ?? input.yaw; input.pitch = 0; current = network.predictor.state; previous = current; combatView.reset(); huntView.reset(); grenadeEffects.clear(); }
        lastLobby = status.lobby?.phase;
      }
      callbacks.onNetwork(status);
    });
    const resize = () => engine.resize();
    window.addEventListener('resize', resize);
    const applySettings = (next: ViewSettings) => {
      settings = { ...next }; input.sensitivity = next.sensitivity;
      engine.setHardwareScalingLevel(1 / (Math.min(window.devicePixelRatio || 1, 2) * next.renderScale));
      world.setShadows(next.shadows); resize();
    };
    applySettings(settings);
    const snapshot = (): DebugSnapshot => structuredClone({ mug: grenadeEffects.stats(), effects: bulletEffects.stats(), state: current, intent: input.read(), yaw: input.yaw, pitch: input.pitch, locked: input.locked, tick, backend, fov: camera.camera.fov, cameraY: camera.camera.position.y, renderScale: settings.renderScale, diagnostics: latestDiagnostics, network: network.debug(), remoteAvatars: avatars.count, avatarModels: avatars.snapshot(), weapon: weapon.snapshot(), combat: network.localPlayer?.combat ?? localPlayer.combat, audio: combatView.audioSnapshot(), map: { id: mapId, environment: network.active ? network.mapState : local.environment.state, visual: world.snapshot?.() ?? null }, hunt: props ? { state: network.active ? network.hunt : local.hunt?.state, view: props.snapshot(), own: { role: (network.localPlayer ?? localPlayer).role, disguise: (network.localPlayer ?? localPlayer).disguise } } : null });
    // Lectura únicamente en desarrollo; no existe en el bundle de producción.
    if (import.meta.env.DEV) window.__officeDebug = { snapshot, local, world } as unknown as { snapshot(): DebugSnapshot };
    let heliAim: { yaw: number; pitch: number } | null = null;
    runCappedRenderLoop(engine, () => {
      const now = performance.now();
      const elapsedMs = now - lastFrame; lastFrame = now;
      network.update(now);
      if (network.active && network.mapId !== mapId) return;
      const running = network.connected || (!network.active && input.locked && !document.hidden);
      const alpha = loop.advance(now / 1000, running, () => {
        const start = performance.now(); previous = current;
        // Al reaparecer, la vista vuelve a donde te puso el servidor ANTES de armar la primera entrada: así no viaja la dirección de cuando moriste.
        const respawned = network.localPlayer ?? localPlayer;
        if (!wasAlive && respawned.combat.alive) { input.yaw = respawned.yaw; input.pitch = respawned.pitch; }
        network.orientationPitch = freeCamera?.bodyPitch ?? input.pitch;
        // Pilotando, al soltar «apuntar» la vista vuelve a como estaba: así el aparato no da un tirón.
        const aiming = input.read().aim && (network.active ? network.mapState : local.environment.state).heli?.pilot === respawned.id;
        if (aiming) heliAim ??= { yaw: input.yaw, pitch: input.pitch };
        else if (heliAim) { input.yaw = heliAim.yaw; input.pitch = heliAim.pitch; heliAim = null; }
        const pressed = input.consume();
        // En «Corre por tu nómina» no hay armas: nada de disparar, apuntar, recargar, lanzar ni cambiar de arma.
        const unarmed = { fire: false, aim: false, reload: false, grenade: false, jug: false, draw: false };
        const intent = freeCamera ? stillInput(pressed, freeCamera) : isPayroll(mapId) ? { ...pressed, ...unarmed } : pressed;
        if (network.active) current = network.step(intent);
        else { local.step(new Map([['local', { ...neutralInput(tick, intent.yaw, freeCamera?.bodyPitch ?? input.pitch), ...intent }]])); current = localPlayer.state; }
        tick++;
        const own = network.localPlayer ?? localPlayer;
        // En línea tu disparo se adelanta; en práctica el mundo es local y ya es inmediato. Bajo el agua las balas van lentas y se esperan.
        const flying = (network.active ? network.mapState : local.environment.state).heli?.pilot === own.id;
        if (network.connected && !underwater && !flying) {
          const round = network.hunt, phase = network.lobby?.phase;
          combatView.trigger(intent, own, (!phase || phase === 'playing') && (!round || (own.role === 'hunter' && round.phase === 'hunting')), performance.now(), input.yaw);
        }
        input.loadout = own.loadout;
        if (!wasAlive && own.combat.alive) { input.yaw = own.yaw; input.pitch = own.pitch; previous = current; weapon.reset(); }
        wasAlive = own.combat.alive;
        simulationMs = performance.now() - start;
      });
      const area = Math.max(0, Math.min(5, Math.floor((current.position.y+0.4)/3.6)));
      if (area !== lastArea) { lastArea = area; callbacks.onArea(area); }
      const own = network.localPlayer ?? localPlayer;
      const solids = () => network.active ? network.solids() : local.environment.solids(local.tick);
      // La cabina se dibuja con la misma fórmula que el servidor y un tiempo fraccionario, no con el valor del último snapshot.
      // Si vas dentro, la cámara usa esa misma altura: así el piso y tus ojos suben juntos, sin saltos ni atravesarlo.
      const mapNow = network.active ? network.mapState : local.environment.state;
      const liftTick = network.active ? network.presentationTick(now) : local.tick + alpha;
      const liftY = liftHeight(mapNow.lift, liftTick, liftSpec(mapId)?.floorHeight);
      const riding = mapNow.lift.riders.includes(own.id);
      const rideY = (s: MovementState): MovementState => riding ? { ...s, position: { ...s.position, y: liftY + (liftSpec(mapId)?.baseY ?? 0) } } : s;
      const thrown = network.active ? network.grenades : local.grenades.list;
      // Punto del mundo donde está tu mano al soltar.
      const handAt = Vector3.TransformCoordinates(new Vector3(releasePoint.x, releasePoint.y, releasePoint.z), camera.camera.getWorldMatrix());
      const hand = { owner: own.id, point: { x: handAt.x, y: handAt.y, z: handAt.z } };
      jugEffects.update(thrown.filter((g) => g.kind === 'jug'), Math.min(elapsedMs / 1000, fpsConfig.maxFrameSeconds), hand);
      jugEffects.wet(own.combat.alive ? own.combat.wet : null);
      grenadeEffects.update(thrown.filter((g) => g.kind !== 'jug'), network.active ? network.status().serverTick : local.tick, Math.min(elapsedMs / 1000, fpsConfig.maxFrameSeconds), hand);
      // Chalecos del piso: los puntos salen del mapa; cuáles están en su lugar, del servidor (o de la simulación local).
      const pickupMap = network.active ? network.mapId : mapId;
      if (pickupMapKey !== pickupMap) { delete pickupSeen.vest; delete pickupSeen.mug; delete pickupSeen.jug; delete pickupSeen.medkit; delete pickupSeen.sniper; delete pickupSeen.bazooka; pickupMapKey = pickupMap; for (const kind of ['vest', 'mug', 'medkit', 'jug', 'sniper', 'bazooka'] as const) pickupPositions[kind] = pickupSpots(kind, maps[pickupMap].spawns, isArena(pickupMap)); }
      pickupEffects.update('vest', pickupPositions.vest, network.active ? network.vests : local.vests.list(), now);
      pickupEffects.update('mug', pickupPositions.mug, network.active ? network.mugs : local.mugs.list(), now);
      pickupEffects.update('medkit', pickupPositions.medkit, network.active ? network.medkits : local.medkits.list(), now);
      pickupEffects.update('jug', pickupPositions.jug, network.active ? network.jugs : local.jugs.list(), now);
      pickupEffects.update('sniper', pickupPositions.sniper, network.active ? network.snipers : local.snipers.list(), now);
      pickupEffects.update('bazooka', pickupPositions.bazooka, network.active ? network.bazookas : local.bazookas.list(), now);
      // Suena cuando un recogible desaparece porque alguien lo tomó (tú o quien esté cerca de ti).
      const onFloor = { vest: network.active ? network.vests : local.vests.list(), mug: network.active ? network.mugs : local.mugs.list(), jug: network.active ? network.jugs : local.jugs.list(), medkit: network.active ? network.medkits : local.medkits.list(), sniper: network.active ? network.snipers : local.snipers.list(), bazooka: network.active ? network.bazookas : local.bazookas.list() };
      for (const kind of ['vest', 'mug', 'jug', 'medkit', 'sniper', 'bazooka'] as const) {
        const before = pickupSeen[kind];
        pickupSeen[kind] = [...onFloor[kind]];
        before?.forEach((was, index) => {
          const spot = pickupPositions[kind][index];
          if (!was || onFloor[kind][index] || !spot) return;
          // Al reiniciar la partida también cambian de lugar: solo cuenta si hay alguien encima.
          const takers = [current.position, ...network.buffer.sample(now).filter((p) => p.combat.alive).map((p) => p.state.position)];
          if (!takers.some((p) => Math.hypot(p.x - spot.x, p.z - spot.z) < pickupConfig[kind].pickupRadius + 0.8 && Math.abs(p.y - spot.y) < 2)) return;
          emitSound(kind === 'vest' ? `chaleco_${1 + Math.floor(Math.random() * 2)}` : kind === 'mug' ? 'taza_toma' : kind === 'medkit' ? 'botiquin' : kind === 'sniper' || kind === 'bazooka' ? 'bazooka_sacar' : 'jug_slosh', { x: spot.x, y: spot.y + 1, z: spot.z });
        });
      }
      combatView.update(network.active ? network.players : [localPlayer], own, network.active ? network.status().serverTick : local.tick, now, input.yaw, solids());
      const hunt = network.active ? network.hunt : local.hunt?.state;
      const disguised = own.disguise && own.combat.alive;
      // Si el cuadro anterior estabas muerto y ahora vives, la vista vuelve a donde te puso el servidor aunque el paso fijo no haya visto el cambio.
      if (own.combat.alive && deathStart !== null) { input.yaw = own.yaw; input.pitch = own.pitch; previous = current; weapon.reset(); }
      // Mira telescópica (francotirador): campo de visión muy cerrado, el ratón más lento y sin arma a la vista.
      const piloting = mapNow.heli?.pilot === own.id && own.combat.alive;
      const aimFov = (weaponAssets[own.combat.weapon] as WeaponAssetDefinition).aimFovMultiplier ?? fpsConfig.aimFovMultiplier, scoped = !disguised && !piloting && own.combat.alive && input.read().aim && aimFov < 0.5;
      input.sensitivity = settings.sensitivity * (scoped ? Math.max(0.3, aimFov * 1.6) : 1);
      document.body.classList.toggle('scope-on', scoped);
      camera.update(rideY(previous), rideY(current), alpha, input.yaw, input.pitch, !disguised && !piloting && input.read().aim, settings, Math.min(elapsedMs / 1000, fpsConfig.maxFrameSeconds), running, riding ? cabinShell(liftY + (liftSpec(mapId)?.baseY ?? 0), liftSpec(mapId)?.interior) : solids(),
        disguised ? aimOrigin({ state: current, disguise: own.disguise }).y - current.position.y : null, aimFov);
      // Cámara libre (V): solo disfrazado. La cámara de siempre se calcula igual y aquí se sustituye su sitio.
      // «Corre por tu nómina»: quien cayó mira el resto de la partida con cámara libre (sin límite de distancia y más rápida).
      const spectating = isPayroll(mapId) && !own.combat.alive && network.lobby?.phase === 'playing';
      const canFly = (!!disguised && own.role === 'hidden') || spectating;
      if (spectating && !freeCamera) { const p = camera.camera.position; freeCamera = { position: { x: p.x, y: p.y + 2, z: p.z }, bodyYaw: input.yaw, bodyPitch: input.pitch }; callbacks.onFreeCamera(true); }
      if (input.takeViewToggle() && !spectating) {
        if (freeCamera) endFreeCamera();
        else if (canFly) { const p = camera.camera.position; freeCamera = { position: { x: p.x, y: p.y, z: p.z }, bodyYaw: input.yaw, bodyPitch: input.pitch }; callbacks.onFreeCamera(true); }
      }
      if (freeCamera && !canFly) endFreeCamera();
      if (freeCamera) {
        flyCamera(freeCamera, input.read(), input.yaw, input.pitch, spectating ? freeCamera.position : current.position, Math.min(elapsedMs / 1000, fpsConfig.maxFrameSeconds), spectating ? 3 : 1);
        camera.camera.position.set(freeCamera.position.x, freeCamera.position.y, freeCamera.position.z);
      }
      // Llave del helicóptero tirada; suena al recogerla.
      keyView?.update(menuView ? undefined : mapNow.key, now);
      const holder = mapNow.key?.holder ?? null;
      if (holder !== keyHolder) { if (holder && mapNow.key) emitSound('taza_toma', { x: mapNow.key.x, y: mapNow.key.y + 1, z: mapNow.key.z }); keyHolder = holder; }
      // Helicóptero: se dibuja y, si lo pilotas, la cámara va detrás de él.
      if (heliView && mapNow.heli) {
        const ride = heliView.update(mapNow.heli, mapNow.key?.holder, own.id, !menuView && own.combat.alive && !own.disguise ? current.position : null, Math.min(elapsedMs / 1000, fpsConfig.maxFrameSeconds), menuView ? null : heliSounds);
        if (menuView) heliView.hide();
        else if (mapNow.heli.pilot === own.id && own.combat.alive) {
          const eye = heliCamera(ride, input.yaw, input.pitch);
          camera.camera.position.set(eye.x, eye.y, eye.z); camera.camera.rotation.set(input.pitch, input.yaw, 0);
        }
      }
      // Los pisos que se dibujan son los de donde está la vista.
      const viewY = freeCamera ? freeCamera.position.y - 1.6 : current.position.y;
      // Al morir, la cámara se desploma al piso y se ladea, como el cuerpo cayendo.
      if (!own.combat.alive && !menuView && !spectating) {
        deathStart ??= now;
        const k = Math.min(1, (now - deathStart) / 700), fall = 1 - (1 - k) ** 3, cam = camera.camera;
        cam.position.y = cam.position.y + (current.position.y + 0.22 - cam.position.y) * fall;
        cam.rotation.z = deathRoll * fall; cam.rotation.x = Math.max(cam.rotation.x, 0.15 * fall);
      } else deathStart = null;
      if (hunt) huntView.update(hunt, network.active ? network.players : [localPlayer], { ...own, state: current }, network.active ? network.status().serverTick : local.tick, input.yaw, input.pitch, solids,
        network.active && network.lobby ? { round: network.lobby.round, rounds: network.lobby.settings.rounds, huntSeconds: network.lobby.settings.huntSeconds } : undefined);
      // La vista de fondo del menú no necesita 60 dibujos/s. La red y el paso fijo siguen activos.
      if (!input.locked && now - lastRender < 1000 / fpsConfig.menuRenderHz) return;
      const renderElapsedMs = now - lastRender; lastRender = now;
      const sampled = network.buffer.sample(now), ownId = network.status().sessionId;
      // Quien va pilotando está dentro del aparato: no se dibuja su muñeco.
      avatars.update(mapNow.heli?.pilot ? sampled.filter(p => p.id !== mapNow.heli!.pilot) : sampled, ownId, now / 1000, maps[network.active ? network.mapId ?? map.id : map.id].water);
      if (!menuView) {
        const ear = earPosition(), mapId = network.active ? network.mapId ?? map.id : map.id;
        const walk = (id: string, state: typeof current, mine: boolean) => {
          const gait = footsteps.update(id, state.position, state.grounded, state.crouched, now / 1000);
          // En el agua no hay pisadas secas: suenan las brazadas.
          if (!gait || isWet(state.position, maps[mapId].water)) return;
          // Los pasos de otros no se oyen a más de 20 m: ni se calcula el muro entre los dos.
          if (!mine && Math.hypot(state.position.x - ear.x, state.position.z - ear.z) > 20) return;
          // El oído y el origen van a media altura para que un escritorio bajo no cuente como muro.
          const from = { x: state.position.x, y: state.position.y + 1, z: state.position.z };
          combatAudio.step(surfaceAt(mapId, state.position), gaits[gait].volume, from, ear, input.yaw, mine ? 0 : occlusion(ear, from, worldSolids()), mine);
        };
        const pools = maps[mapId].water;
        const swim = (id: string, state: typeof current, combat: typeof own.combat, mine: boolean) => {
          const from = { x: state.position.x, y: state.position.y + 1, z: state.position.z };
          for (const { sound, volume } of waterSounds.update(id, { position: state.position, crouched: state.crouched, air: combat.air, health: combat.health }, pools!, now / 1000))
            combatAudio.spatial(sound, mine ? ear : from, ear, input.yaw, mine ? 0 : occlusion(ear, from, worldSolids()), volume);
        };
        // También quien acaba de ahogarse: su último gorgoteo suena aunque ya no esté vivo.
        if (pools && !own.disguise) swim('yo', current, own.combat, true);
        if (pools) for (const other of sampled) if (other.id !== ownId && other.connected && !other.disguise) swim(other.id, other.state, other.combat, false);
        if (own.combat.alive && !own.disguise) walk('yo', current, true);
        // Un objeto disfrazado (Prop Hunt) no hace ruido al moverse: delataría al escondido.
        for (const other of sampled) if (other.id !== ownId && other.connected && other.combat.alive && !other.disguise) walk(other.id, other.state, false);
      }
      worldEjections.update(Math.min(renderElapsedMs / 1000, fpsConfig.maxFrameSeconds));
      if (props && hunt) {
        props.layout(hunt.seed); props.showFloors(menuView ? vista.y : viewY);
        const lerp = (a: number, b: number) => a + (b - a) * alpha;
        const position = { x: lerp(previous.position.x, current.position.x), y: lerp(previous.position.y, current.position.y), z: lerp(previous.position.z, current.position.z) };
        props.disguises([...sampled.filter(p => p.id !== ownId), { ...own, state: { ...current, position } }]);
        props.clones(hunt.clones);
      }
      world.setDynamicShadows(avatars.count > 0);
      // Vista y oído bajo el agua: niebla azul, sin agudos y un velo en la pantalla.
      const pools = maps[network.active ? network.mapId ?? map.id : map.id].water;
      const submerged = !menuView && !!pools && waterSurface(camera.camera.position, pools) !== null;
      if (submerged !== underwater) {
        underwater = submerged;
        world.scene.fogMode = submerged ? Scene.FOGMODE_EXP2 : dryFog.mode;
        world.scene.fogColor = submerged ? Color3.FromHexString('#1f7f9e') : dryFog.color;
        world.scene.fogDensity = submerged ? 0.11 : dryFog.density;
        combatAudio.setUnderwater(submerged); callbacks.onUnderwater(submerged);
      }
      world.scene.activeCamera = menuView ? menuCamera : camera.camera;
      world.update?.(menuView ? vista.y : viewY, mapNow, liftTick, liftY);
      camera.camera.getViewMatrix();
      combatView.drawShots(now);
      for (const shot of network.payroll?.shots ?? []) {
        const key = `${shot.id}:${shot.tick}`, cannon = nominaData.canones[shot.cannon];
        if (payrollSeen.has(key)) continue; payrollSeen.add(key);
        if (cannon && network.serverTick - shot.tick < networkConfig.simulationHz * 0.5) emitSound('francotirador', { x: cannon[0]!, y: cannon[1]!, z: cannon[2]! });
      }
      for (const push of network.payroll?.pushes ?? []) {
        const key = `push:${push.by}>${push.to}:${push.tick}`;
        if (payrollSeen.has(key)) continue; payrollSeen.add(key);
        if (network.serverTick - push.tick < networkConfig.simulationHz) avatars.shove(push.by, push.to, now / 1000);
      }
      for (const blast of network.payroll?.blasts ?? []) {
        const key = `blast:${blast.prop}:${blast.tick}`, prop = nominaData.obstaculos[blast.prop];
        if (payrollSeen.has(key)) continue; payrollSeen.add(key);
        if (!prop || network.serverTick - blast.tick >= networkConfig.simulationHz) continue;
        emitSound('jug_explode', { x: prop.x, y: 0.8, z: prop.z });
        if (blast.id !== ownId) avatars.stagger(blast.id, now / 1000);
      }
      if (isPayroll(mapId)) { const value = current.stamina ?? 1, tired = !!current.tired; if (Math.abs(value - lastStamina) >= 0.02 || tired !== lastTired) { lastStamina = value; lastTired = tired; callbacks.onStamina(value, tired); }
        // «Empujar»: a quién alcanzaría ahora tu brazo (la misma regla que usa el servidor) y si ya puedes.
        const run = network.payroll, aimed = own.combat.alive && run && run.phase !== 'intermission' && !run.closing && !run.crossed.includes(ownId) ? findPushTarget({ id: ownId, yaw: input.yaw, state: current }, sampled, run.crossed) : undefined;
        const ready = network.serverTick >= (own.pushReadyTick ?? 0), pushKey = aimed ? `${aimed.id}:${ready}` : '';
        if (pushKey !== lastPush) { lastPush = pushKey; callbacks.onPush(aimed ? { name: aimed.name, ready } : null); }
      }
      payrollSong?.update(network.payroll, network.lobby?.phase === 'playing');
      if ('updateObstacles' in world && typeof world.updateObstacles === 'function' && network.payroll) (world.updateObstacles as (seconds: number, where: { x: number; z: number }) => void)((network.presentationTick(performance.now()) - network.payroll.startTick) / networkConfig.simulationHz, { x: current.position.x, z: current.position.z });
      if (network.payroll) {
        const seconds = (network.presentationTick(performance.now()) - network.payroll.startTick) / networkConfig.simulationHz;
        nominaObstaculos.forEach((o, index) => {
          const sound = obstaculoSonidos[o.tipo]; if (!sound) return;
          // Los que cruzan una y otra vez suenan al arrancar cada cruce (el momento cambia con la velocidad); los demás, en su segundo del ciclo.
          if (obstaculoConfig.cruces[o.tipo]) {
            const cruce = obstaculoCruce(o, obstaculoRelojCruce(o, seconds)), antes = obstacleClock.get(index);
            obstacleClock.set(index, cruce.indice);
            if (antes !== undefined && cruce.indice !== antes && cruce.avance !== null && Math.hypot(o.x - current.position.x, o.z - current.position.z) < 120) emitSound(sound.nombre, { x: o.x, y: 1.5, z: o.z });
            return;
          }
          const { ciclo } = obstaculoCiclo(o.tipo), t = obstaculoReloj(o, seconds) % ciclo, before = obstacleClock.get(index);
          obstacleClock.set(index, t);
          if (before !== undefined && obstaculoSuena(sound.en, before, t) && Math.hypot(o.x - current.position.x, o.z - current.position.z) < 120) emitSound(sound.nombre, { x: o.x, y: 1.5, z: o.z });
        });
      }
      for (const hit of network.payroll?.hits ?? []) {
        const key = `hit:${hit.obstacle}:${hit.tick}:${hit.id}`, victim = network.positionOf(hit.id);
        if (payrollSeen.has(key)) continue; payrollSeen.add(key);
        if (!victim || network.serverTick - hit.tick >= networkConfig.simulationHz) continue;
        emitSound('obs_impacto', victim as { x: number; y: number; z: number });
        if (hit.id !== ownId) avatars.stagger(hit.id, now / 1000);
      }
      if ('updatePayroll' in world && typeof world.updatePayroll === 'function') (world.updatePayroll as (state: unknown, tick: number, dt: number, where: (id: string) => unknown) => void)(network.payroll, network.serverTick, engine.getDeltaTime() / 1000, (id) => network.positionOf(id));
      {
        const eye = camera.camera.position;
        rocketView.update(network.active ? network.rockets : local.rockets.list, Math.min(renderElapsedMs / 1000, fpsConfig.maxFrameSeconds),
          { ownId: own.id, eye, muzzle: (id) => id === own.id ? muzzleInWorld(own.combat.weapon) : avatars.muzzle(id) }, menuView ? null : heliSounds);
      }
      world.scene.render();
      const intent = input.read();
      const weaponVisible = mapNow.heli?.pilot !== own.id && !document.body.classList.contains('scope-on') && !isPayroll(mapId) && own.combat.alive && own.role !== 'hidden' && (input.locked || weaponPreviewVisible);
      if (weaponVisible) weapon.render(renderElapsedMs / 1000, Math.hypot(current.velocity.x, current.velocity.z), intent.aim, intent.sprint);
      const diagnostics = monitor.sample(now, renderElapsedMs, simulationMs, tick, weaponVisible ? weapon.metrics() : undefined, performance.now() - now);
      if (diagnostics) { latestDiagnostics = diagnostics; callbacks.onDiagnostics(diagnostics); callbacks.onNetwork(network.status()); }
    });
    if (fallback) console.info(`Render alternativo activo: ${backend}. Motivo: ${fallback}`);
    if (!sharedNetwork) void network.restore().catch((error: unknown) => callbacks.onError(error instanceof Error ? error.message : String(error)));
    const reset = () => { input.clear(); local.removePlayer('local'); localPlayer = local.addPlayer('local', 'Invitado'); combatView.reset(); huntView.reset(); current = createMovementState(map.spawn); previous = current; input.yaw = map.spawnYaw; input.pitch = 0; };
    return { backend, setMenuAside, setMenuView: (active: boolean) => { menuView = active; }, menuFloor: Math.max(0, Math.round(vista.y / 3.6)), unlockAudio: () => { world.enableAudio?.(); huntView.enableAudio(); void combatView.unlockAudio().catch(() => undefined); },
      /** Al empezar la partida: captura el mouse sola. Si el navegador lo rechaza (necesita un clic), no pasa nada y queda el clic de respaldo. */
      autoLock: async () => { menuView = false; world.enableAudio?.(); huntView.enableAudio(); void combatView.unlockAudio().catch(() => undefined); return input.tryLock(); },
      lock: () => { menuView = false; world.enableAudio?.(); huntView.enableAudio(); void combatView.unlockAudio().catch((error: unknown) => console.warn('Audio no disponible.', error)); return input.lock(); }, setSettings: applySettings,
      measureGpu: (on: boolean) => monitor.measureGpu(on),
      previewWeaponAnimation: (name: string) => weapon.play(name), resetWeaponPreview: () => weapon.reset(),
      setWeaponPreviewVisible: (visible: boolean) => { weaponPreviewVisible = visible; if (!visible) weapon.reset(); },
      join: (name: string, target?: JoinTarget) => network.join(name, target), setReady: (ready: boolean) => network.sendLobby({ type: 'ready', ready }), startMatch: () => network.sendLobby({ type: 'start' }), setFfaMatch: (settings: FfaSettings) => network.sendLobby({ type: 'ffa-settings', settings }), setMatch: (settings: HuntSettings) => network.sendLobby({ type: 'settings', settings }), playAgain: () => network.sendLobby({ type: 'again' }), leave: async () => { await network.leave(); reset(); },
      reset: () => { if (!network.active) reset(); },
      dispose: () => {
        unsubscribe(); payrollSong?.dispose(); engine.stopRenderLoop(); huntView.dispose(); props?.dispose(); if (!sharedNetwork) network.dispose(); avatars.dispose(); grenadeEffects.dispose(); combatView.dispose(); weapon.dispose(); input.dispose(); monitor.dispose(); camera.dispose();
        window.removeEventListener('resize', resize);
        if (import.meta.env.DEV) delete window.__officeDebug;
        heliView?.dispose(); keyView?.dispose();
        rocketView.dispose();
        world.dispose?.(); world.scene.dispose(); engine.dispose(); canvas.remove();
      }
    };
  } catch (error) { engine.dispose(); canvas.remove(); throw error; }
}
export type GameSession = Awaited<ReturnType<typeof createGameSession>>;
