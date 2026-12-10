import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { runCappedRenderLoop } from './render-cap';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Scene } from '@babylonjs/core/scene';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import modelUrl from '../../../../assets/optimized/characters/office-worker/office-worker.glb?url';
import { characterCatalog, characterCategories, characterPieceColor, defaultCharacterLook } from '../assets/character-catalog';
import type { CharacterCategory, CharacterLook } from '../assets/character-catalog';
import { createRenderEngine } from './render-engine';

const frames: Record<CharacterCategory, { height: number; distance: number; angle: number }> = {
  cabeza: { height: 1.76, distance: 0.82, angle: 1.38 },
  torso: { height: 1.26, distance: 1.42, angle: 1.2 },
  piernas: { height: 0.63, distance: 1.82, angle: 1.24 },
  zapatos: { height: 0.13, distance: 1.11, angle: 1.18 },
  accesorio: { height: 1.21, distance: 2.4, angle: -1.95 },
};

export async function createCharacterPreview(host: HTMLElement, signal: AbortSignal) {
  const { engine, canvas } = await createRenderEngine(host);
  canvas.setAttribute('aria-label', 'Vista 3D del personaje');
  const scene = new Scene(engine);
  // El visor original también usa un mundo con eje Z positivo hacia el frente del personaje.
  scene.useRightHandedSystem = true;
  // Fondo transparente: el personaje se ve directo sobre el escritorio; las miniaturas se apoyan en el papel de su tarjeta.
  scene.clearColor = new Color4(0, 0, 0, 0);
  const camera = new ArcRotateCamera('character-orbit', 1.38, 1.45, 4, new Vector3(0, 0.88, 0), scene);
  camera.fov = 0.62;
  camera.minZ = 0.03;
  camera.lowerRadiusLimit = 1.1;
  camera.upperRadiusLimit = 6;
  camera.panningSensibility = 0;
  camera.wheelDeltaPercentage = 0.025;
  camera.attachControl(canvas, false);

  const fill = new HemisphericLight('character-fill', new Vector3(0.1, 1, 0.3), scene);
  fill.intensity = 1.2;
  fill.groundColor = new Color3(0.33, 0.39, 0.38);
  const key = new DirectionalLight('character-key', new Vector3(-1, -2, -2), scene);
  key.intensity = 1.35;
  const base = CreateCylinder('character-base', { height: 0.09, diameter: 1.3, tessellation: 64 }, scene);
  base.position.y = -0.046;
  const baseMaterial = new StandardMaterial('character-base-material', scene);
  // Alfombrilla rosa, como la del escritorio del creador.
  baseMaterial.diffuseColor = new Color3(0.62, 0.3, 0.4);
  baseMaterial.specularColor.set(0, 0, 0);
  base.material = baseMaterial;

  const resize = new ResizeObserver(() => engine.resize());
  const dispose = () => {
    resize.disconnect();
    engine.stopRenderLoop();
    scene.dispose();
    engine.dispose();
    canvas.remove();
  };

  try {
    signal.throwIfAborted();
    registerBuiltInLoaders();
    const container = await LoadAssetContainerAsync(modelUrl, scene, {
      pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } },
    });
    container.addAllToScene();
    // El equipo suelto (chaleco antibalas) no es una pieza del catálogo: en el creador no se muestra.
    for (const node of scene.getNodes()) if (node.name.startsWith('Equipo_')) node.setEnabled(false);
    signal.throwIfAborted();
    const cloth = container.materials.find((material): material is PBRMaterial => material instanceof PBRMaterial && material.name === 'tela');
    const skin = container.materials.find((material): material is PBRMaterial => material instanceof PBRMaterial && material.name === 'piel');
    const idle = container.animationGroups.find(({ name }) => name === 'Idle');
    if (!cloth || !skin || !idle) throw new Error('Faltan materiales o animaciones en el modelo.');
    const byCategory = characterCategories.map((category) => {
      const material = cloth.clone(`tela-${category}`);
      material.backFaceCulling = category !== 'accesorio';
      return { category, material, pieces: characterCatalog[category].map((piece) => {
        if (piece.nodo === null) return { piece, node: null };
        const node = scene.getNodeByName(piece.nodo);
        if (!node) throw new Error(`Falta la pieza ${piece.nombre}.`);
        const meshes = [...node.getChildMeshes(), ...container.meshes.filter((mesh) => mesh === node)];
        for (const mesh of meshes) {
          if (mesh.material === cloth) mesh.material = material;
          if (category === 'accesorio' && mesh.material && mesh.material !== material) {
            mesh.material = mesh.material.clone(`accesorio-${mesh.name}`);
            if (mesh.material) mesh.material.backFaceCulling = false;
          }
        }
        return { piece, node };
      }) };
    });
    const setLook = (look: CharacterLook) => {
      for (const { category, material, pieces } of byCategory) {
        for (const { piece, node } of pieces) node?.setEnabled(piece.id === look[category]);
        if (category !== 'cabeza') material.albedoColor = Color3.FromHexString(characterPieceColor(look, category)).toLinearSpace();
      }
      skin.albedoColor = Color3.FromHexString(characterPieceColor(look, 'piel')).toLinearSpace();
    };
    let currentLook = defaultCharacterLook;
    setLook(currentLook);
    idle.start(true);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      idle.goToFrame(idle.from);
      idle.pause();
    }
    resize.observe(host);
    engine.resize();
    runCappedRenderLoop(engine, () => scene.render());

    await scene.whenReadyAsync();
    signal.throwIfAborted();

    const thumbnailCamera = new ArcRotateCamera('character-thumbnail', 0, 1.37, 1, Vector3.Zero(), scene);
    thumbnailCamera.fov = 0.75;
    thumbnailCamera.minZ = 0.03;
    const cached: Partial<Record<CharacterCategory, Record<string, string>>> = {};
    const thumbnails = (category: CharacterCategory) => {
      const existing = cached[category];
      if (existing) return existing;
      const frame = frames[category];
      const images: Record<string, string> = {};
      const snapshot = document.createElement('canvas');
      snapshot.width = snapshot.height = 140;
      const context = snapshot.getContext('2d');
      if (!context) throw new Error('No se pudieron preparar las miniaturas.');
      const width = canvas.width;
      const height = canvas.height;
      scene.activeCamera = thumbnailCamera;
      thumbnailCamera.setTarget(new Vector3(0, frame.height, 0));
      thumbnailCamera.radius = frame.distance;
      thumbnailCamera.alpha = frame.angle;
      thumbnailCamera.beta = 1.43;
      base.setEnabled(false);
      try {
        engine.setSize(140, 140);
        for (const { id, nodo } of characterCatalog[category]) {
          if (nodo === null) continue;
          setLook({ ...defaultCharacterLook, cabeza: 'godin', [category]: id });
          if (category === 'cabeza') {
            for (const group of byCategory) {
              if (group.category !== 'cabeza') group.pieces.forEach(({ node }) => node?.setEnabled(false));
            }
          }
          engine.beginFrame();
          scene.render(false, true);
          engine.endFrame();
          // El fondo es transparente: se borra la miniatura anterior para que no se acumulen.
          context.clearRect(0, 0, 140, 140);
          context.drawImage(canvas, 0, 0, 140, 140);
          images[id] = snapshot.toDataURL('image/webp', 0.85);
        }
      } finally {
        setLook(currentLook);
        base.setEnabled(true);
        scene.activeCamera = camera;
        engine.setSize(width, height);
      }
      cached[category] = images;
      return images;
    };

    /** Retrato (busto) de un godín completo, para su tarjeta. */
    const portrait = (look: CharacterLook) => {
      const snapshot = document.createElement('canvas');
      snapshot.width = snapshot.height = 140;
      const context = snapshot.getContext('2d');
      if (!context) throw new Error('No se pudo preparar el retrato.');
      const width = canvas.width, height = canvas.height;
      scene.activeCamera = thumbnailCamera;
      thumbnailCamera.setTarget(new Vector3(0, 1.55, 0));
      thumbnailCamera.radius = 1.45; thumbnailCamera.alpha = 1.38; thumbnailCamera.beta = 1.43;
      base.setEnabled(false);
      try {
        engine.setSize(140, 140);
        setLook(look);
        engine.beginFrame(); scene.render(false, true); engine.endFrame();
        context.drawImage(canvas, 0, 0, 140, 140);
        return snapshot.toDataURL('image/webp', 0.85);
      } finally {
        setLook(currentLook); base.setEnabled(true); scene.activeCamera = camera; engine.setSize(width, height);
      }
    };

    return {
      dispose,
      thumbnails,
      portrait,
      dress(look: CharacterLook) { currentLook = look; setLook(look); },
      rotate(delta: number) { camera.alpha += delta; },
      zoom(multiplier: number) { camera.radius = Math.max(1.1, Math.min(6, camera.radius * multiplier)); },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
