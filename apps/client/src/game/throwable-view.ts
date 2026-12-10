import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { grenadeConfig } from '@office/game-config';
import { mugModelUrl } from '../assets/weapon-resources';
import jugUrl from '../../../../assets/optimized/effects/garrafon/OWGarrafon.glb?url';

export type Throwable = 'mug' | 'jug';
/** Dónde se ve cada arrojable en la mano, en el espacio de la cámara. */
const poses: Record<Throwable, { url: string; position: [number, number, number]; rotation: [number, number, number]; scale: number }> = {
  mug: { url: mugModelUrl, position: [0.15, -0.115, 0.52], rotation: [-0.1, 2.5, 0.1], scale: 0.8 },
  jug: { url: jugUrl, position: [0.19, -0.11, 0.66], rotation: [0.1, Math.PI + 0.3, -0.2], scale: 0.5 }
};
/** El envión dura justo lo que tarda el servidor en soltar el proyectil: así uno releva al otro sin hueco. */
const tossSeconds = grenadeConfig.releaseSeconds;
/** Punto (en el espacio de la cámara) donde la mano suelta y donde aparece el proyectil. */
export const releasePoint = { x: 0.17, y: -0.12, z: 0.55 };

/** El arrojable en primera persona: quieto en la mano y un envión al lanzarlo. Solo presentación. */
export async function createThrowableView(engine: AbstractEngine) {
  registerBuiltInLoaders();
  const scene = new Scene(engine); scene.autoClear = false; scene.autoClearDepthAndStencil = true;
  const camera = new UniversalCamera('throwable-camera', Vector3.Zero(), scene);
  camera.inputs.clear(); camera.minZ = 0.01; camera.maxZ = 3; camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED; camera.fov = Math.PI / 3;
  new HemisphericLight('throwable-fill', new Vector3(0, 1, 0), scene).intensity = 1.4;
  new DirectionalLight('throwable-key', new Vector3(-0.5, -0.7, 0.4), scene).intensity = 1.6;
  const items = {} as Record<Throwable, TransformNode>;
  for (const kind of Object.keys(poses) as Throwable[]) {
    const container = await LoadAssetContainerAsync(poses[kind].url, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
    container.addAllToScene();
    const pivot = new TransformNode(`held-${kind}`, scene);
    for (const node of container.rootNodes) node.parent = pivot;
    pivot.scaling.setAll(poses[kind].scale); pivot.setEnabled(false); items[kind] = pivot;
  }
  let shown: Throwable | null = null, toss = 0, clock = 0, raise = 0;
  return {
    get active() { return shown !== null; },
    /** `thrown` = dejó de estar en la mano porque se lanzó (se ve el envión antes de volver al arma). */
    hold(kind: Throwable | null, thrown: boolean) {
      if (kind) { if (kind !== shown) raise = 0; shown = kind; toss = 0; }
      else if (shown && toss === 0) { if (thrown) toss = tossSeconds; else shown = null; }
      for (const [name, pivot] of Object.entries(items)) pivot.setEnabled(name === shown);
    },
    render(dt: number, speed: number) {
      if (!shown) return;
      clock += dt; raise = Math.min(1, raise + dt * 6);
      const pose = poses[shown], pivot = items[shown], bob = Math.min(1, speed / 4.5);
      let swing = 0;
      if (toss > 0) { toss = Math.max(0, toss - dt); swing = 1 - toss / tossSeconds; if (toss === 0) { pivot.setEnabled(false); shown = null; return; } }
      // Primero toma impulso (atrás y arriba) y luego avanza hasta el punto donde suelta.
      const back = swing < 0.4 ? Math.sin(swing / 0.4 * Math.PI / 2) : 1 - (swing - 0.4) / 0.6;
      const forward = swing < 0.4 ? 0 : ((swing - 0.4) / 0.6) ** 2;
      pivot.position.set(
        pose.position[0] + Math.sin(clock * 8) * 0.003 * bob + back * 0.03 + (releasePoint.x - pose.position[0]) * forward,
        pose.position[1] - (1 - raise) * 0.2 + Math.cos(clock * 16) * 0.002 * bob + back * 0.07 + (releasePoint.y - pose.position[1]) * forward,
        pose.position[2] - back * 0.08 + (releasePoint.z - pose.position[2]) * forward);
      pivot.rotation.set(pose.rotation[0] - back * 0.5 + forward * 1.4, pose.rotation[1], pose.rotation[2]);
      scene.render();
    },
    reset() { shown = null; toss = 0; for (const pivot of Object.values(items)) pivot.setEnabled(false); },
    dispose: () => scene.dispose()
  };
}
