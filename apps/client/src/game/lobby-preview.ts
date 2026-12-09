import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import type { InstantiatedEntries } from '@babylonjs/core/assetContainer';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { CharacterLook } from '@office/game-config/characters';
import modelUrl from '../../../../assets/optimized/characters/office-worker/office-worker.glb?url';
import { createRenderEngine } from './render-engine';
import { dressCharacter } from './dress-character';

export interface LobbyMember { id: string; look: CharacterLook }
interface Figure { key: string; root: TransformNode; model: InstantiatedEntries; materials: PBRMaterial[] }
/** Columnas mínimas, para que con poca gente los personajes no se vean gigantes. */
export const lobbyColumns = (count: number) => Math.max(4, count);

/**
 * Personajes en fila, uno por columna. Con `steps` (alturas) se dibuja un podio;
 * un hueco vacío se indica con null.
 */
export async function createLobbyPreview(host: HTMLElement, steps?: readonly number[], hero = false) {
  const { engine, canvas } = await createRenderEngine(host);
  canvas.setAttribute('aria-label', 'Personajes en la sala');
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = hero ? new Color4(0, 0, 0, 0) : new Color4(0.19, 0.31, 0.31, 1);
  if (hero) canvas.setAttribute('aria-label', 'Tu godín');
  const camera = new FreeCamera('lobby-camera', new Vector3(0, 1.15, 6), scene);
  camera.setTarget(new Vector3(0, 1.15, 0));
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  const fill = new HemisphericLight('lobby-fill', new Vector3(0.1, 1, 0.3), scene);
  fill.intensity = 1.2; fill.groundColor = new Color3(0.33, 0.39, 0.38);
  new DirectionalLight('lobby-key', new Vector3(-1, -2, -2), scene).intensity = 1.35;
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  const figures = new Map<string, Figure>();
  let order: string[] = [];
  const blocks: Mesh[] = [];
  if (steps) {
    const gold = new StandardMaterial('podium', scene);
    gold.diffuseColor = new Color3(0.83, 0.66, 0.2); gold.specularColor.set(0.1, 0.1, 0.1);
    for (const height of steps) {
      const block = CreateBox('podium-step', { width: 1, height, depth: 0.8 }, scene);
      block.material = gold; block.position.y = height / 2; blocks.push(block);
    }
  }

  const destroy = (figure: Figure) => { figure.model.dispose(); figure.root.dispose(); for (const m of figure.materials) m.dispose(); };
  const place = () => {
    const aspect = canvas.width / Math.max(1, canvas.height), columns = steps ? steps.length : lobbyColumns(order.length);
    // Ancho suficiente para las columnas y alto suficiente para un personaje.
    const width = hero ? Math.max(1.65, 2.55 * aspect) : Math.max(columns * 0.95, (steps ? 3.4 : 2.6) * aspect), column = width / columns;
    camera.orthoLeft = -width / 2; camera.orthoRight = width / 2;
    camera.orthoTop = width / aspect / 2; camera.orthoBottom = -width / aspect / 2;
    order.forEach((id, i) => figures.get(id)?.root.position.set((i - (order.length - 1) / 2) * column, steps?.[i] ?? 0, 0));
    blocks.forEach((block, i) => { block.position.x = (i - (blocks.length - 1) / 2) * column; block.scaling.x = Math.min(1.2, column * 0.8); });
    host.style.setProperty('--lobby-column', `${100 / columns}%`);
  };
  const resize = new ResizeObserver(() => { engine.resize(); place(); });
  resize.observe(host);
  engine.runRenderLoop(() => scene.render());

  return {
    show(members: readonly (LobbyMember | null)[]) {
      order = members.map((m) => m?.id ?? '');
      for (const [id, figure] of figures) if (!order.includes(id)) { destroy(figure); figures.delete(id); }
      for (const member of members) {
        if (!member) continue;
        const { id, look } = member;
        const key = JSON.stringify(look), existing = figures.get(id);
        if (existing?.key === key) continue;
        if (existing) destroy(existing);
        const root = new TransformNode(`lobby-${id}`, scene);
        const model = container.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true });
        for (const node of model.rootNodes) node.parent = root;
        const materials = dressCharacter(root, look, `lobby-${id}`);
        if (!hero || !matchMedia('(prefers-reduced-motion: reduce)').matches) model.animationGroups.find((group) => group.name === 'Idle')?.start(true);
        figures.set(id, { key, root, model, materials });
      }
      place();
    },
    count: () => figures.size,
    dispose() { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); canvas.remove(); }
  };
}
