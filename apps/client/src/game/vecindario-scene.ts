import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Meshes/instancedMesh';
import { mapInteractionConfig } from '@office/game-config/maps';
import { vecindarioData } from '@office/game-config/vecindario-data';
import { doorPlane } from '@office/game-config/door-swing';
import { fpsConfig, networkConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import type { BuildingAudioSink } from './building-scene';
import mapUrl from '../../../../assets/optimized/environments/vecindario/vecindario.glb?url';
import skyUrl from '../../../../assets/optimized/environments/vecindario/cielo.glb?url';

const horizon = new Color3(0.78, 0.88, 0.97);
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
    const groups = new Map(container.animationGroups.map(g => [g.name, g]));
    // Puertas de las casas y del edificio. Las del elevador (corredizas) quedan cerradas por ahora.
    const doorClips = vecindarioData.puertas.map(door => {
      const open = groups.get(`${door.nombre}_Abrir`), close = groups.get(`${door.nombre}_Cerrar`);
      if (!open || !close || door.tipo === 'corrediza') return null;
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
    let sink: BuildingAudioSink | null = null;
    return { scene, shadows, enableAudio: () => {}, setAudioSink: (next: BuildingAudioSink | null) => { sink = next; },
      setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; sun.intensity = enabled ? 1.7 : 1.2; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (_y: number, state: MapState, tick: number, _liftY: number) => {
        for (const [i, d] of state.doors.entries()) {
          const clips = doorClips[i]; if (!clips) continue;
          const clip = d.open ? clips.open : clips.close, side = d.side ?? 1;
          if (clips.side !== side) { clips.side = side; for (const m of clips.mirrors) { m.node.scaling.set(1, 1, 1); m.node.position.set(0, 0, 0); if (side === -1) { m.node.scaling[m.local] = -1; m.node.position[m.local] = 2 * m.center; } } }
          if (clips.lastChange !== d.changedTick || clips.wasOpen !== d.open) {
            if (clips.lastChange >= 0) { const p = vecindarioData.puertas[i]!.centro; sink?.play(d.open ? 'puerta_abrir' : 'puerta_cerrar', { x: p[0]!, y: p[1]!, z: -p[2]! }); }
            clips.active.stop(); clip.start(false); clip.pause(); clips.active = clip; clips.lastChange = d.changedTick; clips.wasOpen = d.open;
          }
          const progress = d.changedTick === 0 ? 1 : Math.max(0, Math.min(1, (tick - d.changedTick) / (networkConfig.simulationHz * mapInteractionConfig.doorSeconds)));
          clip.goToFrame(clip.from + (clip.to - clip.from) * progress);
        }
      },
      snapshot: () => ({ id: 'vecindario', meshes: container.meshes.filter(m => m.getTotalVertices() > 0).length, triangles: container.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), texturesReady: container.textures.every(t => t.isReady()) }),
      dispose: () => {} };
  } catch (error) { scene.dispose(); throw error; }
}
