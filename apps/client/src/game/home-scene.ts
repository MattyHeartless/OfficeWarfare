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
import { AvatarAnimationLayer } from './avatar-animation-layer';
import { weaponResourceUrls } from '../assets/weapon-resources';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';

/**
 * Pantalla inicial: un rincón de oficina fijo. Tu godín está sentado al escritorio hablando por teléfono (de cable) y el menú son
 * los cajones del anaquel de la derecha. Al iniciar partida suelta el teléfono, corre a la zona de la derecha (salas) y apunta. El cuarto se modela en Blender (`art/scripts/inicio_build.py`); la postura sentada y la llamada
 * se hacen por código sobre los huesos del personaje, igual que las poses de «Corre por tu nómina».
 */
export const drawerCount = 5;
/** Los colores vivos del tablero de salas, en el orden de los cajones: partida, godín, tesorería, configuraciones y salir. */
const drawerColors = ['#ffbe2e', '#3fa9e8', '#a9c928', '#ee5b48', '#f7862a'] as const;
/** Centro de la zona de salas (el mismo `ZX` del script de Blender). */
const roomsX = 11;
/** Las dos tomas de la cámara: el escritorio y la zona de salas. */
const views = {
  desk: { position: new Vector3(0.3, 1.55, 7.6), target: new Vector3(0.3, 1.2, -1.2), fov: 42 },
  rooms: { position: new Vector3(roomsX, 1.4, 4.9), target: new Vector3(roomsX, 1.05, -1.2), fov: 50 },
};
/** Dónde se planta con el arma, hacia dónde mira y por dónde corre hasta ahí (por detrás del anaquel). */
const warSpot = new Vector3(roomsX - 1.4, 0, 0.3), warYaw = 0.95;
/** Aviones de papel en el aire: tamaño del óvalo (ancho y fondo, en metros), vueltas (radianes por segundo; el signo es el sentido) y por dónde empiezan. */
const planeFlights = [
  { name: 'Avion_3', radius: 0.8, depth: 0.6, turn: 0.85, phase: 0 },
  { name: 'Sala_avion_0', radius: 1.3, depth: 0.8, turn: -0.7, phase: 2 },
  { name: 'Sala_avion_1', radius: 1.6, depth: 0.9, turn: 0.6, phase: 4 },
];
/**
 * Los enemigos invisibles de la sala, en orden: hacia dónde voltea (respecto a `warYaw`), cuánto sube el cañón,
 * cuánto se agacha y cuántos segundos les apunta. Al terminar la lista vuelve a empezar.
 */
const warTargets = [
  { yaw: 0, lift: 0, crouch: 0, seconds: 1.4 },
  { yaw: -0.85, lift: 0, crouch: 0, seconds: 1.1 },
  { yaw: 0.55, lift: 0.42, crouch: 0, seconds: 1.2 },
  { yaw: -0.35, lift: -0.12, crouch: 1, seconds: 1.5 },
  { yaw: -1.55, lift: 0.08, crouch: 0, seconds: 1 },
  { yaw: 0.25, lift: 0, crouch: 0, seconds: 0.8 },
];
const warLoop = warTargets.reduce((total, target) => total + target.seconds, 0);
function warTarget(time: number) {
  let left = time % warLoop;
  return warTargets.find((target) => (left -= target.seconds) < 0) ?? warTargets[0]!;
}
const runWaypoints: readonly (readonly [number, number])[] = [[-0.5, -2.2], [4.2, -2.2], [roomsX - 3, -1]];
const standSeconds = 0.35, runSpeed = 9, panSeconds = 1.15, panBackSeconds = 0.7;
/** Regreso sin guerra: el suspiro antes de irse, el paso arrastrado, sentarse y volver a tomar el auricular. */
const sighSeconds = 0.7, walkSpeed = 7.5, sitSeconds = 0.45, pickupSeconds = 0.75;
/** En qué parte de la recogida la mano ya alcanzó el auricular. */
const grabAt = 0.42;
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
  /** El godín suelta el teléfono, corre a la zona de salas y apunta. `instant` lo deja ya ahí. `arrived` se llama al terminar. */
  goToRooms(instant: boolean, arrived: () => void): void;
  /** El godín regresa cabizbajo a su escritorio, se sienta y vuelve a tomar el teléfono; la cámara lo acompaña. */
  goHome(): void;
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
  const camera = new FreeCamera('home-camera', views.desk.position.clone(), scene);
  camera.setTarget(views.desk.target.clone()); camera.minZ = 0.1; camera.maxZ = 60;
  // El ancho que se ve es fijo (cabe el escritorio y el anaquel); si la ventana es más angosta, se ve más alto en vez de recortar los lados.
  camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED; camera.fov = views.desk.fov * Math.PI / 180;
  const fill = new HemisphericLight('home-fill', new Vector3(0, 1, 0.3), scene); fill.intensity = 0.95; fill.diffuse = new Color3(1, 0.97, 0.9); fill.groundColor = new Color3(0.55, 0.55, 0.6);
  const key = new DirectionalLight('home-key', new Vector3(0.3, -0.8, -0.6), scene); key.intensity = 0.9; key.diffuse = new Color3(1, 0.96, 0.88);
  registerBuiltInLoaders();
  const [room, container, weaponContainer] = await Promise.all([
    LoadAssetContainerAsync(roomUrl, scene, { pluginExtension: '.glb' }),
    LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } }),
    LoadAssetContainerAsync(weaponResourceUrls['ow-engrapadora'], scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } }),
  ]);
  room.addAllToScene();
  for (const mesh of room.meshes) mesh.isPickable = false;
  // Los frentes de los cajones van sin el filtro de cámara de la escena, que apaga los colores; conservan luz y sombra.
  const vivid = new ImageProcessingConfiguration();
  drawerColors.forEach((color, i) => {
    const material = scene.getMeshByName(`Cajon_${i + 1}_frente`)?.material as PBRMaterial | null | undefined;
    if (!material) return;
    material.albedoColor = Color3.FromHexString(color).toLinearSpace();
    material.metallic = 0; material.roughness = 0.55;
    material.imageProcessingConfiguration = vivid;
  });
  // El agua y las llaves de los garrafones, igual: con su color tal cual.
  for (const material of scene.materials) if (/^Inicio_(agua_garrafon|garrafon_|llave_)/.test(material.name)) (material as PBRMaterial).imageProcessingConfiguration = vivid;
  const node = (name: string) => { const found = scene.getTransformNodeByName(name); if (!found) throw new Error(`Falta ${name} en la escena inicial.`); return found; };

  // --- personaje sentado
  const root = new TransformNode('home-godin', scene);
  root.position.set(seat.x, -sitDrop, seat.z); root.rotation.y = seatYaw;
  const model = container.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true });
  for (const n of model.rootNodes) n.parent = root;
  const materials = dressCharacter(root, look, 'home');
  // Piernas y torso se animan por separado para correr apuntando.
  const upperPattern = /^(Spine|Chest|Neck|Head|Shoulder|UpperArm|Elbow|LowerArm|Hand|Fingers|Thumb)/;
  const lowerClips: AnimationGroup[] = [], upperClips: AnimationGroup[] = [];
  for (const source of model.animationGroups) {
    const lower = new AnimationGroup(source.name, scene), upper = new AnimationGroup(source.name, scene);
    for (const targeted of source.targetedAnimations) (upperPattern.test(targeted.target.name) ? upper : lower).addTargetedAnimation(targeted.animation, targeted.target);
    lowerClips.push(lower); upperClips.push(upper);
  }
  const lowerLayer = new AvatarAnimationLayer(lowerClips), upperLayer = new AvatarAnimationLayer(upperClips);
  // La engrapadora sigue a la mano derecha, pero apunta hacia donde mira el godín; solo se ve cuando corre y apunta.
  const grip = model.rootNodes.flatMap((n) => n.getDescendants()).filter((n): n is TransformNode => n instanceof TransformNode && n.name === 'Arma').at(-1);
  const weapon = new TransformNode('home-weapon', scene);
  const weaponNodes = weaponContainer.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true }).rootNodes;
  for (const n of weaponNodes) {
    n.parent = weapon;
    if (n instanceof TransformNode) { n.rotationQuaternion = Quaternion.Identity(); n.scaling.setAll(1); }
  }
  // Hacia dónde apunta el cañón en los ejes del arma, para poder girarla hacia el frente.
  const muzzle = weaponNodes.flatMap((n) => n.getDescendants()).find((n): n is TransformNode => n instanceof TransformNode && n.name === 'Muzzle');
  weapon.computeWorldMatrix(true);
  for (const n of weapon.getDescendants()) n.computeWorldMatrix(true); // vienen de padres a hijos
  const barrel = muzzle?.getAbsolutePosition().clone() ?? new Vector3(0, 0, 1);
  const barrelYaw = Math.atan2(barrel.x, barrel.z);
  weapon.scaling.setAll(1.9);
  weapon.setEnabled(false);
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
      const point = base.add(side.scale(Math.cos(turn) * r)).add(lift.scale(Math.sin(turn) * r));
      point.y = Math.max(0.015, point.y);
      path.push(point);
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
  // --- fases: sentado al teléfono, levantarse soltando el auricular, correr y plantarse con el arma
  let phase: 'desk' | 'stand' | 'run' | 'war' | 'sigh' | 'walk' | 'sit' | 'pickup' = 'desk', phaseSeconds = 0, travelled = 0, pan = 0, panGoal = 0;
  let arrivedCallback: (() => void) | null = null;
  let flying: { velocity: Vector3 } | null = null;
  /** Dónde quedó tirado el auricular, para recogerlo de ahí. */
  let lying = { position: Vector3.Zero(), quaternion: Quaternion.Identity() };
  const showHandParts = (on: boolean) => { for (const m of handParts) m.setEnabled(on); wristStub.setEnabled(on); };
  // Cuánto sube el cañón y cuánto va agachado en este momento (se mueven suave hacia el enemigo de turno).
  let aimLift = 0, aimCrouch = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Los aviones de papel que van en el aire planean en óvalos alrededor de donde los dejó el modelo.
  const planes = planeFlights.map((flight) => {
    const mesh = scene.getNodeByName(flight.name) as TransformNode | null;
    if (!mesh) throw new Error(`Falta ${flight.name} en la escena inicial.`);
    mesh.scaling.setAll(1.6);
    return { ...flight, mesh, center: mesh.position.clone() };
  });
  let flightSeconds = 0;
  scene.onBeforeRenderObservable.add(() => {
    if (!still) flightSeconds += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    for (const { mesh, center, radius, depth, turn, phase } of planes) {
      const angle = phase + flightSeconds * turn, way = Math.sign(turn);
      mesh.position.set(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle * 2) * 0.12, center.z + Math.sin(angle) * depth);
      // La nariz (hacia -Z en el modelo) va por donde avanza; se ladea hacia dentro de la vuelta.
      const dx = -Math.sin(angle) * radius * way, dz = Math.cos(angle) * depth * way, rise = Math.cos(angle * 2) * 0.24 * way;
      mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(Math.atan2(-dx, -dz), Math.atan2(rise, Math.hypot(dx, dz)), 0.35 * way);
    }
  });
  const holding = () => phase === 'desk' || (phase === 'pickup' && phaseSeconds >= pickupSeconds * grabAt);
  const path = [new Vector3(seat.x, 0, seat.z), ...runWaypoints.map(([x, z]) => new Vector3(x, 0, z)), warSpot];
  const pathLength = path.slice(1).reduce((sum, point, i) => sum + Vector3.Distance(path[i]!, point), 0);
  const handParts = scene.meshes.filter((m) => m.name.startsWith('Mano_') && !m.name.startsWith('Mano_muneca'));
  const turnTo = (goal: number, amount: number) => { root.rotation.y += Math.atan2(Math.sin(goal - root.rotation.y), Math.cos(goal - root.rotation.y)) * Math.min(1, amount); };
  /** Suelta el auricular: sale volando desde la mano y cae en el escritorio o en el piso. */
  const throwPhone = () => {
    flying = { velocity: new Vector3(0.7, 1.7, 1.5) };
    showHandParts(false);
  };
  const flyPhone = (dt: number) => {
    if (!flying || !handset.rotationQuaternion) return;
    flying.velocity.y -= 9.8 * dt;
    handset.position.addInPlace(flying.velocity.scale(dt));
    handset.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0.3, 0.4).normalize(), 9 * dt).multiply(handset.rotationQuaternion);
    const overDesk = handset.position.x > -2.2 && handset.position.x < 0.1 && handset.position.z > -1.0 && handset.position.z < -0.1;
    const floor = overDesk ? 0.79 : 0.035;
    if (flying.velocity.y < 0 && handset.position.y <= floor) {
      handset.position.y = floor;
      handset.rotationQuaternion = Quaternion.RotationAxis(up, 0.7).multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), -Math.PI / 2));
      flying = null;
    }
  };
  const resetDesk = () => {
    phase = 'desk'; phaseSeconds = 0; travelled = 0; flying = null; arrivedCallback = null;
    root.position.set(seat.x, -sitDrop, seat.z); root.rotation.y = seatYaw;
    showHandParts(true); weapon.setEnabled(false);
  };
  /** Tramo del camino (escritorio → salas) donde cae una distancia recorrida. */
  const along = (distance: number) => {
    let left = distance, i = 1;
    while (i < path.length - 1 && left > Vector3.Distance(path[i - 1]!, path[i]!)) { left -= Vector3.Distance(path[i - 1]!, path[i]!); i++; }
    const from = path[i - 1]!, to = path[i]!;
    return { from, to, step: Math.min(1, left / Math.max(0.001, Vector3.Distance(from, to))) };
  };
  /** Mueve al godín y la cámara según la fase. */
  const advance = (dt: number) => {
    phaseSeconds += dt;
    if (phase === 'stand' && phaseSeconds >= standSeconds) { phase = 'run'; phaseSeconds = 0; weapon.setEnabled(true); }
    if (phase === 'stand') root.position.y = -sitDrop * (1 - smooth01(phaseSeconds / standSeconds));
    if (phase === 'sigh' && phaseSeconds >= sighSeconds) { phase = 'walk'; phaseSeconds = 0; }
    if (phase === 'sit' && phaseSeconds >= sitSeconds) {
      phase = 'pickup'; phaseSeconds = 0;
      lying = { position: handset.position.clone(), quaternion: (handset.rotationQuaternion ?? Quaternion.Identity()).clone() };
    }
    if (phase === 'pickup' && phaseSeconds >= pickupSeconds) { phase = 'desk'; phaseSeconds = 0; }
    if (phase === 'sigh') root.position.y += (0 - root.position.y) * Math.min(1, dt * 8);
    if (phase === 'walk') {
      travelled = Math.max(0, travelled - walkSpeed * dt);
      const { from, to, step } = along(travelled);
      root.position.copyFrom(from.add(to.subtract(from).scale(step)));
      turnTo(Math.atan2(from.x - to.x, from.z - to.z), dt * 14);
      if (travelled <= 0) { phase = 'sit'; phaseSeconds = 0; }
    }
    if (phase === 'sit') {
      const p = smooth01(phaseSeconds / sitSeconds);
      root.position.set(seat.x, -sitDrop * p, seat.z); turnTo(seatYaw, dt * 10);
      if (p > 0.4) weapon.setEnabled(false);
    }
    if (phase === 'pickup') { root.position.set(seat.x, -sitDrop, seat.z); root.rotation.y = seatYaw; }
    if (phase === 'run') {
      travelled = Math.min(pathLength, travelled + runSpeed * Math.min(1, 0.35 + phaseSeconds * 2) * dt);
      const { from, to, step } = along(travelled);
      root.position.copyFrom(from.add(to.subtract(from).scale(step)));
      turnTo(Math.atan2(to.x - from.x, to.z - from.z), dt * 14);
      if (phaseSeconds > 0.15) panGoal = 1;
      if (travelled >= pathLength - 0.001) { phase = 'war'; phaseSeconds = 0; }
    }
    if (phase === 'war') {
      const settle = smooth01(phaseSeconds / 0.35);
      // Apunta a un enemigo y luego a otro; con «reducir movimiento» se queda mirando al frente.
      const target = still ? warTargets[0]! : warTarget(phaseSeconds), ease = Math.min(1, dt * 10);
      aimLift += (target.lift - aimLift) * ease; aimCrouch += (target.crouch - aimCrouch) * ease;
      root.position.set(warSpot.x, -0.11 * settle - 0.09 * aimCrouch + 0.008 * Math.sin(seconds * 2.2) * settle, warSpot.z);
      turnTo(warYaw + target.yaw, dt * 9);
    } else { aimLift = 0; aimCrouch = 0; }
    lowerLayer.update(phase === 'run' ? 'Correr' : phase === 'walk' ? 'Caminar' : 'Idle', phase === 'run' ? runSpeed / 4 : phase === 'walk' ? walkSpeed / 3 : 1, dt);
    upperLayer.update('Idle', 1, dt);
    // Cámara: se desliza entre las dos tomas.
    // De regreso, la cámara va al paso del godín.
    if (phase === 'walk' || phase === 'sit') pan = Math.min(pan, travelled / pathLength);
    else if (phase !== 'sigh') pan = panGoal > pan ? Math.min(panGoal, pan + dt / panSeconds) : Math.max(panGoal, pan - dt / panBackSeconds);
    const t = smooth01(pan);
    camera.position.copyFrom(Vector3.Lerp(views.desk.position, views.rooms.position, t));
    camera.setTarget(Vector3.Lerp(views.desk.target, views.rooms.target, t));
    camera.fov = (views.desk.fov + (views.rooms.fov - views.desk.fov) * t) * Math.PI / 180;
    if (phase === 'war' && pan >= 0.96 && arrivedCallback) { const done = arrivedCallback; arrivedCallback = null; done(); }
  };

  /** Los dos brazos sostienen la engrapadora a la altura del pecho, apuntando al frente. */
  const chest = bone('Chest');
  const aimWeapon = (side: Vector3, front: Vector3) => {
    if (!chest || !typist.upper || !typist.lower || !typist.hand || !mainUpper || !mainLower || !handBone) return;
    refresh(chest);
    const center = chest.getAbsolutePosition().clone();
    const rise = Math.tan(aimLift);
    const at = (ahead: number, left: number, height: number) => center.add(front.scale(ahead)).add(side.scale(left)).add(new Vector3(0, height + ahead * rise, 0));
    reach(typist.upper, typist.lower, typist.hand, at(0.27, -0.11, -0.1), side.scale(-1).add(new Vector3(0, -0.8, 0)));
    reach(mainUpper, mainLower, handBone, at(0.37, -0.07, -0.13), side.add(new Vector3(0, -0.9, 0)));
    for (const [lower, hand, finger] of [[typist.lower, typist.hand, bone('Fingers_R')], [mainLower, handBone, bone('Fingers_L')]] as const) {
      if (finger) aimBone(hand, finger, hand.getAbsolutePosition().add(front.scale(0.1)).add(new Vector3(0, 0.1 * rise, 0)).add(hand.getAbsolutePosition().subtract(lower.getAbsolutePosition()).scale(0.1)));
    }
    if (grip) { refresh(grip); weapon.position.copyFrom(grip.getAbsolutePosition()); }
    weapon.rotationQuaternion = Quaternion.RotationAxis(side, -aimLift).multiply(Quaternion.RotationAxis(up, Math.atan2(front.x, front.z) - barrelYaw));
  };

  /** Une la base del teléfono con la bocina del auricular, esté donde esté. */
  const drawCord = () => {
    handset.computeWorldMatrix(true);
    const mouth = Vector3.TransformCoordinates(handsetMouth, handset.getWorldMatrix());
    cord = CreateTube('home-cord', { path: cordPath(cableStart, mouth, seconds), radius: 0.0035, instance: cord }, scene);
  };
  /** Postura de decepción: espalda vencida, cabeza gacha que niega, brazos colgando y la engrapadora arrastrando hacia el piso. */
  const slump = (amount: number, side: Vector3, front: Vector3) => {
    for (const { node: n } of spineBones) rotateAround(n, side, 0.27 * amount);
    // Niega con la cabeza al suspirar; caminando, apenas.
    const shake = phase === 'sigh' ? 0.4 * Math.sin(phaseSeconds * 11) : 0.12 * Math.sin(seconds * 2.4);
    for (const { node: n, part } of headBones) {
      const share = part === 'head' ? 0.65 : 0.35;
      rotateAround(n, up, shake * share * amount); rotateAround(n, side, 0.7 * share * amount);
    }
    // Los brazos cuelgan a plomo aunque la espalda se venza.
    for (const { node: n, part } of arms) if (part === 'upperarm') rotateAround(n, side, -0.5 * amount);
    if (grip) { refresh(grip); weapon.position.copyFrom(grip.getAbsolutePosition()); }
    weapon.rotationQuaternion = Quaternion.RotationAxis(side, 1.35 * amount).multiply(Quaternion.RotationAxis(up, Math.atan2(front.x, front.z) - barrelYaw));
  };

  scene.onBeforeAnimationsObservable.add(() => { for (const b of all) b.node.rotationQuaternion?.copyFrom(b.rest); });
  scene.onAfterAnimationsObservable.add(() => {
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    seconds += dt;
    for (const b of all) if (b.node.rotationQuaternion) b.rest.copyFrom(b.node.rotationQuaternion);
    // Cuánto queda de la postura sentada (1 sentado, 0 de pie).
    const sitting = phase === 'desk' || phase === 'pickup' ? 1 : phase === 'stand' ? 1 - smooth01(phaseSeconds / standSeconds) : phase === 'sit' ? smooth01(phaseSeconds / sitSeconds) : 0;
    // Cuánto pesa la tristeza: cae de golpe al saber que no habrá guerra y se le pasa al sentarse.
    const sad = phase === 'sigh' ? smooth01(phaseSeconds / 0.45) : phase === 'walk' ? 1 : phase === 'sit' ? 1 - smooth01(phaseSeconds / sitSeconds) : 0;
    // Al recoger el teléfono, la postura de oficina entra poco a poco.
    const settle = phase === 'pickup' ? smooth01(phaseSeconds / pickupSeconds) : 1;
    const stance = phase === 'war' ? smooth01(phaseSeconds / 0.35) : 0;
    const bodySide = new Vector3(Math.cos(root.rotation.y), 0, -Math.sin(root.rotation.y)), bodyFront = new Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
    for (const n of hiddenHand) n.scaling.setAll(holding() ? 0.02 : 1);
    // Piernas: sentado, muslo al frente y rodilla doblada; al apuntar, una pierna adelante y otra atrás.
    for (const { node: n, part, side = 0 } of legs) {
      if (part === 'upperleg') { rotateAround(n, bodySide, forward * (thighFlex * sitting + (side > 0 ? 0.5 : -0.3) * stance + 0.5 * aimCrouch)); rotateAround(n, bodyFront, side * outward * -(legSplay * sitting + 0.17 * stance)); }
      else rotateAround(n, bodySide, -forward * (kneeBend * sitting + (side > 0 ? 0.6 : 0.3) * stance + 0.9 * aimCrouch));
    }
    if (phase !== 'desk' && phase !== 'pickup') {
      if (phase === 'run' || phase === 'war') aimWeapon(bodySide, bodyFront);
      else if (sad > 0) slump(sad, bodySide, bodyFront);
      if (phase === 'stand') {
        for (const { node: n } of spineBones) { rotateAround(n, sideAxis, spineLean / 2 * sitting); rotateAround(n, up, spineYaw / 2 * sitting); }
        // El manotazo con el que avienta el auricular.
        const swing = Math.sin(Math.PI * Math.min(1, phaseSeconds / standSeconds));
        if (mainUpper) { rotateAround(mainUpper, sideAxis, forward * 1.7 * swing); rotateAround(mainUpper, frontAxis, mainSide * outward * 0.5 * swing); }
      }
      flyPhone(dt);
      drawCord();
      return;
    }
    // Torso: un poco inclinado al frente y girado hacia el monitor.
    for (const { node: n } of spineBones) { rotateAround(n, sideAxis, spineLean / 2 * settle); rotateAround(n, up, spineYaw / 2 * settle); }
    // Brazo del teléfono: la pose de llamada de siempre.
    for (const { node: n, part, side = 0 } of arms) {
      if (side !== mainSide || phase === 'pickup') continue;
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
      refresh(typist.hand);
      reach(typist.upper, typist.lower, typist.hand, Vector3.Lerp(typist.hand.getAbsolutePosition().clone(), target, settle), pole);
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
    const pitch = (lookPitch + 0.03 * Math.sin(seconds * 1.1) - 0.08 * glance) * settle, yaw = (lookYaw * (1 - glance * 0.85) + 0.03 * Math.sin(seconds * 0.9)) * settle, roll = spec.head ? spec.head.roll * -mainSide * 0.6 * settle : 0;
    for (const { node: n, part } of headBones) {
      const share = part === 'head' ? 0.65 : 0.35;
      rotateAround(n, sideAxis, pitch * share); rotateAround(n, up, yaw * share); rotateAround(n, frontAxis, roll * share);
    }
    // El auricular se pega a la oreja: su orientación sale de la cabeza (oído arriba, cara hacia la cabeza) y la muñeca va a donde hace falta.
    if (headBone && mainUpper && mainLower && handBone) {
      refresh(headBone);
      // Los ejes de la cabeza salen del cuerpo girado lo que gira el cuello (no de los ejes propios del hueso).
      const turnHead = Quaternion.RotationAxis(up, yaw + spineYaw * settle);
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
      let quaternion = best.quaternion, wristWanted = best.wrist;
      if (phase === 'pickup') {
        // Primero la mano baja hasta el auricular tirado; luego lo sube a la oreja.
        const p = phaseSeconds / pickupSeconds;
        const grabWrist = lying.position.add(handsetWrist.clone().rotateByQuaternionToRef(lying.quaternion, new Vector3()));
        if (p < grabAt) {
          refresh(handBone);
          reach(mainUpper, mainLower, handBone, Vector3.Lerp(handBone.getAbsolutePosition().clone(), grabWrist, smooth01(p / grabAt)), polePhone);
          drawCord();
          return;
        }
        const lift = smooth01((p - grabAt) / (1 - grabAt));
        wristWanted = Vector3.Lerp(grabWrist, wristWanted, lift); quaternion = Quaternion.Slerp(lying.quaternion, quaternion, lift);
        showHandParts(true);
      }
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
      drawCord();
    }
  });

  // --- cajones: cada uno se desliza hacia la cámara (+z) al señalarlo
  const drawers = Array.from({ length: drawerCount }, (_, i) => { const n = node(`Cajon_${i + 1}`); return { node: n, baseZ: n.position.z, open: 0 }; });
  let target: number | null = null;
  let godinVisible = true;
  let frameCallback: ((spots: DrawerSpot[]) => void) | null = null;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.onBeforeRenderObservable.add(() => {
    advance(Math.min(0.1, scene.getEngine().getDeltaTime() / 1000));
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
    goToRooms(instant, arrived) {
      arrivedCallback = arrived;
      if (phase === 'stand' || phase === 'run' || phase === 'war') return;
      target = null;
      if (instant || reduceMotion) {
        phase = 'war'; phaseSeconds = 1; travelled = pathLength; pan = 1; panGoal = 1; weapon.setEnabled(true);
        showHandParts(false); root.rotation.y = warYaw;
        handset.position.set(-0.6, 0.79, -0.55); handset.rotationQuaternion = Quaternion.RotationAxis(up, 0.7).multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), -Math.PI / 2));
      } else if (phase === 'sigh' || phase === 'walk') {
        // Cambió de opinión a medio regreso: se anima y vuelve corriendo.
        phase = 'run'; phaseSeconds = 0; weapon.setEnabled(true);
      } else {
        if (holding()) throwPhone(); else showHandParts(false);
        phase = 'stand'; phaseSeconds = 0; travelled = 0; weapon.setEnabled(false);
      }
    },
    goHome() {
      arrivedCallback = null;
      if (phase === 'desk') return;
      panGoal = 0;
      if (reduceMotion) { resetDesk(); pan = 0; return; }
      if (phase !== 'sigh' && phase !== 'walk' && phase !== 'sit' && phase !== 'pickup') { phase = 'sigh'; phaseSeconds = 0; }
    },
    setGodinVisible(visible) { godinVisible = visible; },
    onFrame(callback) { frameCallback = callback; },
    dispose() {
      resize.disconnect(); engine.stopRenderLoop(); frameCallback = null;
      for (const m of materials) m.dispose();
      scene.dispose(); engine.dispose(); canvas.remove();
    },
  };
}
