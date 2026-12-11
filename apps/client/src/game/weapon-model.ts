import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';
import type { WeaponAssetId } from '@office/game-config/weapon-assets';
import { weaponResourceUrls } from '../assets/weapon-resources';
import { createEjections } from './ejections';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { teclasVolando } from './teclasVolando.js';
import { recargarTeclas } from './recargarTeclas.js';
import { batchRigidParts } from './rigid-batch';

export interface WeaponModelSnapshot { id: string; meshes: number; triangles: number; texturesReady: boolean; clips: string[]; activeClip: string | null; playing: boolean; elapsedSeconds: number; durationSeconds: number; sockets: string[]; pose: Record<string, number[]>; muzzleForward: boolean }
/** Presentación exclusivamente visual. No decide disparos, munición, impactos o daño. */
export async function createWeaponModel(engine: AbstractEngine, id: WeaponAssetId = initialWeaponAssetId) {
  registerBuiltInLoaders();
  const definition = weaponAssets[id];
  const scene = new Scene(engine); scene.autoClear = false; scene.autoClearDepthAndStencil = true;
  const camera = new UniversalCamera('weapon-camera', Vector3.Zero(), scene);
  camera.inputs.clear(); camera.minZ = 0.01; camera.maxZ = 2;
  camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED; camera.fov = definition.firstPerson.fovDegrees * Math.PI / 180;
  const ambient = new HemisphericLight('weapon-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 0.9;
  const key = new DirectionalLight('weapon-key', new Vector3(-0.5, -0.7, 0.4), scene); key.intensity = 1.5;
  // Iluminación de estudio local: seis caras de color, sin HDR/CDN externo.
  const faceColors = [[170, 184, 188], [115, 132, 140], [225, 225, 215], [65, 75, 80], [185, 194, 190], [130, 145, 148]];
  const faceData = faceColors.map((color) => { const data = new Uint8Array(16 * 16 * 4); for (let i = 0; i < 16 * 16; i++) data.set([...color, 255], i * 4); return data; });
  const environment = new RawCubeTexture(scene, faceData, 16, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, true, false);
  environment.gammaSpace = false; scene.environmentTexture = environment; scene.environmentIntensity = 1;
  try {
    const container = await LoadAssetContainerAsync(weaponResourceUrls[id], scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
    const clips = new Map(container.animationGroups.map((group) => [group.name, group]));
    for (const name of Object.values(definition.animations)) if (!clips.has(name)) throw new Error(`Falta el clip ${name} en ${definition.name}.`);
    const nodes = [...container.meshes, ...container.transformNodes];
    for (const name of Object.values(definition.sockets)) if (!nodes.some((node) => node.name === name)) throw new Error(`Falta el punto ${name} en ${definition.name}.`);
    const pose = nodes.map((node) => ({ node, position: node.position.clone(), scaling: node.scaling.clone(), rotation: node.rotation.clone(), quaternion: node.rotationQuaternion?.clone() ?? null }));
    container.addAllToScene();
    const anchor = new TransformNode('first-person-equipment', scene);
    for (const node of container.rootNodes) node.parent = anchor;
    anchor.scaling.setAll(definition.firstPerson.scale);
    anchor.position.set(definition.firstPerson.position.x, definition.firstPerson.position.y, definition.firstPerson.position.z);
    anchor.rotation.set(definition.firstPerson.rotation.x, definition.firstPerson.rotation.y, definition.firstPerson.rotation.z);
    const muzzleFlash = MeshBuilder.CreateSphere('virtual-muzzle-flash', { diameter: 0.028, segments: 4 }, scene);
    const muzzleSocket = (definition.sockets as { muzzle?: string }).muzzle;
    muzzleFlash.parent = nodes.find((node) => node.name === muzzleSocket) ?? anchor;
    const flashMaterial = new StandardMaterial('virtual-muzzle-flash', scene); flashMaterial.emissiveColor = new Color3(1, 0.85, 0.35); flashMaterial.disableLighting = true;
    muzzleFlash.material = flashMaterial; muzzleFlash.isPickable = false; muzzleFlash.setEnabled(false);
    let flashRemaining = 0, recoil = 0;
    // Casquillos y demás del arma propia: viven en la escena del arma y caen fuera de la vista.
    const ejections = await createEjections(scene, { suelo: () => -10 }, 0.6);
    const port = nodes.find((node) => node.name === 'EjectPort'), tip = nodes.find((node) => node.name === muzzleSocket);
    // Teclado: las teclas que salen al pegar y vuelven al recargar.
    const keyboard = id === 'ow-teclado' ? nodes.find((node) => node.name === 'Teclado') : undefined;
    let flying: ReturnType<typeof teclasVolando>[] = [], refill: ReturnType<typeof recargarTeclas> | null = null;
    // Las teclas que el modelo trae puestas: al pegar se apagan y vuelven al recargar; al reaparecer (cargador lleno) vuelven todas de golpe.
    const keycaps = keyboard ? keyboard.getChildTransformNodes(true).filter((n) => /Tecla\d/.test(n.name) && n.isEnabled(false)) : [];
    const refillKeys = () => { refill?.cancelar(); refill = null; for (const fx of flying) fx.dispose(); flying = []; for (const key of keycaps) key.setEnabled(true); };
    /** Con el cargador lleno no puede faltar ninguna tecla (salvo mientras la recarga las va poniendo). */
    const matchFullAmmo = () => { if ((!refill || refill.terminado) && keycaps.some((key) => !key.isEnabled(false))) refillKeys(); };
    // El grupo "Impacto" del GLB (teclas y resortes encogidos a cero) no se usa y aun así se mandaba a dibujar.
    if (keyboard) nodes.find((node) => node.name === 'Impacto')?.setEnabled(false);
    const batch = keyboard ? batchRigidParts(keyboard as TransformNode) : null;
    const basePosition = anchor.position.clone(), { reloadOffset, rotation } = definition.firstPerson;
    // Solo en desarrollo: deja mover y escalar cada arma en mano desde la consola para afinar `firstPerson` a ojo.
    if (import.meta.env.DEV) { const tuning = ((window as unknown as { __weaponTuning?: Record<string, unknown> }).__weaponTuning ??= {}); tuning[id] = { anchor, basePosition }; }
    let active: AnimationGroup | null = null, elapsed = 0, duration = 0, playing = false, clock = 0;
    const restore = () => {
      for (const group of clips.values()) group.stop();
      for (const item of pose) { item.node.position.copyFrom(item.position); item.node.scaling.copyFrom(item.scaling); item.node.rotation.copyFrom(item.rotation); if (item.quaternion && item.node.rotationQuaternion) item.node.rotationQuaternion.copyFrom(item.quaternion); }
      flashRemaining = 0; recoil = 0; muzzleFlash.setEnabled(false);
      active = null; playing = false; elapsed = 0; duration = 0;
    };
    const play = (name: string) => {
      const group = clips.get(name); if (!group) throw new Error(`La animación ${name} no existe.`);
      restore(); active = group;
      if (definition.category !== 'melee' && (name === definition.animations.fire || name === definition.animations.fireLast)) { flashRemaining = 0.05; recoil = 1; if (port && tip) ejections.disparar(id, { puerto: port, boca: tip }); }
      const fps = group.targetedAnimations[0]?.animation.framePerSecond;
      if (!fps) throw new Error(`La animación ${name} no tiene una frecuencia válida.`);
      duration = (group.to - group.from) / fps;
      group.start(false); group.pause(); group.goToFrame(group.from); playing = true;
      if (keyboard && name === definition.animations.reload) { refill?.cancelar(); refill = recargarTeclas({ Vector3, Quaternion }, keyboard); }
    };
    const snapshot = (): WeaponModelSnapshot => ({ id, meshes: container.meshes.filter((mesh) => mesh.getTotalVertices() > 0).length,
      triangles: container.meshes.reduce((sum, mesh) => sum + mesh.getTotalIndices() / 3, 0), texturesReady: container.textures.every((texture) => texture.isReady()), clips: [...clips.keys()], activeClip: active?.name ?? null, playing, elapsedSeconds: elapsed, durationSeconds: duration, sockets: Object.values(definition.sockets),
      muzzleForward: (() => { const muzzle = nodes.find((node) => node.name === 'Muzzle') ?? anchor, hammer = nodes.find((node) => node.name === 'Hammer' || node.name === 'Receiver') ?? anchor; /* sin pieza trasera propia (armas de oficina): se compara con el punto de la mano */ muzzle.computeWorldMatrix(true); hammer.computeWorldMatrix(true); return muzzle.getAbsolutePosition().z > hammer.getAbsolutePosition().z; })(),
      pose: Object.fromEntries(nodes.filter((node) => ['Slide', 'Magazine'].includes(node.name)).map((node) => [node.name, node.position.asArray()])) });
    /** Posición del cañón en el espacio de la cámara del arma (x derecha, y arriba, z al frente). */
    const muzzleNode = nodes.find((node) => node.name === muzzleSocket) ?? anchor;
    const muzzleView = (): [number, number, number] => { muzzleNode.computeWorldMatrix(true); const p = muzzleNode.getAbsolutePosition(); return [p.x, p.y, p.z]; };
    /** El golpe pegó: saltan teclas del teclado en mano. */
    const hit = () => {
      if (!keyboard) return;
      refill?.cancelar(); refill = null;
      flying.push(teclasVolando({ Vector3, Quaternion }, new Vector3(0.08, -0.03, 0.55), new Vector3(-0.4, 0.2, 1), { teclado: keyboard, suelo: -10 }));
    };
    return { play, hit, refillKeys, matchFullAmmo, reset: () => { refill?.cancelar(); refill = null; restore(); }, snapshot, muzzleView, metrics: () => ({ triangles: scene.getActiveIndices() / 3, meshes: scene.getActiveMeshes().length }),
      /** `lowered`: 0 = en su sitio, 1 = abajo, fuera de la vista (al cambiar de arma). */
      render: (dt: number, speed: number, aiming: boolean, sprinting: boolean, lowered = 0) => {
        clock += dt;
        ejections.update(dt);
        refill?.update(dt);
        flying = flying.filter((fx) => { fx.update(dt); if (fx.terminado) fx.dispose(); return !fx.terminado; });
        muzzleFlash.setEnabled(flashRemaining > 0); flashRemaining = Math.max(0, flashRemaining - dt);
        recoil *= Math.exp(-20 * dt);
        if (active && playing) {
          elapsed = Math.min(duration, elapsed + dt);
          active.goToFrame(active.from + (active.to - active.from) * Math.min(1, elapsed / Math.max(duration, 0.001)));
          if (elapsed >= duration) playing = false;
        }
        const target = aiming ? definition.firstPerson.aimingPosition : definition.firstPerson.position;
        const blend = 1 - Math.exp(-18 * dt);
        const bob = Math.min(1, speed / 4.5);
        basePosition.x += (target.x + Math.sin(clock * 8) * 0.002 * bob - basePosition.x) * blend;
        basePosition.y += (target.y - (sprinting ? 0.035 : 0) + Math.cos(clock * 16) * 0.0015 * bob - basePosition.y) * blend;
        basePosition.z += (target.z - basePosition.z) * blend;
        // Gesto de recarga: entra rápido, se sostiene mientras cambia el cargador y regresa.
        let gesture = 0;
        if (active && playing && (active.name === definition.animations.reload || active.name === definition.animations.reloadEmpty)) {
          const t = elapsed / Math.max(duration, 0.001), edge = Math.max(0, Math.min(1, t / 0.16, (1 - t) / 0.2));
          gesture = edge * edge * (3 - 2 * edge);
        }
        const o = reloadOffset;
        anchor.position.set(basePosition.x + o.position.x * gesture, basePosition.y + o.position.y * gesture, basePosition.z + o.position.z * gesture);
        anchor.rotation.set(rotation.x - recoil * 0.035 + o.rotation.x * gesture, rotation.y + o.rotation.y * gesture, rotation.z + o.rotation.z * gesture);
        if (lowered > 0) { anchor.position.y -= lowered * 0.26; anchor.rotation.x += lowered * 0.8; anchor.rotation.z += lowered * 0.25; }
        batch?.sync();
        scene.render();
      },
      dispose: () => { restore(); container.dispose(); anchor.dispose(); scene.dispose(); }
    };
  } catch (error) { scene.dispose(); throw error; }
}
export type WeaponModel = Awaited<ReturnType<typeof createWeaponModel>>;
