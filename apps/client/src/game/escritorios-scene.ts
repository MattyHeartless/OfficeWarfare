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
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Meshes/instancedMesh';
import { fpsConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import type { BuildingAudioSink } from './building-scene';
import mapUrl from '../../../../assets/optimized/environments/escritorios/escritorios.glb?url';

/** Las mesas de la oficina a escala gigante: interior, sin puertas ni ascensor. Devuelve lo mismo que la escena del edificio. */
export async function createEscritoriosScene(engine: AbstractEngine) {
  registerBuiltInLoaders();
  const scene = new Scene(engine);
  scene.clearColor.set(0.75, 0.74, 0.72, 1);
  const ambient = new HemisphericLight('escritorios-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 0.75; ambient.diffuse = new Color3(1, 0.97, 0.92); ambient.groundColor = new Color3(0.45, 0.4, 0.36);
  // La luz entra por la ventana, del lado de la persiana.
  const sun = new DirectionalLight('escritorios-sun', new Vector3(-0.3, -0.8, 0.45), scene); sun.position.set(12, 32, -18); sun.intensity = 0.9; sun.diffuse = new Color3(1, 0.93, 0.82);
  try {
    const container = await LoadAssetContainerAsync(mapUrl, scene, { pluginExtension: '.glb' });
    container.addAllToScene();
    const anchor = new TransformNode('escritorios-coordinate-adapter', scene); anchor.rotation.y = Math.PI;
    for (const root of container.rootNodes) root.parent = anchor;
    const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.bias = 0.002; shadows.normalBias = 0.04;
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    // Nada se mueve en el mapa: las sombras se calculan una sola vez.
    const shadowMap = shadows.getShadowMap(); if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    for (const mesh of container.meshes) {
      mesh.isPickable = false;
      if (!mesh.getTotalVertices()) continue;
      mesh.receiveShadows = true;
      // El cielo de la ventana y las paredes no tapan la luz.
      if (!/Esc_(cielo|pared|persiana|persiana2|panel|panel2)$/.test(mesh.material?.name ?? '')) shadows.addShadowCaster(mesh, false);
    }
    return { scene, shadows, enableAudio: () => {}, setAudioSink: (_sink: BuildingAudioSink | null) => {},
      setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (_y: number, _state: MapState, _tick: number, _liftY: number) => {},
      snapshot: () => ({ id: 'escritorios', meshes: container.meshes.filter(m => m.getTotalVertices() > 0).length, triangles: container.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), texturesReady: true }),
      dispose: () => {} };
  } catch (error) { scene.dispose(); throw error; }
}
