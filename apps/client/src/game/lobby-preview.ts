import { Scene } from '@babylonjs/core/scene';
import { runCappedRenderLoop } from './render-cap';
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
import stageUrl from '../../../../assets/optimized/lobby/OWLobby.glb?url';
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
export async function createLobbyPreview(host: HTMLElement, steps?: readonly number[], hero = false, stage = false) {
  const { engine, canvas } = await createRenderEngine(host);
  canvas.setAttribute('aria-label', 'Personajes en la sala');
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = hero ? new Color4(0, 0, 0, 0) : new Color4(0.19, 0.31, 0.31, 1);
  if (hero) canvas.setAttribute('aria-label', 'Tu godín');
  const camera = new FreeCamera('lobby-camera', new Vector3(0, 1.15, 6), scene);
  camera.setTarget(new Vector3(0, 1.15, 0));
  if (!stage) camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  const fill = new HemisphericLight('lobby-fill', new Vector3(0.1, 1, 0.3), scene);
  fill.intensity = 1.2; fill.groundColor = new Color3(0.33, 0.39, 0.38);
  const key = new DirectionalLight('lobby-key', new Vector3(-1, -2, -2), scene); key.intensity = 1.35;
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  // Escenario 3D del lobby: 8 podios con reflector. Local en Slot_1; el resto, Slot_2…Slot_8 en orden de llegada.
  const slots: TransformNode[] = [];
  const stageParts = (n: number) => ['Podio_', 'Foco_', 'Varilla_', 'Cono_', 'Spot_'].map((prefix) => scene.getNodeByName(`${prefix}${n}`)).filter((node) => node !== null);
  if (stage) {
    const room = await LoadAssetContainerAsync(stageUrl, scene, { pluginExtension: '.glb' });
    room.addAllToScene();
    for (let n = 1; n <= 8; n++) { const slot = scene.getTransformNodeByName(`Slot_${n}`); if (slot) slots.push(slot); }
    camera.position.set(0, 2.3, 11.5); camera.setTarget(new Vector3(0, 1.5, -0.5)); camera.fov = 50 * Math.PI / 180; camera.minZ = 0.1;
    // Los valores del GLB están pensados para three.js; en Babylon (PBR) la sala se quema con luz tan fuerte.
    fill.intensity = 0.55; fill.diffuse = new Color3(0.9, 0.95, 0.98); fill.groundColor = new Color3(0.6, 0.68, 0.76);
    key.intensity = 0.25;
    for (const light of scene.lights) if (light.name.startsWith('Spot_')) light.intensity = Math.min(light.intensity, 40);
    if (import.meta.env.DEV) (window as unknown as { __lobbyScene?: Scene }).__lobbyScene = scene;
  }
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
    if (stage) {
      order.forEach((id, i) => { const p = slots[i]?.getAbsolutePosition(); if (p) figures.get(id)?.root.position.copyFrom(p); });
      for (let n = 1; n <= 8; n++) for (const part of stageParts(n)) part.setEnabled(n <= order.length);
      return;
    }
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
  runCappedRenderLoop(engine, () => scene.render());

  return {
    show(members: readonly (LobbyMember | null)[], localId?: string) {
      if (stage && localId) members = [...members.filter((m) => m?.id === localId), ...members.filter((m) => m?.id !== localId)];
      // El escenario tiene 8 podios: en salas grandes se ven los primeros (tú entre ellos); la lista de abajo trae a todos.
      if (stage) members = members.slice(0, 8);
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
