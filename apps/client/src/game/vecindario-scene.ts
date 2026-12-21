import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Light } from '@babylonjs/core/Lights/light';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Meshes/instancedMesh';
import { mapInteractionConfig } from '@office/game-config/maps';
import { vecindarioData } from '@office/game-config/vecindario-data';
import { liftSpec } from '@office/game-config/maps';
import { doorPlane } from '@office/game-config/door-swing';
import { fpsConfig, networkConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import type { BuildingAudioSink } from './building-scene';
import mapUrl from '../../../../assets/optimized/environments/vecindario/vecindario.glb?url';
import skyUrl from '../../../../assets/optimized/environments/vecindario/cielo.glb?url';

const horizon = new Color3(0.78, 0.88, 0.97);
/**
 * Luces de los interiores: el mapa trae 157 puntos de luz y un material solo admite unas cuantas a la vez, así que se usa un
 * grupo chico de luces que se reparte entre las más cercanas a la cámara (cada medio segundo; se pasan de una a otra sin saltos bruscos al apagarse y encenderse).
 */
const lightPool = { count: 4, range: 7, intensity: 1.2, color: new Color3(1, 0.94, 0.85), refreshSeconds: 0.4 };
/**
 * Vecindario a cielo abierto: calles, casas con puertas que abren y un edificio de siete pisos. Devuelve lo mismo que las demás escenas.
 * El elevador todavía no funciona (sus puertas son pared) y los cristales no se rompen.
 */
export async function createVecindarioScene(engine: AbstractEngine) {
  registerBuiltInLoaders();
  const scene = new Scene(engine);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.clearColor = new Color4(horizon.r, horizon.g, horizon.b, 1);
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = horizon.clone(); scene.fogDensity = 0.0016;
  const ambient = new HemisphericLight('vecindario-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 1; ambient.diffuse = new Color3(0.86, 0.92, 1); ambient.groundColor = new Color3(0.58, 0.55, 0.48);
  const sun = new DirectionalLight('vecindario-sun', new Vector3(-0.45, -0.8, 0.4), scene); sun.position.set(40, 70, -35); sun.intensity = 1.7; sun.diffuse = new Color3(1, 0.94, 0.82);
  try {
    const [container, sky] = await Promise.all([
      LoadAssetContainerAsync(mapUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } }),
      LoadAssetContainerAsync(skyUrl, scene, { pluginExtension: '.glb' })]);
    container.addAllToScene(); sky.addAllToScene();
    const anchor = new TransformNode('vecindario-coordinate-adapter', scene); anchor.rotation.y = Math.PI;
    for (const root of [...container.rootNodes, ...sky.rootNodes]) root.parent = anchor;
    // El cielo, las nubes y la ciudad lejana no se iluminan ni dan sombra: se ven tal cual y sin neblina.
    for (const mesh of sky.meshes) { mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.infiniteDistance = false; if (mesh.material) { mesh.material.fogEnabled = false; } }
    // Posición de cada luz ya en el mundo del juego (la z cambia de signo, igual que las colisiones).
    const lamps = vecindarioData.luces.filter(l => l.tipo === 'interior').map(l => new Vector3(l.pos[0]!, l.pos[1]!, -l.pos[2]!));
    const pool = Array.from({ length: lightPool.count }, (_, i) => {
      const light = new PointLight(`vecindario-lamp-${i}`, new Vector3(0, -100, 0), scene);
      light.diffuse = lightPool.color; light.specular = new Color3(0.3, 0.27, 0.22); light.range = lightPool.range; light.falloffType = Light.FALLOFF_STANDARD; light.intensity = 0;
      return light;
    });
    for (const material of container.materials) (material as unknown as { maxSimultaneousLights: number }).maxSimultaneousLights = 2 + lightPool.count;
    const targets: (Vector3 | null)[] = pool.map(() => null);
    let sinceRefresh = lightPool.refreshSeconds;
    scene.onBeforeRenderObservable.add(() => {
      const camera = scene.activeCamera; if (!camera) return;
      const dt = scene.getEngine().getDeltaTime() / 1000;
      sinceRefresh += dt;
      const eye = camera.globalPosition;
      if (sinceRefresh >= lightPool.refreshSeconds) {
        sinceRefresh = 0;
        const near = lamps.map(position => ({ position, d: Vector3.DistanceSquared(position, eye) })).filter(l => l.d < (lightPool.range + 6) ** 2).sort((a, b) => a.d - b.d).slice(0, lightPool.count);
        pool.forEach((light, i) => { const pick = near[i]; if (pick && light.intensity === 0) light.position.copyFrom(pick.position); targets[i] = pick ? pick.position : null; });
      }
      // Cada luz se desliza hacia su lámpara (o se apaga si no le toca ninguna): así no hay saltos de luz al cambiar de cuarto.
      const step = Math.min(1, dt * 6);
      for (const [i, light] of pool.entries()) {
        const target = targets[i];
        if (target) { Vector3.LerpToRef(light.position, target, step, light.position); light.intensity += (lightPool.intensity - light.intensity) * step; }
        else { light.intensity += (0 - light.intensity) * step; if (light.intensity < 0.02) light.intensity = 0; }
      }
    });
    const groups = new Map(container.animationGroups.map(g => [g.name, g]));
    // Puertas de las casas y del edificio, y las corredizas del elevador.
    const doorClips = vecindarioData.puertas.map(door => {
      const open = groups.get(`${door.nombre}_Abrir`), close = groups.get(`${door.nombre}_Cerrar`);
      if (!open || !close) return null;
      const plane = doorPlane(door), mirrors: { node: TransformNode; local: 'x' | 'z'; center: number }[] = [];
      if (plane) {
        const leaves = [...new Set(open.targetedAnimations.map(t => t.target as TransformNode))];
        for (const leaf of leaves.filter(l => !leaves.some(o => o !== l && l.isDescendantOf(o)))) {
          const parent = leaf.parent as TransformNode | null; if (!parent) continue;
          parent.computeWorldMatrix(true);
          const inverse = parent.getWorldMatrix().clone().invert();
          const normal = Vector3.TransformNormal(plane.axis === 'x' ? Vector3.Right() : Vector3.Forward(), inverse).normalize();
          const local = Math.abs(normal.x) > 0.9 ? 'x' : Math.abs(normal.z) > 0.9 ? 'z' : null; if (!local) continue;
          const origin = Vector3.TransformCoordinates(plane.axis === 'x' ? new Vector3(plane.plane, 0, 0) : new Vector3(0, 0, plane.plane), inverse);
          const node = new TransformNode(`door-mirror-${door.nombre}`, scene); node.parent = parent; leaf.parent = node;
          mirrors.push({ node, local, center: origin[local] });
        }
      }
      return { open, close, active: close, lastChange: -1, wasOpen: false, mirrors, side: 1 as 1 | -1 };
    });
    const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.bias = 0.002; shadows.normalBias = 0.04;
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    // Lo fijo del mapa proyecta sombra una sola vez; las puertas se mueven pero son pequeñas y no la proyectan.
    const shadowMap = shadows.getShadowMap(); if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    const doorMeshes = new Set(doorClips.flatMap(c => c ? c.open.targetedAnimations.flatMap(t => (t.target as TransformNode).getChildMeshes(false)) : []));
    for (const mesh of container.meshes) {
      mesh.isPickable = false;
      if (!mesh.getTotalVertices()) continue;
      mesh.receiveShadows = true;
      if (!doorMeshes.has(mesh as never) && !/^Cristal_/.test(mesh.name)) shadows.addShadowCaster(mesh, false);
    }
    // Elevador: la cabina sube con la altura que manda el servidor y sus puertas siguen a las del piso donde está.
    const nodes = [...container.meshes, ...container.transformNodes], find = (name: string) => nodes.find(n => n.name === name);
    const cabin = find('Cabina'), cabinDoors = ['A', 'B'].map(suffix => find(`Cabina_Puerta_${suffix}`));
    const lift = liftSpec('vecindario')!, liftCenter = { x: (lift.interior[0] + lift.interior[2]) / 2, z: -(lift.interior[1] + lift.interior[3]) / 2 };
    // Luz de cada botón: se enciende al elegir un piso y se apaga al llegar (los de la cabina suben con ella).
    const lampMaterial = new StandardMaterial('lift-button-lamp', scene);
    lampMaterial.emissiveColor = new Color3(1, 0.55, 0.12); lampMaterial.disableLighting = true; lampMaterial.alpha = 0.6; lampMaterial.backFaceCulling = false; lampMaterial.zOffset = -3;
    const buttonLamps = lift.botones.map((b) => {
      const mesh = MeshBuilder.CreatePlane('lift-button-lamp', { width: 0.3, height: 0.17 }, scene);
      mesh.rotation.y = Math.PI / 2; mesh.material = lampMaterial; mesh.isPickable = false; mesh.setEnabled(false);
      return { mesh, piso: b.piso, cabin: b.tipo === 'cabina', x: b.pos[0]! + b.normal[0]! * 0.015, y: b.pos[1]!, z: -b.pos[2]! };
    });
    let pendingKey = '', pendingFloors = new Set<number>(), liftMoving = false, motorTimer: ReturnType<typeof setTimeout> | undefined;
    let sink: BuildingAudioSink | null = null;
    const stopMotor = () => { clearTimeout(motorTimer); sink?.motor.stop(); };
    return { scene, shadows, enableAudio: () => {}, setAudioSink: (next: BuildingAudioSink | null) => { sink = next; },
      setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; sun.intensity = enabled ? 1.7 : 1.2; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (_y: number, state: MapState, tick: number, liftY: number) => {
        for (const [i, d] of state.doors.entries()) {
          const clips = doorClips[i]; if (!clips) continue;
          const clip = d.open ? clips.open : clips.close, side = d.side ?? 1;
          if (clips.side !== side) { clips.side = side; for (const m of clips.mirrors) { m.node.scaling.set(1, 1, 1); m.node.position.set(0, 0, 0); if (side === -1) { m.node.scaling[m.local] = -1; m.node.position[m.local] = 2 * m.center; } } }
          if (clips.lastChange !== d.changedTick || clips.wasOpen !== d.open) {
            if (clips.lastChange >= 0) { const p = vecindarioData.puertas[i]!.centro; sink?.play(vecindarioData.puertas[i]!.tipo === 'corrediza' ? 'ascensor' : d.open ? 'puerta_abrir' : 'puerta_cerrar', { x: p[0]!, y: p[1]!, z: -p[2]! }); }
            clips.active.stop(); clip.start(false); clip.pause(); clips.active = clip; clips.lastChange = d.changedTick; clips.wasOpen = d.open;
          }
          const progress = d.changedTick === 0 ? 1 : Math.max(0, Math.min(1, (tick - d.changedTick) / (networkConfig.simulationHz * mapInteractionConfig.doorSeconds)));
          clip.goToFrame(clip.from + (clip.to - clip.from) * progress);
        }
        if (cabin) cabin.position.y = liftY;
        // Las puertas de la cabina se abren y cierran con las del piso donde está parada.
        for (const [n, suffix] of (['A', 'B'] as const).entries()) { const leaf = find(`Ascensor_P${state.lift.floor + 1}_${suffix}`); if (cabinDoors[n] && leaf) cabinDoors[n]!.position.z = leaf.position.z; }
        // Pisos elegidos (en la cola o de destino): se enciende su botón y suena el más cercano a quien escucha.
        const pending = new Set<number>([...state.lift.queue, ...(state.lift.target !== null ? [state.lift.target] : [])]), key = [...pending].sort().join(',');
        if (key !== pendingKey) {
          for (const f of pending) if (!pendingFloors.has(f)) sink?.playNearest('boton', buttonLamps.filter(l => l.piso === f).map(l => ({ x: l.x, y: l.y + (l.cabin ? liftY : 0), z: l.z })));
          pendingKey = key; pendingFloors = pending;
        }
        for (const l of buttonLamps) { l.mesh.setEnabled(pending.has(l.piso)); l.mesh.position.set(l.x, l.y + (l.cabin ? liftY : 0), l.z); }
        const moving = state.lift.target !== null, liftSource = { x: liftCenter.x, y: liftY + 1, z: liftCenter.z };
        if (liftMoving && !moving) { stopMotor(); sink?.play('ascensor_llega', liftSource); }
        if (!liftMoving && moving) { sink?.play('ascensor_viaje', liftSource); clearTimeout(motorTimer); motorTimer = setTimeout(() => sink?.motor.start(), 1200); }
        if (moving) sink?.motor.move(liftSource);
        liftMoving = moving;
      },
      snapshot: () => ({ id: 'vecindario', meshes: container.meshes.filter(m => m.getTotalVertices() > 0).length, triangles: container.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), texturesReady: container.textures.every(t => t.isReady()) }),
      dispose: () => { stopMotor(); } };
  } catch (error) { scene.dispose(); throw error; }
}
