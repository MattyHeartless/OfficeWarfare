import { Scene } from '@babylonjs/core/scene';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { runCappedRenderLoop } from './render-cap';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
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
import phoneUrl from '../../../../assets/optimized/effects/celular/celular.glb?url';
import type { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { applyArmPose, posedBones, type ArmRig } from './arm-rig';
import type { ArmPose } from './arm-poses';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';

export interface LobbyMember { id: string; look: CharacterLook }
interface Figure { ninja: AnimationGroup[]; key: string; root: TransformNode; model: InstantiatedEntries; materials: PBRMaterial[]; rig: ArmRig; bones: { node: TransformNode; rest: Quaternion }[]; blend: number; left: number }
/** Huesos de la cintura para arriba: en la carrera ninja se quedan quietos mientras las piernas corren. */
const upperBones = /^(Spine|Chest|Neck|Head|Shoulder|UpperArm|Elbow|LowerArm|Hand|Fingers|Thumb)/;
/** Poses de la espera: cuál toca, cuántos segundos dura cada una y hacia dónde se para (la carrera ninja se ve de perfil). */
const waitingPoses: readonly ArmPose[] = ['phone', 'texting', 'naruto'];
const poseSeconds = { min: 8, max: 14 }, ninjaYaw = 1.1;
const nextPose = (current?: ArmPose) => { const options = waitingPoses.filter((pose) => pose !== current); return options[Math.floor(Math.random() * options.length)]!; };
/** Al entrar a la sala: a qué velocidad corre, desde qué distancia sale y cuánto dura el brinco al podio. */
const arrival = { speed: 6.5, distance: 8, hopSeconds: 0.35, hopHeight: 0.55 };
const smooth = (x: number) => x * x * (3 - 2 * x);
/** Podio: los huecos van segundo, primero y tercero; cada uno con su color, número y festejo. */
const podium: readonly { color: string; number: string; pose: ArmPose }[] = [
  { color: '#c3ccd6', number: '2', pose: 'fist' }, { color: '#f2c13d', number: '1', pose: 'cheer' }, { color: '#d08a4e', number: '3', pose: 'hello' }
];
const podiumColumn = 1.3, winnerHop = 0.16;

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
  // El podio deja ver detrás los rayos dibujados con CSS.
  scene.clearColor = hero || steps ? new Color4(0, 0, 0, 0) : new Color4(0.19, 0.31, 0.31, 1);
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
  const phoneLibrary = stage || steps ? await LoadAssetContainerAsync(phoneUrl, scene, { pluginExtension: '.glb' }) : null;
  const figures = new Map<string, Figure>();
  let order: string[] = [];
  const blocks: Mesh[] = [];
  const plates: Mesh[] = [];
  if (steps) {
    steps.forEach((height, index) => {
      const { color, number } = podium[index]!;
      const material = new StandardMaterial(`podium-${number}`, scene);
      material.emissiveColor = Color3.FromHexString(color); material.disableLighting = true;
      const block = CreateBox('podium-step', { width: 1, height, depth: 0.8 }, scene);
      block.material = material; block.position.y = height / 2; blocks.push(block);
      const trim = new StandardMaterial(`canto-${number}`, scene);
      trim.emissiveColor = Color3.Lerp(material.emissiveColor, Color3.White(), 0.45); trim.disableLighting = true;
      const lip = CreateBox('podium-lip', { width: 1.04, height: 0.07, depth: 0.84 }, scene);
      lip.material = trim; lip.parent = block; lip.position.y = height / 2 - 0.035;
      // El número del lugar, pintado al frente del escalón.
      const size = Math.min(0.46, height * 0.85);
      const texture = new DynamicTexture(`lugar-${number}`, { width: 128, height: 128 }, scene, true);
      texture.hasAlpha = true;
      texture.drawText(number, null, 100, "900 104px 'OW Fira Sans', sans-serif", '#4a301d', 'transparent', true);
      const paint = new StandardMaterial(`lugar-${number}`, scene);
      paint.diffuseTexture = texture; paint.emissiveColor = new Color3(1, 1, 1); paint.disableLighting = true; paint.useAlphaFromDiffuseTexture = true;
      const plate = CreatePlane(`lugar-${number}`, { size }, scene);
      paint.backFaceCulling = false;
      plate.material = paint; plate.position.set(0, height / 2 - 0.03, 0.43); plates.push(plate);
    });
  }

  // Quien acaba de entrar corre hasta su podio: primero por el piso y al final de un brinco.
  const arriving = new Map<string, { time: number; hopping: boolean }>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let firstShow = true;
  const play = (figure: Figure, name: string, speed = 1, loop = true) => {
    for (const group of [...figure.model.animationGroups, ...figure.ninja]) group.stop();
    figure.model.animationGroups.find((group) => group.name === name)?.start(loop, speed);
  };
  /** Toma una pose: la carrera ninja corre en su lugar; las demás, de pie. */
  const strike = (figure: Figure, pose: ArmPose) => {
    const ninja = pose === 'naruto';
    figure.rig.armPose = pose; figure.rig.run = ninja ? 1 : 0; figure.rig.yaw = ninja ? ninjaYaw : 0;
    figure.left = poseSeconds.min + Math.random() * (poseSeconds.max - poseSeconds.min);
    figure.root.rotation.y = figure.rig.yaw;
    if (!ninja) { play(figure, 'Idle'); return; }
    for (const group of [...figure.model.animationGroups, ...figure.ninja]) group.stop();
    for (const group of figure.ninja) group.start(true, group.name === 'Correr' ? 1.5 : 1);
  };
  if (phoneLibrary && !calm) {
    // En el podio cada quien festeja sin parar y quien ganó brinca.
    let seconds = 0;
    // Los huesos vuelven a su postura antes de animar, para que la pose no se acumule cuadro tras cuadro.
    scene.onBeforeAnimationsObservable.add(() => {
      for (const figure of figures.values()) for (const { node, rest } of [...figure.bones, ...figure.rig.posed]) node.rotationQuaternion?.copyFrom(rest);
    });
    scene.onAfterAnimationsObservable.add(() => {
      const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
      seconds += dt;
      for (const [id, figure] of figures) {
        for (const item of figure.bones) item.rest.copyFrom(item.node.rotationQuaternion ?? item.rest);
        // Al llegar corriendo todavía no hay pose; después entra suave, y antes de cambiarla sale.
        const busy = arriving.has(id);
        if (steps) {
          figure.blend += (1 - figure.blend) * Math.min(1, dt * 6);
          const place = order.indexOf(id);
          if (place === 1) figure.root.position.y = steps[1]! + Math.abs(Math.sin(seconds * 3.2)) * winnerHop;
          applyArmPose(scene, phoneLibrary, figure.rig, figure.blend, seconds);
          continue;
        }
        if (!busy) figure.left -= dt;
        if (!busy && figure.left <= 0 && figure.blend < 0.05) strike(figure, nextPose(figure.rig.armPose));
        figure.blend += ((!busy && figure.left > 0 ? 1 : 0) - figure.blend) * Math.min(1, dt * 6);
        applyArmPose(scene, phoneLibrary, figure.rig, figure.blend, seconds);
      }
    });
  }
  const run = () => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    for (const [id, state] of arriving) {
      const figure = figures.get(id), slot = slots[order.indexOf(id)]?.getAbsolutePosition();
      if (!figure || !slot) { arriving.delete(id); continue; }
      // Entra por el lado más cercano a su lugar.
      const side = slot.x > 0.5 ? 1 : -1;
      const start = new Vector3(slot.x + side * arrival.distance, 0, slot.z + 1.2), takeoff = new Vector3(slot.x + side * 1.1, 0, slot.z + 0.35);
      const runSeconds = Vector3.Distance(start, takeoff) / arrival.speed;
      state.time += dt;
      if (state.time < runSeconds) {
        Vector3.LerpToRef(start, takeoff, state.time / runSeconds, figure.root.position);
        figure.root.rotation.y = Math.atan2(takeoff.x - start.x, takeoff.z - start.z);
        continue;
      }
      const hop = Math.min(1, (state.time - runSeconds) / arrival.hopSeconds);
      if (!state.hopping) { state.hopping = true; play(figure, 'Salto_Aire'); }
      Vector3.LerpToRef(takeoff, slot, hop, figure.root.position);
      figure.root.position.y += Math.sin(Math.PI * hop) * arrival.hopHeight;
      // Al caer se voltea hacia quien mira.
      figure.root.rotation.y = Math.atan2(takeoff.x - start.x, takeoff.z - start.z) * (1 - smooth(hop));
      if (hop >= 1) { arriving.delete(id); strike(figure, figure.rig.armPose); }
    }
  };
  if (stage) scene.onBeforeRenderObservable.add(run);

  const destroy = (figure: Figure) => { for (const group of figure.ninja) group.dispose(); figure.model.dispose(); figure.root.dispose(); for (const m of figure.materials) m.dispose(); };
  const place = () => {
    if (stage) {
      order.forEach((id, i) => { const p = slots[i]?.getAbsolutePosition(); if (p) figures.get(id)?.root.position.copyFrom(p); });
      for (let n = 1; n <= 8; n++) for (const part of stageParts(n)) part.setEnabled(n <= order.length);
      return;
    }
    const aspect = canvas.width / Math.max(1, canvas.height), columns = steps ? steps.length : lobbyColumns(order.length);
    // Ancho suficiente para las columnas y alto suficiente para un personaje.
    // En el podio se deja aire arriba (brazos, brinco y título) y los tres van juntos, no repartidos a todo lo ancho.
    const width = hero ? Math.max(1.65, 2.55 * aspect) : Math.max(columns * (steps ? podiumColumn : 0.95), (steps ? 5 : 2.6) * aspect), column = steps ? podiumColumn : width / columns;
    if (steps) { camera.position.y = 1.78; camera.setTarget(new Vector3(0, 1.78, 0)); }
    camera.orthoLeft = -width / 2; camera.orthoRight = width / 2;
    camera.orthoTop = width / aspect / 2; camera.orthoBottom = -width / aspect / 2;
    order.forEach((id, i) => figures.get(id)?.root.position.set((i - (order.length - 1) / 2) * column, steps?.[i] ?? 0, 0));
    blocks.forEach((block, i) => { block.position.x = (i - (blocks.length - 1) / 2) * column; block.scaling.x = Math.min(1.2, column * 0.92); plates[i]!.position.x = block.position.x; });
    host.style.setProperty('--lobby-column', `${100 / columns}%`);
  };
  const resize = new ResizeObserver(() => { engine.resize(); place(); });
  resize.observe(host);
  runCappedRenderLoop(engine, () => scene.render());

  // Lugares libres: un círculo punteado en el piso, en los siguientes dos podios sin ocupar.
  const markers = stage ? [0, 1].map(() => {
    const marker = document.createElement('div');
    marker.className = 'lobby-empty'; marker.hidden = true; marker.innerHTML = '<i></i><span>Esperando jugador…</span>';
    marker.setAttribute('aria-hidden', 'true'); host.appendChild(marker);
    return marker;
  }) : [];
  let places = 0;
  scene.onAfterRenderObservable.add(() => {
    markers.forEach((marker, i) => {
      const index = order.length + i, slot = index < Math.min(places, 8) ? slots[index]?.getAbsolutePosition() : undefined;
      marker.hidden = !slot || !order.length;
      if (!slot) return;
      const at = Vector3.Project(new Vector3(slot.x, 0.05, slot.z), Matrix.IdentityReadOnly, scene.getTransformMatrix(), camera.viewport.toGlobal(host.clientWidth, host.clientHeight));
      marker.style.transform = `translate(${at.x}px, ${at.y}px)`;
    });
  });

  return {
    show(members: readonly (LobbyMember | null)[], localId?: string, maxPlayers = 0) {
      places = maxPlayers;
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
        const bone = (name: string) => model.skeletons[0]?.bones.find((b) => b.name === name)?.getTransformNode() ?? null;
        const found = (names: readonly string[]) => names.flatMap((name) => { const node = bone(name); return node?.rotationQuaternion ? [{ node, rest: node.rotationQuaternion.clone(), side: name.endsWith('_R') ? -1 : 1 }] : []; });
        const spine = found(['Spine', 'Chest']), limbs = found(['UpperArm_L', 'UpperArm_R']).map((item) => ({ ...item, arm: true }));
        const rig: ArmRig = { root, yaw: 0, run: 0, armPose: steps ? podium[order.indexOf(id)]!.pose : nextPose(), armPhase: Math.random() * Math.PI * 2, spine, limbs, posed: posedBones(model), hands: [bone('Hand_L'), bone('Hand_R')], phone: null };
        // Como en la partida: piernas de «Correr» y de la cintura para arriba «Idle», para que los brazos solo lleven la pose.
        const half = (name: string, upper: boolean) => {
          const group = new AnimationGroup(name, scene);
          for (const item of model.animationGroups.find((clip) => clip.name === name)?.targetedAnimations ?? []) if (upperBones.test(item.target.name) === upper) group.addTargetedAnimation(item.animation, item.target);
          return group;
        };
        const figure: Figure = { ninja: [half('Correr', false), half('Idle', true)], key, root, model, materials, rig, bones: [...spine, ...limbs], blend: 0, left: 0 };
        figures.set(id, figure);
        arriving.delete(id);
        // La primera vez solo corre quien mira (los demás ya estaban); después, cada persona que va llegando.
        if (stage && !calm && !existing && (!firstShow || id === localId)) {
          arriving.set(id, { time: 0, hopping: false });
          play(figure, 'Correr', 1.8);
        } else if (stage && !calm) strike(figure, rig.armPose);
      }
      place();
      if (order.length) firstShow = false;
      run();
    },
    count: () => figures.size,
    dispose() { for (const marker of markers) marker.remove(); resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); canvas.remove(); }
  };
}
