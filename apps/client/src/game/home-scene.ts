import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { characterPieceColor } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import modelUrl from '../../../../assets/optimized/characters/office-worker/office-worker.glb?url';
import roomUrl from '../../../../assets/optimized/home/inicio.glb?url';
import { runCappedRenderLoop } from './render-cap';
import { createRenderEngine } from './render-engine';
import { dressCharacter } from './dress-character';
import { armAnglesFor, armPoseSpecs } from './arm-poses';

/**
 * Pantalla inicial: un rincón de oficina fijo. Tu godín está sentado al escritorio hablando por teléfono (de cable) y el menú son
 * los cajones del anaquel de la derecha. El cuarto se modela en Blender (`art/scripts/inicio_build.py`); la postura sentada y la llamada
 * se hacen por código sobre los huesos del personaje, igual que las poses de «Corre por tu nómina».
 */
export const drawerCount = 5;
/** Qué tanto sale un cajón (m) cuando lo señalas. */
const openDistance = 0.28;
/** Lado del brazo que sostiene el teléfono: el izquierdo del personaje, que queda del lado del teléfono del escritorio. */
const mainSide = 1;
/** Mismos signos que en `remote-avatars.ts`: con `forward` positivo el brazo sube al frente, con `outward` se aleja del cuerpo. */
const forward = -1, outward = -1;
/** Postura sentada: cuánto se baja el cuerpo, cuánto sube el muslo al frente y cuánto se dobla la rodilla (sale a la altura de la silla). */
const sitDrop = 0.37, thighFlex = 1.45, kneeBend = 1.45, legSplay = 0.07;
/** Dónde está sentado el personaje (centro de la silla, en el mundo) y hacia dónde mira (hacia la cámara, que está en +z). */
const seat = new Vector3(-1.3, 0, -1.2), seatYaw = 0.22;
/** Auricular: la muñeca de su mano modelada (en el espacio del auricular) y hacia dónde queda su cara (el oído mira a la cabeza). */
const handsetWrist = new Vector3(0, -0.07, -0.032), handsetMouth = new Vector3(-0.12, 0, 0), handsetEar = new Vector3(0.125, 0, 0.045);
/** Teclado: dónde teclea la mano libre (mundo) y hacia dónde mira el personaje (el monitor, a su derecha y al frente). */
const keyboardSpot = new Vector3(-1.33, 0.86, -0.74);
const typingRoll = 1.4;
/** Dónde está la oreja respecto al hueso de la cabeza: cuánto arriba y cuánto hacia el lado (m). */
const earUp = 0.04, earOut = 0.17, earTilt = -0.5;
const lookYaw = -0.62, lookPitch = 0.14, spineYaw = -0.2, spineLean = 0.12;
const curlAxis = new Vector3(1, 0, 0);

export interface DrawerSpot { x: number; y: number; width: number; height: number }
export interface HomeSceneHandle {
  /** Abre el cajón `index` (o cierra todos con `null`). */
  setOpen(index: number | null): void;
  /** Muestra u oculta al godín sentado (con su teléfono): el creador de personajes pone el suyo en ese lado. */
  setGodinVisible(visible: boolean): void;
  /** Recibe, en cada cuadro, dónde quedó cada cajón en pantalla (píxeles CSS dentro del contenedor). */
  onFrame(callback: (spots: DrawerSpot[]) => void): void;
  dispose(): void;
  /** La escena de Babylon (para revisarla en desarrollo). */
  readonly scene: Scene;
}

interface Bone { node: TransformNode; rest: Quaternion; part?: string; side?: number }

export async function createHomeScene(host: HTMLElement, look: CharacterLook, cancelled: () => boolean = () => false): Promise<HomeSceneHandle> {
  const { engine, canvas } = await createRenderEngine(host);
  // Si la pantalla ya cambió mientras se preparaba el motor, no se deja un segundo canvas.
  if (cancelled()) { engine.dispose(); canvas.remove(); throw new Error('Pantalla inicial cancelada.'); }
  canvas.setAttribute('aria-label', 'Tu godín en su escritorio, junto al anaquel del menú');
  const scene = new Scene(engine);
  // Mismo sistema que la vista previa del lobby: el modelo se ve tal cual sale de Blender (+Z hacia la cámara).
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.8, 0.77, 0.66, 1);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  const camera = new FreeCamera('home-camera', new Vector3(0.3, 1.55, 7.6), scene);
  camera.setTarget(new Vector3(0.3, 1.2, -1.2)); camera.minZ = 0.1; camera.maxZ = 60;
  // El ancho que se ve es fijo (cabe el escritorio y el anaquel); si la ventana es más angosta, se ve más alto en vez de recortar los lados.
  camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED; camera.fov = 42 * Math.PI / 180;
  const fill = new HemisphericLight('home-fill', new Vector3(0, 1, 0.3), scene); fill.intensity = 0.95; fill.diffuse = new Color3(1, 0.97, 0.9); fill.groundColor = new Color3(0.55, 0.55, 0.6);
  const key = new DirectionalLight('home-key', new Vector3(0.3, -0.8, -0.6), scene); key.intensity = 0.9; key.diffuse = new Color3(1, 0.96, 0.88);
  registerBuiltInLoaders();
  const [room, container] = await Promise.all([
    LoadAssetContainerAsync(roomUrl, scene, { pluginExtension: '.glb' }),
    LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } }),
  ]);
  room.addAllToScene();
  for (const mesh of room.meshes) mesh.isPickable = false;
  const node = (name: string) => { const found = scene.getTransformNodeByName(name); if (!found) throw new Error(`Falta ${name} en la escena inicial.`); return found; };

  // --- personaje sentado
  const root = new TransformNode('home-godin', scene);
  root.position.set(seat.x, -sitDrop, seat.z); root.rotation.y = seatYaw;
  const model = container.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true });
  for (const n of model.rootNodes) n.parent = root;
  const materials = dressCharacter(root, look, 'home');
  model.animationGroups.find((group) => group.name === 'Idle')?.start(true);
  const bone = (name: string) => model.skeletons[0]?.bones.find((b) => b.name === name)?.getTransformNode() ?? null;
  const pick = (names: readonly string[]): Bone[] => names.flatMap((name) => { const n = bone(name); return n?.rotationQuaternion ? [{ node: n, rest: n.rotationQuaternion.clone(), part: name.replace(/_[LR]$/, '').toLowerCase(), side: name.endsWith('_L') ? 1 : name.endsWith('_R') ? -1 : 0 }] : []; });
  const legs = pick(['UpperLeg_L', 'UpperLeg_R', 'LowerLeg_L', 'LowerLeg_R']);
  const arms = pick(['UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R', 'Hand_L', 'Hand_R', 'Fingers_L', 'Fingers_R', 'Thumb_L', 'Thumb_R']);
  const headBones = pick(['Neck', 'Head']);
  const spineBones = pick(['Spine', 'Chest']);
  const all = [...legs, ...arms, ...headBones, ...spineBones];
  const handBone = bone('Hand_L'), mainLower = bone('LowerArm_L'), mainUpper = bone('UpperArm_L'), headBone = bone('Head');
  const typist = { upper: bone('UpperArm_R'), lower: bone('LowerArm_R'), hand: bone('Hand_R') };
  // La mano del auricular se modela aparte en Blender (con sus dedos alrededor del mango): la del personaje se encoge para que no estorbe.
  const hiddenHand = ['Hand_L', 'Fingers_L', 'Thumb_L'].flatMap((name) => { const n = bone(name); return n ? [n] : []; });
  const skin = scene.getMaterialByName('Inicio_piel') as PBRMaterial | null;
  if (skin) skin.albedoColor = Color3.FromHexString(characterPieceColor(look, 'piel')).toLinearSpace();

  // --- eje del cuerpo (el personaje mira hacia -z, girado `seatYaw`)
  const sideAxis = new Vector3(Math.cos(seatYaw), 0, -Math.sin(seatYaw)), frontAxis = new Vector3(Math.sin(seatYaw), 0, Math.cos(seatYaw)), up = new Vector3(0, 1, 0);
  const rotateAround = (n: TransformNode, axisWorld: Vector3, angle: number) => {
    if (!n.rotationQuaternion || !n.parent || Math.abs(angle) < 0.0005) return;
    n.parent.computeWorldMatrix(true);
    const parentWorld = n.parent.getWorldMatrix();
    const axis = Vector3.TransformNormal(axisWorld, Matrix.Invert(parentWorld)).normalize();
    n.rotationQuaternion = Quaternion.RotationAxis(axis, angle * (parentWorld.determinant() < 0 ? -1 : 1)).multiply(n.rotationQuaternion);
    n.computeWorldMatrix(true);
  };

  // --- teléfono de escritorio: el auricular va en la mano y un cable en espiral lo une a la base
  const handset = new TransformNode('home-handset', scene);
  const handsetModel = scene.getTransformNodeByName('Auricular');
  if (handsetModel) { handsetModel.parent = handset; handsetModel.position.setAll(0); handsetModel.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0, 0), Math.PI / 2); /* de ejes de glTF (Y arriba) a los de Blender (Z arriba), que son los que usan las constantes de abajo */ }
  const cableStart = node('Cuenta_Cable').getAbsolutePosition().clone();
  const cordMaterial = new StandardMaterial('home-cord', scene); cordMaterial.diffuseColor = new Color3(0.86, 0.82, 0.7); cordMaterial.specularColor = new Color3(0.2, 0.2, 0.2);
  const cordPoints = 90, coils = 22;
  const cordPath = (from: Vector3, to: Vector3, time: number) => {
    const mid = from.add(to).scale(0.5); mid.y -= 0.28 + 0.02 * Math.sin(time * 1.1);
    const path: Vector3[] = [], axisA = new Vector3(0, 1, 0);
    for (let i = 0; i <= cordPoints; i++) {
      const t = i / cordPoints, a = 1 - t;
      const base = from.scale(a * a).add(mid.scale(2 * a * t)).add(to.scale(t * t));
      const tangent = to.subtract(from).add(mid.subtract(from).scale(0)).normalize(), side = Vector3.Cross(tangent, axisA).normalize(), lift = Vector3.Cross(side, tangent).normalize();
      const turn = t * coils * Math.PI * 2, r = 0.011;
      path.push(base.add(side.scale(Math.cos(turn) * r)).add(lift.scale(Math.sin(turn) * r)));
    }
    return path;
  };
  // La muñeca de la mano modelada se reemplaza por un cilindro que une la palma con el antebrazo real, así la mano se dobla en la muñeca y no queda separada.
  scene.meshes.filter((m) => m.name.startsWith('Mano_muneca')).forEach((m) => m.setEnabled(false));
  const wristStub = CreateCylinder('home-wrist', { height: 1, diameter: 0.054, tessellation: 14 }, scene);
  if (skin) wristStub.material = skin;
  wristStub.isPickable = false; wristStub.rotationQuaternion = Quaternion.Identity();
  let cord: Mesh = CreateTube('home-cord', { path: cordPath(cableStart, cableStart.add(new Vector3(0.1, 0.3, 0)), 0), radius: 0.0035, updatable: true, tessellation: 5 }, scene);
  cord.material = cordMaterial; cord.isPickable = false;

  // --- cinemática de dos huesos: lleva la mano `hand` hasta `target` (mundo) con el codo hacia `pole`
  const refresh = (n: TransformNode) => { const chain: TransformNode[] = []; for (let c: TransformNode | null = n; c; c = c.parent as TransformNode | null) chain.unshift(c); for (const c of chain) c.computeWorldMatrix(true); };
  const aimBone = (from: TransformNode, child: TransformNode, goal: Vector3) => {
    refresh(child);
    const origin = from.getAbsolutePosition().clone();
    const current = child.getAbsolutePosition().subtract(origin).normalize(), wanted = goal.subtract(origin).normalize();
    const axis = Vector3.Cross(current, wanted), sine = axis.length();
    if (sine < 1e-5) return;
    rotateAround(from, axis.scale(1 / sine), Math.atan2(sine, Vector3.Dot(current, wanted)));
  };
  const reach = (upper: TransformNode, lower: TransformNode, hand: TransformNode, target: Vector3, pole: Vector3) => {
    refresh(hand);
    const shoulder = upper.getAbsolutePosition().clone(), elbowNow = lower.getAbsolutePosition(), wrist = hand.getAbsolutePosition();
    const l1 = Vector3.Distance(shoulder, elbowNow), l2 = Vector3.Distance(elbowNow, wrist);
    const toTarget = target.subtract(shoulder), dir = toTarget.normalizeToNew();
    const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(toTarget.length(), (l1 + l2) * 0.995));
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const side = pole.subtract(dir.scale(Vector3.Dot(pole, dir))).normalize();
    const elbow = shoulder.add(dir.scale(a)).add(side.scale(h));
    aimBone(upper, lower, elbow);
    aimBone(lower, hand, shoulder.add(dir.scale(d)));
  };

  // --- movimiento: al teléfono con la mano izquierda, tecleando con la derecha y mirando el monitor (se suma a Idle, después de la animación)
  const spec = { ...armPoseSpecs.phone, mainSide: mainSide as 1 | -1 };
  let seconds = 0;
  let armLengths: { upper: number; lower: number } | undefined;
  const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  scene.onBeforeAnimationsObservable.add(() => { for (const b of all) b.node.rotationQuaternion?.copyFrom(b.rest); });
  scene.onAfterAnimationsObservable.add(() => {
    seconds += scene.getEngine().getDeltaTime() / 1000;
    for (const b of all) if (b.node.rotationQuaternion) b.rest.copyFrom(b.node.rotationQuaternion);
    // Piernas: muslo al frente y rodilla doblada hasta que el pie queda en el piso; los pies un poco separados.
    for (const { node: n, part, side } of legs) {
      if (part === 'upperleg') { rotateAround(n, sideAxis, forward * thighFlex); rotateAround(n, frontAxis, (side ?? 0) * outward * -legSplay); }
      else rotateAround(n, sideAxis, -forward * kneeBend);
    }
    // Torso: un poco inclinado al frente y girado hacia el monitor.
    for (const { node: n } of spineBones) { rotateAround(n, sideAxis, spineLean / 2); rotateAround(n, up, spineYaw / 2); }
    // Brazo del teléfono: la pose de llamada de siempre.
    for (const { node: n, part, side = 0 } of arms) {
      if (side !== mainSide) continue;
      const angles = armAnglesFor(spec, side);
      if (part === 'upperarm') { rotateAround(n, sideAxis, forward * angles.flex); rotateAround(n, frontAxis, side * outward * angles.abduct); }
      else if (part === 'lowerarm') { rotateAround(n, sideAxis, forward * angles.bend); rotateAround(n, up, side * outward * -angles.turn); }
      else if (part === 'hand') { rotateAround(n, sideAxis, forward * angles.wflex); }
    }
    // Brazo libre: teclea. Va y viene un poco entre teclas y descansa de vez en cuando.
    if (typist.upper && typist.lower && typist.hand) {
      const busy = smooth01((Math.sin(seconds * 0.7) + 0.6) * 2);
      const target = keyboardSpot.add(new Vector3(0.06 * Math.sin(seconds * 1.3) * busy, 0.012 * Math.abs(Math.sin(seconds * 11)) * busy, 0.015 * Math.sin(seconds * 2.3) * busy));
      const pole = sideAxis.scale(-0.7).add(new Vector3(0, -1, 0)).add(frontAxis.scale(-0.4));
      reach(typist.upper, typist.lower, typist.hand, target, pole);
      const finger = bone('Fingers_R');
      if (finger) aimBone(typist.hand, finger, typist.hand.getAbsolutePosition().add(frontAxis.scale(0.08)).add(new Vector3(0, -0.035, 0)));
      // Palma hacia abajo: se gira la mano alrededor del antebrazo.
      refresh(typist.hand); rotateAround(typist.hand, typist.hand.getAbsolutePosition().subtract(typist.lower.getAbsolutePosition()).normalize(), typingRoll);
      for (const { node: n, part, side = 0 } of arms) {
        if (side === mainSide || !n.rotationQuaternion || (part !== 'fingers' && part !== 'thumb')) continue;
        const curl = (part === 'fingers' ? 0.3 : 0.15) + (part === 'fingers' ? 0.25 : 0.1) * Math.sin(seconds * 14 + (part === 'thumb' ? 1.7 : 0)) * busy;
        n.rotationQuaternion = n.rotationQuaternion.multiply(Quaternion.RotationAxis(curlAxis, curl * side));
      }
    }
    // Cabeza: mira el monitor de reojo, baja un poco la vista al teclear y de vez en cuando voltea hacia quien mira.
    const glance = smooth01((Math.sin(seconds * 0.45) - 0.8) * 8);
    const pitch = lookPitch + 0.03 * Math.sin(seconds * 1.1) - 0.08 * glance, yaw = lookYaw * (1 - glance * 0.85) + 0.03 * Math.sin(seconds * 0.9), roll = spec.head ? spec.head.roll * -mainSide * 0.6 : 0;
    for (const { node: n, part } of headBones) {
      const share = part === 'head' ? 0.65 : 0.35;
      rotateAround(n, sideAxis, pitch * share); rotateAround(n, up, yaw * share); rotateAround(n, frontAxis, roll * share);
    }
    for (const n of hiddenHand) n.scaling.setAll(0.02);
    // El auricular se pega a la oreja: su orientación sale de la cabeza (oído arriba, cara hacia la cabeza) y la muñeca va a donde hace falta.
    if (headBone && mainUpper && mainLower && handBone) {
      refresh(headBone);
      // Los ejes de la cabeza salen del cuerpo girado lo que gira el cuello (no de los ejes propios del hueso).
      const turnHead = Quaternion.RotationAxis(up, yaw + spineYaw);
      const rotated = (v: Vector3) => v.clone().rotateByQuaternionToRef(turnHead, new Vector3()).normalize();
      const outwardAxis = rotated(sideAxis.scale(mainSide)), upAxis = up.clone(), frontOfHead = rotated(frontAxis);
      const earSpot = headBone.getAbsolutePosition().add(upAxis.scale(earUp)).add(outwardAxis.scale(earOut));
      const zAxis = outwardAxis.scale(-1);
      const xAxis = upAxis.add(frontOfHead.scale(-earTilt)).normalize();
      xAxis.subtractInPlace(zAxis.scale(Vector3.Dot(xAxis, zAxis))).normalize();
      const yAxis = Vector3.Cross(zAxis, xAxis).normalize();
      const polePhone = sideAxis.scale(mainSide * 0.6).add(new Vector3(0, -0.8, 0)).add(frontAxis.scale(0.3));
      // El auricular puede girar alrededor de su cara (hacia la cabeza): se elige el giro con el que el antebrazo llega derecho a la muñeca modelada.
      refresh(handBone);
      const shoulder = mainUpper.getAbsolutePosition().clone();
      armLengths ??= { upper: Vector3.Distance(mainUpper.getAbsolutePosition(), mainLower.getAbsolutePosition()), lower: Vector3.Distance(mainLower.getAbsolutePosition(), handBone.getAbsolutePosition()) };
      const { upper: l1, lower: l2 } = armLengths;
      let best = { score: Infinity, quaternion: Quaternion.Identity(), wrist: shoulder };
      for (let k = -14; k <= 14; k++) {
        const turn = Quaternion.RotationAxis(zAxis, k * 0.1);
        const x = xAxis.clone().rotateByQuaternionToRef(turn, new Vector3()), y = yAxis.clone().rotateByQuaternionToRef(turn, new Vector3());
        const m = Matrix.Identity(); Matrix.FromXYZAxesToRef(x, y, zAxis, m);
        const q = Quaternion.FromRotationMatrix(m);
        const w = earSpot.subtract(handsetEar.subtract(handsetWrist).rotateByQuaternionToRef(q, new Vector3()));
        const toWrist = w.subtract(shoulder), reachLength = toWrist.length();
        const d = Math.min(reachLength, (l1 + l2) * 0.995), dir = toWrist.normalize();
        const a1 = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a1 * a1));
        const side = polePhone.subtract(dir.scale(Vector3.Dot(polePhone, dir))).normalize();
        const elbow = shoulder.add(dir.scale(a1)).add(side.scale(h));
        const forearm = shoulder.add(dir.scale(d)).subtract(elbow).normalize();
        const score = 0.3 * Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(forearm, y)))) + Math.max(0, reachLength - (l1 + l2) * 0.995) * 60 + Math.abs(k) * 0.15;
        if (score < best.score) best = { score, quaternion: q, wrist: w };
      }
      const quaternion = best.quaternion, wristWanted = best.wrist;
      reach(mainUpper, mainLower, handBone, wristWanted, polePhone);
      refresh(handBone);
      const wrist = handBone.getAbsolutePosition().clone();
      handset.rotationQuaternion = quaternion;
      handset.position.copyFrom(wrist.subtract(handsetWrist.clone().rotateByQuaternionToRef(quaternion, new Vector3())));
      handset.computeWorldMatrix(true);
      const forearmDir = wrist.subtract(mainLower.getAbsolutePosition()).normalize(), stubEnd = wrist.subtract(forearmDir.scale(0.07));
      wristStub.position.copyFrom(wrist.add(stubEnd).scale(0.5)); wristStub.scaling.set(1, Vector3.Distance(wrist, stubEnd), 1);
      const stubAxis = Vector3.Cross(new Vector3(0, 1, 0), forearmDir.scale(-1)), stubSine = stubAxis.length();
      wristStub.rotationQuaternion = stubSine < 1e-5 ? Quaternion.Identity() : Quaternion.RotationAxis(stubAxis.scale(1 / stubSine), Math.atan2(stubSine, -forearmDir.y));
      const mouth = Vector3.TransformCoordinates(handsetMouth, handset.getWorldMatrix());
      cord = CreateTube('home-cord', { path: cordPath(cableStart, mouth, seconds), radius: 0.0035, instance: cord }, scene);
    }
  });

  // --- cajones: cada uno se desliza hacia la cámara (+z) al señalarlo
  const drawers = Array.from({ length: drawerCount }, (_, i) => { const n = node(`Cajon_${i + 1}`); return { node: n, baseZ: n.position.z, open: 0 }; });
  let target: number | null = null;
  let godinVisible = true;
  let frameCallback: ((spots: DrawerSpot[]) => void) | null = null;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.onBeforeRenderObservable.add(() => {
    root.setEnabled(godinVisible); handset.setEnabled(godinVisible); wristStub.isVisible = godinVisible; cord.isVisible = godinVisible;
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    drawers.forEach((d, i) => {
      const goal = target === i ? 1 : 0;
      d.open = reduceMotion ? goal : d.open + (goal - d.open) * Math.min(1, dt * 10);
      d.node.position.z = d.baseZ + openDistance * d.open;
    });
  });
  const spots = (): DrawerSpot[] => {
    const width = host.clientWidth, height = host.clientHeight, view = scene.getTransformMatrix(), viewport = camera.viewport.toGlobal(width, height);
    camera.getViewMatrix(true);
    return drawers.map((d) => {
      d.node.computeWorldMatrix(true);
      // La placa del letrero: 1.2 m de ancho, un poco arriba del centro del frente.
      const centre = Vector3.TransformCoordinates(new Vector3(0, 0.055, 0.04), d.node.getWorldMatrix());
      const left = Vector3.TransformCoordinates(new Vector3(-0.6, 0.055, 0.04), d.node.getWorldMatrix()), right = Vector3.TransformCoordinates(new Vector3(0.6, 0.055, 0.04), d.node.getWorldMatrix());
      const c = Vector3.Project(centre, Matrix.Identity(), view, viewport), l = Vector3.Project(left, Matrix.Identity(), view, viewport), r = Vector3.Project(right, Matrix.Identity(), view, viewport);
      const w = Math.abs(r.x - l.x);
      return { x: c.x, y: c.y, width: w, height: w * 0.2 };
    });
  };
  scene.onAfterRenderObservable.add(() => frameCallback?.(spots()));
  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(host);
  runCappedRenderLoop(engine, () => scene.render());
  return {
    scene,
    setOpen(index) { target = index; },
    setGodinVisible(visible) { godinVisible = visible; },
    onFrame(callback) { frameCallback = callback; },
    dispose() {
      resize.disconnect(); engine.stopRenderLoop(); frameCallback = null;
      for (const m of materials) m.dispose();
      scene.dispose(); engine.dispose(); canvas.remove();
    },
  };
}
