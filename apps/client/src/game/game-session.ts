import { createMovementState, ArenaSimulation } from '@office/simulation';
import type { MovementState, MovementInput } from '@office/simulation';
import { defaultViewSettings, fpsConfig } from '@office/game-config';
import type { ViewSettings } from '@office/game-config';
import { maps } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { createBuildingScene } from './building-scene';
import { createRenderEngine } from './render-engine';
import { createPracticeScene } from './practice-scene';
import { CameraController } from './camera-controller';
import { InputManager } from './input-manager';
import { FixedLoop } from './fixed-loop';
import { PerformanceMonitor } from './performance-monitor';
import type { Diagnostics } from './performance-monitor';
import { NetworkManager } from '../network/network-manager';
import type { NetworkStatus } from '../network/network-status';
import { RemoteAvatars } from './remote-avatars';
import { createWeaponModel } from './weapon-model';
import { neutralInput } from '@office/protocol';
import type { CombatState } from '@office/protocol';
import { CombatAudio } from './combat-audio';
import { CombatPresentation } from './combat-presentation';
import type { CombatHUD } from './combat-presentation';
import type { WeaponModelSnapshot } from './weapon-model';
export interface SessionCallbacks { onArea(floor: number): void; onCombat(hud: CombatHUD): void; onLock(locked: boolean): void; onError(message: string): void; onDiagnostics(data: Diagnostics): void; onNetwork(status: NetworkStatus): void }
export interface DebugSnapshot { state: MovementState; intent: MovementInput & { fire: boolean; reload: boolean }; yaw: number; pitch: number; locked: boolean; tick: number; backend: string; fov: number; cameraY: number; renderScale: number; diagnostics: Diagnostics | null; network: ReturnType<NetworkManager['debug']>; remoteAvatars: number; avatarModels: ReturnType<RemoteAvatars['snapshot']>; weapon: WeaponModelSnapshot; combat: CombatState; audio: ReturnType<CombatAudio['snapshot']>; map: { id: string; environment: ArenaSimulation['environment']['state']; visual: unknown } }
declare global { interface Window { __officeDebug?: { snapshot(): DebugSnapshot } } }
export async function createGameSession(host: HTMLElement, callbacks: SessionCallbacks, mapId: MapId = 'office-tower') {
  const map = maps[mapId];
  const { engine, backend, fallback, canvas } = await createRenderEngine(host);
  canvas.setAttribute('aria-label', `Arena ${map.name}`);
  try {
    const world = mapId === 'office-tower' ? await createBuildingScene(engine) : { ...createPracticeScene(engine), update: undefined, snapshot: undefined, enableAudio: undefined, dispose: undefined };
    const camera = new CameraController(world.scene);
    const weapon = await createWeaponModel(engine);
    const local = new ArenaSimulation(mapId);
    let localPlayer = local.addPlayer('local', 'Invitado');
    const combatAudio = await CombatAudio.load();
    const combatView = new CombatPresentation(world.scene, weapon, callbacks.onCombat, combatAudio);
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
    const avatars = await RemoteAvatars.load(world.scene, world.shadows);
    let lastConnection = 'local';
    const network = new NetworkManager((status) => {
      if (status.phase !== lastConnection) {
        input.clear();
        if (status.phase === 'connected') {
          current = network.predictor.state; previous = current;
          input.yaw = network.localPlayer?.yaw ?? 0; input.pitch = network.localPlayer?.pitch ?? 0;
        }
        if (status.phase === 'reconnecting' || status.phase === 'disconnected') { if (input.locked) document.exitPointerLock(); }
        lastConnection = status.phase;
      }
      callbacks.onNetwork(status);
    }, callbacks.onError, mapId);
    const resize = () => engine.resize();
    window.addEventListener('resize', resize);
    const applySettings = (next: ViewSettings) => {
      settings = { ...next }; input.sensitivity = next.sensitivity;
      engine.setHardwareScalingLevel(1 / (Math.min(window.devicePixelRatio || 1, 2) * next.renderScale));
      world.setShadows(next.shadows); resize();
    };
    applySettings(settings);
    const snapshot = (): DebugSnapshot => structuredClone({ state: current, intent: input.read(), yaw: input.yaw, pitch: input.pitch, locked: input.locked, tick, backend, fov: camera.camera.fov, cameraY: camera.camera.position.y, renderScale: settings.renderScale, diagnostics: latestDiagnostics, network: network.debug(), remoteAvatars: avatars.count, avatarModels: avatars.snapshot(), weapon: weapon.snapshot(), combat: network.localPlayer?.combat ?? localPlayer.combat, audio: combatView.audioSnapshot(), map: { id: mapId, environment: network.active ? network.mapState : local.environment.state, visual: world.snapshot?.() ?? null } });
    // Lectura únicamente en desarrollo; no existe en el bundle de producción.
    if (import.meta.env.DEV) window.__officeDebug = { snapshot };
    engine.runRenderLoop(() => {
      const now = performance.now();
      const elapsedMs = now - lastFrame; lastFrame = now;
      network.update(now);
      const running = network.connected || (!network.active && input.locked && !document.hidden);
      const alpha = loop.advance(now / 1000, running, () => {
        const start = performance.now(); previous = current;
        network.orientationPitch = input.pitch;
        const intent = input.consume();
        if (network.active) current = network.step(intent);
        else { local.step(new Map([['local', { ...neutralInput(tick, input.yaw, input.pitch), ...intent }]])); current = localPlayer.state; }
        tick++;
        const own = network.localPlayer ?? localPlayer;
        if (!wasAlive && own.combat.alive) { input.yaw = own.yaw; input.pitch = own.pitch; previous = current; weapon.reset(); }
        wasAlive = own.combat.alive;
        simulationMs = performance.now() - start;
      });
      const area = Math.max(0, Math.min(5, Math.floor((current.position.y+0.4)/3.6)));
      if (area !== lastArea) { lastArea = area; callbacks.onArea(area); }
      const own = network.localPlayer ?? localPlayer;
      combatView.update(network.active ? network.players : [localPlayer], own, network.active ? network.status().serverTick : local.tick, now, input.yaw);
      camera.update(previous, current, alpha, input.yaw, input.pitch, input.read().aim, settings, Math.min(elapsedMs / 1000, fpsConfig.maxFrameSeconds), running, network.active ? network.solids() : local.environment.solids(local.tick));
      // La vista de fondo del menú no necesita 60 dibujos/s. La red y el paso fijo siguen activos.
      if (!input.locked && now - lastRender < 1000 / fpsConfig.menuRenderHz) return;
      const renderElapsedMs = now - lastRender; lastRender = now;
      avatars.update(network.buffer.sample(now), network.status().sessionId, now / 1000);
      world.setDynamicShadows(avatars.count > 0);
      world.update?.(current.position.y, network.active ? network.mapState : local.environment.state, network.active ? network.presentationTick(now) : local.tick, current.position);
      world.scene.render();
      const intent = input.read();
      const weaponVisible = own.combat.alive && (input.locked || weaponPreviewVisible);
      if (weaponVisible) weapon.render(renderElapsedMs / 1000, Math.hypot(current.velocity.x, current.velocity.z), intent.aim, intent.sprint);
      const diagnostics = monitor.sample(now, renderElapsedMs, simulationMs, tick, weaponVisible ? weapon.metrics() : undefined);
      if (diagnostics) { latestDiagnostics = diagnostics; callbacks.onDiagnostics(diagnostics); callbacks.onNetwork(network.status()); }
    });
    if (fallback) console.info(`Render alternativo activo: ${backend}. Motivo: ${fallback}`);
    void network.restore().catch((error: unknown) => callbacks.onError(error instanceof Error ? error.message : String(error)));
    const reset = () => { input.clear(); local.removePlayer('local'); localPlayer = local.addPlayer('local', 'Invitado'); combatView.reset(); current = createMovementState(map.spawn); previous = current; input.yaw = map.spawnYaw; input.pitch = 0; };
    return { backend, lock: () => { world.enableAudio?.(); void combatView.unlockAudio().catch((error: unknown) => console.warn('Audio no disponible.', error)); return input.lock(); }, setSettings: applySettings,
      previewWeaponAnimation: (name: string) => weapon.play(name), resetWeaponPreview: () => weapon.reset(),
      setWeaponPreviewVisible: (visible: boolean) => { weaponPreviewVisible = visible; if (!visible) weapon.reset(); },
      join: (name: string) => network.join(name), leave: async () => { await network.leave(); reset(); },
      reset: () => { if (!network.active) reset(); },
      dispose: () => {
        engine.stopRenderLoop(); network.dispose(); avatars.dispose(); combatView.dispose(); weapon.dispose(); input.dispose(); monitor.dispose(); camera.dispose();
        window.removeEventListener('resize', resize);
        if (import.meta.env.DEV) delete window.__officeDebug;
        world.dispose?.(); world.scene.dispose(); engine.dispose(); canvas.remove();
      }
    };
  } catch (error) { engine.dispose(); canvas.remove(); throw error; }
}
export type GameSession = Awaited<ReturnType<typeof createGameSession>>;
