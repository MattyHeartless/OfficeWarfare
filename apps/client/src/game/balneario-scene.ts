import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Meshes/instancedMesh';
import { fpsConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import { createOutdoors } from './outdoors';
import type { BuildingAudioSink } from './building-scene';
import furnishedUrl from '../../../../assets/optimized/environments/balneario/balneario.glb?url';
import emptyUrl from '../../../../assets/optimized/environments/balneario/balneario-vacio.glb?url';

/** Balneario a cielo abierto: sin puertas ni ascensor. Devuelve lo mismo que la escena del edificio. */
export async function createBalnearioScene(engine: AbstractEngine, propHunt = false) {
  registerBuiltInLoaders();
  const scene = new Scene(engine);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  const ambient = new HemisphericLight('balneario-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 0.8; ambient.diffuse = new Color3(0.85, 0.92, 1); ambient.groundColor = new Color3(0.55, 0.52, 0.45);
  const sun = new DirectionalLight('balneario-sun', new Vector3(-0.4, -0.8, 0.35), scene); sun.position.set(25, 45, -22); sun.intensity = 1.6; sun.diffuse = new Color3(1, 0.94, 0.82);
  const outdoors = createOutdoors(scene, sun.direction, { x: 25, z: 18 });
  try {
    const container = await LoadAssetContainerAsync(propHunt ? emptyUrl : furnishedUrl, scene, { pluginExtension: '.glb' });
    container.addAllToScene();
    const anchor = new TransformNode('balneario-coordinate-adapter', scene); anchor.rotation.y = Math.PI;
    for (const root of container.rootNodes) root.parent = anchor;
    const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.bias = 0.002; shadows.normalBias = 0.04;
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    // Nada se mueve en el mapa: las sombras se calculan una sola vez.
    const shadowMap = shadows.getShadowMap(); if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    for (const mesh of container.meshes) {
      mesh.isPickable = false;
      if (!mesh.getTotalVertices()) continue;
      const water = mesh.material?.name === 'agua';
      mesh.receiveShadows = !water;
      // La superficie también se ve desde abajo.
      if (water && mesh.material) mesh.material.backFaceCulling = false;
      if (!water) shadows.addShadowCaster(mesh, false);
    }
    return { scene, shadows, enableAudio: () => {}, setAudioSink: (_sink: BuildingAudioSink | null) => {},
      setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; sun.intensity = enabled ? 1.6 : 1.1; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (_y: number, _state: MapState, _tick: number, _liftY: number) => {},
      snapshot: () => ({ id: 'balneario', meshes: container.meshes.filter(m => m.getTotalVertices() > 0).length, triangles: container.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), texturesReady: container.textures.every(t => t.isReady()) }),
      dispose: () => { outdoors.dispose(); } };
  } catch (error) { scene.dispose(); throw error; }
}
