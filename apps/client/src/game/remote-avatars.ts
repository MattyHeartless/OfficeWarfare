import { waterConfig } from '@office/game-config';
import type { WaterVolume } from '@office/game-config/maps';
import { waterSurface } from '@office/simulation';
import { weaponCategory } from '@office/game-config';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import type { AssetContainer, InstantiatedEntries } from '@babylonjs/core/assetContainer';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { Scene } from '@babylonjs/core/scene';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { ArenaPlayer } from '@office/protocol';
import { defaultCharacterLook } from '@office/game-config/characters';
import { dressCharacter } from './dress-character';
import { Quaternion, Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Observer } from '@babylonjs/core/Misc/observable';
import { AvatarAnimationLayer } from './avatar-animation-layer';
import { armAnglesFor, armPoseFor, armPoseSpecs, type ArmPose } from './arm-poses';
import { weaponResourceUrls } from '../assets/weapon-resources';
import { weaponSlots } from '@office/game-config';
import { weaponAssets } from '@office/game-config/weapon-assets';
import type { Ejections } from './ejections';
import { teclasVolando } from './teclasVolando.js';
import { batchRigidParts } from './rigid-batch';
import type { WeaponAssetId } from '@office/game-config/weapon-assets';
import phoneUrl from '../../../../assets/optimized/effects/celular/celular.glb?url';
import modelUrl from '../../../../assets/optimized/characters/office-worker/office-worker.glb?url';

interface Avatar {
  root: TransformNode;
  label: ReturnType<typeof MeshBuilder.CreatePlane>;
  model: InstantiatedEntries;
  labelMaterial: StandardMaterial;
  texture: DynamicTexture;
  materials: PBRMaterial[];
  text: string;
  lower: AvatarAnimationLayer;
  upper: AvatarAnimationLayer;
  weapon: InstantiatedEntries;
  weaponClip: AnimationGroup | null;
  hammer: TransformNode | null;
  vest: TransformNode[];
  alive: boolean;
  /** Con muchos jugadores: lejos de la cámara no se dibuja ni se anima. */
  far?: boolean;
  /** Empujón (por código, sobre los huesos): cuándo empezó y terminó el de quien empuja y el tropiezo de quien lo recibe. */
  shoveStart: number; shoveUntil: number; staggerStart: number; staggerUntil: number;
  deathName: string;
  deathUntil: number;
  weaponId: WeaponAssetId;
  grip: TransformNode;
  grips: { gun: TransformNode; keyboard: TransformNode };
  batch: ReturnType<typeof batchRigidParts> | null;
  swingName: string;
  swingUntil: number;
  hitTick: number;
  weaponPose: { node: TransformNode; position: Vector3; quaternion: Quaternion | null }[];
  spine: { node: TransformNode; rest: Quaternion }[];
  flash: ReturnType<typeof MeshBuilder.CreateSphere>;
  flashMaterial: StandardMaterial;
  shots: number;
  reloads: number;
  flashUntil: number;
  yaw: number;
  pitch: number;
  crouched: boolean;
  airborne: boolean;
  landingUntil: number;
  /** Nado: cuánto va metido en la pose (0 a 1), por dónde va el ciclo y si avanza o solo flota. */
  limbs: { node: TransformNode; rest: Quaternion; side: number; arm: boolean }[];
  swim: number; stroke: number; swimMoving: boolean; stroking: boolean;
  /** Pose de brazos sin armas (Corre por tu nómina): cuál es, cuánto va metido en ella (0 a 1) y si va corriendo (0 a 1). */
  armPose: ArmPose; poseBlend: number; run: number; armPhase: number;
  /** Las manos (izquierda, derecha) y el celular que sostiene quien habla por teléfono. */
  hands: (TransformNode | null)[]; phone: TransformNode | null;
  /** Antebrazos, cuello y cabeza: solo se mueven para la pose de brazos. */
  posed: { node: TransformNode; rest: Quaternion; part: 'lower' | 'hand' | 'fingers' | 'thumb' | 'neck' | 'head'; side: number }[];
}

/** Cuántos personajes nuevos se arman por cuadro como máximo (con bots llegan decenas de golpe). */
const avatarsPerFrame = 3;
/**
 * Con muchos jugadores (bots), lo lejano no se dibuja ni se anima y no hace sombra: con 50 personajes completos la computadora no alcanza.
 * Con pocos jugadores (salas normales) nada cambia.
 */
const crowdSize = 12, farMeters = 70, labelMeters = 30;
/** Duración (s) y fuerza (radianes) de la pose de empujar y del tropiezo de quien recibe. El signo de `forward` es el sentido que levanta los brazos al frente. */
const shoveSeconds = 0.5, staggerSeconds = 0.9, forward = -1;
/** Signo con el que `abduct` aleja el brazo del cuerpo (se ajusta mirando al personaje). */
const outward = -1;
/** Celular: tamaño respecto al modelo, de qué lado del eje Z mira su pantalla, dónde queda respecto a la mano que lo agarra, y cuánto se cierran los dedos. */
const phoneScale = 1.2, phoneScreenSign = -1, earOffset = new Vector3(0.028, 0.075, 0), screenOffset = new Vector3(0, 0.07, 0.05);
const fingerCurl = 1.1, thumbCurl = 0.7, curlAxis = new Vector3(1, 0, 0);
const shoveArms = 1.45, shoveLean = 0.22, staggerArms = 1.1, staggerLean = 0.38;

/** La apariencia y la pose se dibujan a partir del estado oficial de la sala. */
export class RemoteAvatars {
  private avatars = new Map<string, Avatar>();
  /** Hay tantos jugadores que se ahorra trabajo con los lejanos (ver `crowdSize`). */
  private crowded = false;
  private nowSeconds = 0;
  private previousTime: number | null = null;
  private readonly beforeAnimation: Observer<Scene>;
  private readonly afterAnimation: Observer<Scene>;

  private constructor(
    private readonly scene: Scene, private readonly shadows: ShadowGenerator,
    private readonly library: AssetContainer, private readonly weaponLibraries: Record<WeaponAssetId, AssetContainer>, private readonly phoneLibrary: AssetContainer,
  ) {
    this.beforeAnimation = scene.onBeforeAnimationsObservable.add(() => {
      for (const avatar of this.avatars.values()) {
        if (avatar.far) continue;
        for (const { node, rest } of [...avatar.spine, ...avatar.limbs, ...avatar.posed]) node.rotationQuaternion?.copyFrom(rest);
      }
    });
    this.afterAnimation = scene.onAfterAnimationsObservable.add(() => {
      for (const avatar of this.avatars.values()) {
        if (avatar.far) continue;
        // Siempre la inclinación completa: con una parte, los demás no te veían mirar al piso y al disparar brincabas.
        const angle = avatar.alive ? avatar.pitch - (avatar.crouched ? Math.PI / 15 : 0) : 0;
        for (const item of avatar.spine) {
          const { node, rest } = item;
          if (!node.rotationQuaternion || !node.parent) continue;
          rest.copyFrom(node.rotationQuaternion);
          node.parent.computeWorldMatrix(true);
          const parentWorld = node.parent.getWorldMatrix();
          const inverse = Matrix.Invert(parentWorld);
          const axis = Vector3.TransformNormal(new Vector3(Math.cos(avatar.yaw), 0, -Math.sin(avatar.yaw)), inverse).normalize();
          const direction = parentWorld.determinant() < 0 ? -1 : 1;
          node.rotationQuaternion = Quaternion.RotationAxis(axis, angle * direction / 2).multiply(rest);
          node.computeWorldMatrix(true);
        }
        this.poseSwim(avatar);
        this.poseArms(avatar);
        this.posePush(avatar);
      }
    });
  }

  /**
   * El personaje no trae animación de nado, así que se mueve aquí sobre la que tenga: patada siempre, y brazada de
   * crol al avanzar si no está apuntando. Flotando, los brazos siguen sosteniendo el arma.
   */
  /** Gira un hueso alrededor del costado del cuerpo, sobre la pose que ya traía la animación. */
  private rotateSide(avatar: Avatar, node: TransformNode, angle: number) {
    if (!node.rotationQuaternion || !node.parent || Math.abs(angle) < 0.001) return;
    node.parent.computeWorldMatrix(true);
    const parentWorld = node.parent.getWorldMatrix();
    const axis = Vector3.TransformNormal(new Vector3(Math.cos(avatar.yaw), 0, -Math.sin(avatar.yaw)), Matrix.Invert(parentWorld)).normalize();
    node.rotationQuaternion = Quaternion.RotationAxis(axis, angle * (parentWorld.determinant() < 0 ? -1 : 1)).multiply(node.rotationQuaternion);
    node.computeWorldMatrix(true);
  }
  /** Gira un hueso alrededor de un eje del mundo, sobre la pose que ya traía. */
  private rotateAround(node: TransformNode, axisWorld: Vector3, angle: number) {
    if (!node.rotationQuaternion || !node.parent || Math.abs(angle) < 0.001) return;
    node.parent.computeWorldMatrix(true);
    const parentWorld = node.parent.getWorldMatrix();
    const axis = Vector3.TransformNormal(axisWorld, Matrix.Invert(parentWorld)).normalize();
    node.rotationQuaternion = Quaternion.RotationAxis(axis, angle * (parentWorld.determinant() < 0 ? -1 : 1)).multiply(node.rotationQuaternion);
    node.computeWorldMatrix(true);
  }
  /** Sin armas: las manos van en la pose que le tocó a cada quien. Se suma sobre la animación, antes del empujón. */
  private poseArms(avatar: Avatar) {
    for (const item of avatar.posed) item.rest.copyFrom(item.node.rotationQuaternion ?? item.rest);
    const blend = avatar.poseBlend * (1 - avatar.swim);
    if (!avatar.alive || blend < 0.01) return;
    const spec = armPoseSpecs[avatar.armPose];
    const sideAxis = new Vector3(Math.cos(avatar.yaw), 0, -Math.sin(avatar.yaw)), frontAxis = new Vector3(Math.sin(avatar.yaw), 0, Math.cos(avatar.yaw));
    const up = new Vector3(0, 1, 0);
    // Agitar: cada brazo a su ritmo (uno sube cuando el otro baja) y cada persona a destiempo de las demás.
    const flail = (wave: number, side: number, offset: number) => wave * Math.sin(this.nowSeconds * 8.5 + avatar.armPhase + offset + (side > 0 ? 0 : 2.4));
    const lean = spec.lean * avatar.run * blend;
    for (const { node } of avatar.spine) this.rotateAround(node, sideAxis, forward * -lean / 2);
    for (const { node, arm, side } of avatar.limbs) {
      if (!arm) continue;
      const angles = armAnglesFor(spec, side);
      this.rotateAround(node, sideAxis, forward * (angles.flex + angles.runFlex * avatar.run + 0.4 * flail(angles.wave, side, 0)) * blend);
      this.rotateAround(node, frontAxis, side * outward * (angles.abduct + 0.3 * flail(angles.wave, side, 1.6)) * blend);
    }
    const head = spec.head, now = this.nowSeconds;
    // Cabeza: hacia abajo (+) o arriba, asiente y se ladea; el cuello pone un tercio y la cabeza el resto.
    const headPitch = head ? head.pitch + head.nod * Math.sin(now * head.nodSpeed + avatar.armPhase) : 0;
    const headYaw = head ? head.sway * Math.sin(now * 0.9 + avatar.armPhase * 1.7) : 0;
    const headRoll = head ? head.roll * -(spec.mainSide ?? 0) : 0;
    for (const { node, part, side } of avatar.posed) {
      const angles = armAnglesFor(spec, side);
      if (part === 'lower') {
        this.rotateAround(node, sideAxis, forward * (angles.bend + (angles.wave ? 0.3 : 0) + 0.4 * flail(angles.wave, side, 3.1)) * blend);
        this.rotateAround(node, up, side * outward * -angles.turn * blend);
      } else if (part === 'hand') {
        this.rotateAround(node, sideAxis, forward * angles.wflex * blend);
        this.rotateAround(node, up, side * outward * -angles.wturn * blend);
      } else if (part === 'fingers' || part === 'thumb') {
        // Los dedos se cierran sobre el celular, girando en el eje del propio hueso.
        const curl = angles.grip * blend * (part === 'fingers' ? fingerCurl : thumbCurl);
        if (node.rotationQuaternion && Math.abs(curl) > 0.001) node.rotationQuaternion = node.rotationQuaternion.multiply(Quaternion.RotationAxis(curlAxis, curl * side));
      } else {
        const share = part === 'head' ? 0.7 : 0.3;
        // La cabeza se endereza lo que se inclinó el torso para no mirar al piso.
        this.rotateAround(node, sideAxis, (headPitch * blend - lean) * share);
        this.rotateAround(node, up, headYaw * share * blend);
        this.rotateAround(node, frontAxis, headRoll * share * blend);
      }
    }
    this.placePhone(avatar, blend);
  }
  /**
   * El celular (modelo de Blender) va agarrado por la mano: junto a la oreja de quien llama, o entre las dos manos de quien lo mira.
   * Siempre con la misma orientación respecto al cuerpo, para que no se tuerza con la mano.
   */
  private placePhone(avatar: Avatar, blend: number) {
    const spec = armPoseSpecs[avatar.armPose];
    if (!spec.phone) return;
    if (!avatar.phone) {
      avatar.phone = new TransformNode('celular', this.scene); avatar.phone.parent = avatar.root; avatar.phone.scaling.setAll(phoneScale);
      for (const node of this.phoneLibrary.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true }).rootNodes) node.parent = avatar.phone;
      for (const mesh of avatar.phone.getChildMeshes()) mesh.isPickable = false;
    }
    avatar.phone.setEnabled(blend > 0.5);
    if (blend <= 0.5) return;
    avatar.root.computeWorldMatrix(true);
    const inverse = Matrix.Invert(avatar.root.getWorldMatrix());
    const at = (hand: TransformNode | null) => { hand?.computeWorldMatrix(true); return hand ? Vector3.TransformCoordinates(hand.getAbsolutePosition(), inverse) : Vector3.Zero(); };
    const hands = avatar.hands;
    let position: Vector3, screen: Vector3, top: Vector3;
    if (spec.phone === 'ear') {
      const side = spec.mainSide ?? -1;
      position = at(hands[side > 0 ? 0 : 1] ?? null).add(new Vector3(side * earOffset.x, earOffset.y, earOffset.z));
      screen = new Vector3(side * 0.99, 0, 0.1); top = new Vector3(0, 0.99, -0.12);
    } else {
      position = at(hands[0] ?? null).add(at(hands[1] ?? null)).scale(0.5).add(screenOffset);
      screen = new Vector3(0, 0.78, -0.63); top = new Vector3(0, 0.63, 0.78);
    }
    avatar.phone.position.copyFrom(position);
    // En el modelo la pantalla mira hacia `phoneScreenSign` sobre Z: se gira para que mire hacia `screen` y su parte de arriba hacia `top`.
    avatar.phone.rotationQuaternion = Quaternion.FromLookDirectionLH(screen.scale(phoneScreenSign), top);
  }
  /**
   * Empujar: quien empuja estira los dos brazos al frente con un impulso del torso; quien lo recibe se echa hacia atrás con los brazos arriba.
   * Va por código sobre los huesos del mismo personaje (como el nado), así que se suma a lo que esté haciendo.
   */
  private posePush(avatar: Avatar) {
    if (!avatar.alive) return;
    const now = this.nowSeconds;
    const shove = (now - avatar.shoveStart) / shoveSeconds, stagger = (now - avatar.staggerStart) / staggerSeconds;
    const giving = shove >= 0 && shove <= 1 ? Math.sin(Math.PI * shove) : 0;
    // Entra rápido y se suelta despacio.
    const receiving = stagger >= 0 && stagger <= 1 ? Math.min(1, stagger * 8) * (1 - stagger) ** 1.5 : 0;
    if (!giving && !receiving) return;
    for (const { node } of avatar.spine) this.rotateSide(avatar, node, forward * (giving * shoveLean - receiving * staggerLean) * -1);
    for (const { node, arm } of avatar.limbs) if (arm) this.rotateSide(avatar, node, forward * (giving * shoveArms + receiving * staggerArms));
  }
  /** Aturdido por una explosión: se tambalea como el empujado, pero más tiempo. */
  stagger(id: string, nowSeconds: number) { const a = this.avatars.get(id); if (a) { a.staggerStart = nowSeconds; a.staggerUntil = nowSeconds + staggerSeconds; } }
  /** Empujón de `by` a `to`: arranca la pose de empujar y el tropiezo. */
  shove(by: string, to: string, nowSeconds: number) {
    const pusher = this.avatars.get(by), pushed = this.avatars.get(to);
    if (pusher) { pusher.shoveStart = nowSeconds; pusher.shoveUntil = nowSeconds + shoveSeconds; }
    if (pushed) { pushed.staggerStart = nowSeconds; pushed.staggerUntil = nowSeconds + staggerSeconds; }
  }

  private poseSwim(avatar: Avatar) {
    for (const limb of avatar.limbs) {
      const { node, rest, side, arm } = limb;
      if (!node.rotationQuaternion || !node.parent) continue;
      rest.copyFrom(node.rotationQuaternion);
      if (!avatar.alive || avatar.swim < 0.01) continue;
      let angle: number;
      if (!arm) angle = Math.sin(avatar.stroke * (avatar.swimMoving ? 2 : 1) + (side > 0 ? 0 : Math.PI)) * (avatar.swimMoving ? 0.5 : 0.35);
      else if (avatar.stroking) angle = (avatar.stroke + (side > 0 ? 0 : Math.PI)) % (Math.PI * 2);
      else continue;
      node.parent.computeWorldMatrix(true);
      const parentWorld = node.parent.getWorldMatrix();
      // El eje es el costado del cuerpo, ya inclinado.
      const axis = Vector3.TransformNormal(new Vector3(Math.cos(avatar.yaw), 0, -Math.sin(avatar.yaw)), Matrix.Invert(parentWorld)).normalize();
      const direction = parentWorld.determinant() < 0 ? -1 : 1;
      node.rotationQuaternion = Quaternion.RotationAxis(axis, angle * direction * avatar.swim).multiply(rest);
      node.computeWorldMatrix(true);
    }
  }

  static async load(scene: Scene, shadows: ShadowGenerator) {
    registerBuiltInLoaders();
    const library = await LoadAssetContainerAsync(modelUrl, scene, {
      pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } },
    });
    const libraries: Partial<Record<WeaponAssetId, AssetContainer>> = {};
    let phone: AssetContainer | null = null;
    try {
      phone = await LoadAssetContainerAsync(phoneUrl, scene, { pluginExtension: '.glb' });
      for (const id of weaponSlots) {
        libraries[id] = await LoadAssetContainerAsync(weaponResourceUrls[id], scene, {
          pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } },
        });
      }
      return new RemoteAvatars(scene, shadows, library, libraries as Record<WeaponAssetId, AssetContainer>, phone);
    } catch (error) {
      for (const container of Object.values(libraries)) container.dispose();
      phone?.dispose();
      library.dispose();
      throw error;
    }
  }

  /** Casquillos de los demás jugadores; los pone la sesión (viven en la escena del mundo). */
  ejections: Ejections | null = null;

  private flying: ReturnType<typeof teclasVolando>[] = [];

  /** Arrojable en la mano de otro jugador: sigue la posición de la mano y siempre va derecho. */
  throwables: Partial<Record<'mug' | 'jug', AssetContainer>> = {};
  private heldItems = new Map<string, { kind: 'mug' | 'jug'; pivot: TransformNode }>();
  private showHeld(grip: TransformNode, id: string, kind: 'mug' | 'jug' | null, yaw: number) {
    let item = this.heldItems.get(id);
    if (item && item.kind !== kind) { item.pivot.dispose(); this.heldItems.delete(id); item = undefined; }
    const library = kind && this.throwables[kind];
    if (!kind || !library) return;
    if (!item) {
      const pivot = new TransformNode(`held-${kind}-${id}`, this.scene);
      for (const node of library.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true }).rootNodes) node.parent = pivot;
      for (const mesh of pivot.getChildMeshes()) mesh.isPickable = false;
      pivot.scaling.setAll(kind === 'mug' ? 2.2 : 0.7);
      item = { kind, pivot }; this.heldItems.set(id, item);
    }
    grip.computeWorldMatrix(true);
    item.pivot.position.copyFrom(grip.getAbsolutePosition());
    if (kind === 'jug') item.pivot.position.y -= 0.08;
    item.pivot.rotation.y = yaw;
  }

  private buildWeapon(grip: TransformNode, id: WeaponAssetId) {
    const weapon = this.weaponLibraries[id].instantiateModelsToScene((name) => name, false, { doNotInstantiate: true });
    for (const node of weapon.rootNodes) {
      node.parent = grip;
      // El punto de agarre ya pertenece al espacio glTF convertido del personaje.
      if (!(node instanceof TransformNode)) throw new Error('La raíz del arma no admite transformaciones.');
      node.rotationQuaternion = Quaternion.Identity();
      node.scaling.setAll(1);
    }
    const weaponNodes = weapon.rootNodes.flatMap((node) => [node, ...node.getDescendants()])
      .filter((node): node is TransformNode => node instanceof TransformNode);
    const socket = (weaponAssets[id].sockets as { muzzle?: string }).muzzle;
    const muzzle = weaponNodes.find((node) => node.name === socket) ?? (socket ? undefined : weaponNodes[0]);
    const hammer = weaponNodes.find((node) => node.name === 'Hammer') ?? null;
    if (!muzzle) throw new Error(`Falta la boca del arma remota ${id}.`);
    const flash = MeshBuilder.CreateSphere('remote-muzzle-flash', { diameter: 0.04, segments: 4 }, this.scene);
    flash.parent = muzzle;
    flash.isPickable = false;
    const flashMaterial = new StandardMaterial('remote-muzzle-flash', this.scene);
    flashMaterial.disableLighting = true;
    flashMaterial.emissiveColor = new Color3(1, 0.85, 0.35);
    flash.material = flashMaterial;
    flash.setEnabled(false);
    // El teclado se dibuja en conjunto; solo las piezas visibles necesitan sombra.
    const keyboardRoot = weaponNodes.find((node) => node.name === 'Teclado');
    if (keyboardRoot) weaponNodes.find((node) => node.name === 'Impacto')?.setEnabled(false);
    const batch = keyboardRoot ? batchRigidParts(keyboardRoot) : null;
    for (const node of weapon.rootNodes) {
      for (const mesh of node.getChildMeshes()) {
        mesh.isPickable = false;
        if (mesh.isVisible && !this.crowded) this.shadows.addShadowCaster(mesh);
      }
    }
    return { weapon, batch, hammer, weaponPose: weaponNodes.map((node) => ({ node, position: node.position.clone(), quaternion: node.rotationQuaternion?.clone() ?? null })), flash, flashMaterial, weaponId: id, grip };
  }

  private create(player: ArenaPlayer): Avatar {
    const root = new TransformNode(`avatar-${player.id}`, this.scene);
    const model = this.library.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true });
    for (const node of model.rootNodes) node.parent = root;
    // El personaje aportado mira hacia +Z tras la conversión del cargador glTF.
    const descendants = model.rootNodes.flatMap((node) => [node, ...node.getDescendants()]);
    const materials = dressCharacter(root, player.appearance ?? defaultCharacterLook, player.id, (mesh) => { if (!this.crowded) this.shadows.addShadowCaster(mesh); });
    const upperPattern = /^(Spine|Chest|Neck|Head|Shoulder|UpperArm|Elbow|LowerArm|Hand|Fingers|Thumb)/;
    const lowerClips: AnimationGroup[] = [];
    const upperClips: AnimationGroup[] = [];
    for (const source of model.animationGroups) {
      const lower = new AnimationGroup(source.name, this.scene);
      const upper = new AnimationGroup(source.name, this.scene);
      for (const targeted of source.targetedAnimations) {
        const layer = upperPattern.test(targeted.target.name) ? upper : lower;
        layer.addTargetedAnimation(targeted.animation, targeted.target);
      }
      lowerClips.push(lower);
      upperClips.push(upper);
    }
    const grip = descendants.filter((node): node is TransformNode => node instanceof TransformNode && node.name === 'Arma').at(-1);
    if (!grip) throw new Error('Falta el punto de agarre de la pistola.');
    const keyboardGrip = descendants.filter((node): node is TransformNode => node instanceof TransformNode && node.name === 'GripTeclado').at(-1);
    if (!keyboardGrip) throw new Error('Falta el punto de agarre del teclado.');
    const grips = { gun: grip, keyboard: keyboardGrip };
    const held = this.buildWeapon(weaponCategory(player.combat.weapon) === 'melee' ? keyboardGrip : grip, player.combat.weapon);
    const spine = ['Spine', 'Chest'].map((name) => {
      const node = model.skeletons[0]?.bones.find((bone) => bone.name === name)?.getTransformNode();
      if (!node?.rotationQuaternion) throw new Error(`Falta el hueso ${name}.`);
      return { node, rest: node.rotationQuaternion.clone() };
    });
    const limbs = (['UpperArm_L', 'UpperArm_R', 'UpperLeg_L', 'UpperLeg_R'] as const).map((name) => {
      const node = model.skeletons[0]?.bones.find((bone) => bone.name === name)?.getTransformNode();
      if (!node?.rotationQuaternion) throw new Error(`Falta el hueso ${name}.`);
      return { node, rest: node.rotationQuaternion.clone(), side: name.endsWith('_L') ? 1 : -1, arm: name.startsWith('UpperArm') };
    });
    const label = MeshBuilder.CreatePlane('player-name', { width: 1.5, height: 0.3 }, this.scene);
    label.parent = root; label.position.y = 2.35; label.billboardMode = 7;
    const texture = new DynamicTexture('player-name', { width: 512, height: 128 }, this.scene, false);
    const labelMaterial = new StandardMaterial('player-label', this.scene);
    labelMaterial.diffuseTexture = texture; labelMaterial.emissiveColor = Color3.White();
    labelMaterial.backFaceCulling = false; label.material = labelMaterial;
    const bone = (name: string) => model.skeletons[0]?.bones.find((b) => b.name === name)?.getTransformNode();
    const posed = ([['LowerArm_L', 'lower', 1], ['LowerArm_R', 'lower', -1], ['Hand_L', 'hand', 1], ['Hand_R', 'hand', -1], ['Fingers_L', 'fingers', 1], ['Fingers_R', 'fingers', -1], ['Thumb_L', 'thumb', 1], ['Thumb_R', 'thumb', -1], ['Neck', 'neck', 0], ['Head', 'head', 0]] as const).flatMap(([name, part, side]) => {
      const node = bone(name);
      return node?.rotationQuaternion ? [{ node, rest: node.rotationQuaternion.clone(), part, side }] : [];
    });
    return { root, label, model, labelMaterial, texture, materials, text: '', armPose: armPoseFor(player.id), hands: [bone('Hand_L') ?? null, bone('Hand_R') ?? null], phone: null, poseBlend: 0, run: 0, armPhase: [...player.id].reduce((sum, c) => sum + c.charCodeAt(0) * 7, 0) % 63 / 10, posed,
      lower: new AvatarAnimationLayer(lowerClips), upper: new AvatarAnimationLayer(upperClips),
      ...held, grips, swingName: 'Golpe_Teclado_A', swingUntil: 0, hitTick: player.combat.lastShot?.tick ?? -1, weaponClip: null,
      spine, limbs, swim: 0, stroke: 0, swimMoving: false, stroking: false, shots: player.combat.shots, reloads: player.combat.reloads,
      vest: descendants.filter((node): node is TransformNode => node instanceof TransformNode && node.name === 'Equipo_chaleco'), alive: player.combat.alive, deathName: 'Muerte_1', deathUntil: 0, flashUntil: 0, yaw: player.yaw, pitch: player.pitch, crouched: player.state.crouched, airborne: false, landingUntil: 0, shoveStart: -10, shoveUntil: 0, staggerStart: -10, staggerUntil: 0 };
  }

  /** Sin armas (Corre por tu nómina): los demás se ven con las manos vacías. */
  unarmed = false;
  update(players: readonly ArenaPlayer[], ownId: string, nowSeconds: number, water?: readonly WaterVolume[]) {
    for (const [id, item] of this.heldItems) {
      const owner = players.find((p) => p.id === id);
      if (!owner || !owner.combat.alive || owner.combat.held !== item.kind) { item.pivot.dispose(); this.heldItems.delete(id); }
    }
    this.flying = this.flying.filter((fx) => { fx.update(0.016); if (fx.terminado) fx.dispose(); return !fx.terminado; });
    const elapsed = this.previousTime === null ? 0 : Math.max(0, Math.min(0.1, nowSeconds - this.previousTime));
    this.previousTime = nowSeconds; this.nowSeconds = nowSeconds;
    const ids = new Set(players.filter((p) => p.id !== ownId).map((p) => p.id));
    for (const [id, avatar] of this.avatars) if (!ids.has(id)) { this.destroy(avatar); this.avatars.delete(id); }
    // Armar un personaje cuesta (esqueleto, arma, etiqueta): con decenas de bots se arman unos cuantos por cuadro, o la página se congela y se pierde la conexión.
    let built = 0;
    this.crowded = players.length > crowdSize;
    const eye = this.crowded ? this.scene.activeCamera?.globalPosition : undefined;
    for (const player of players) {
      if (player.id === ownId) continue;
      let avatar = this.avatars.get(player.id);
      if (!avatar) {
        if (built >= avatarsPerFrame) continue;
        built++; avatar = this.create(player); this.avatars.set(player.id, avatar);
      }
      // Al morir se elige al azar una de las 3 caídas y el cuerpo se queda tirado unos segundos.
      if (avatar.alive && !player.combat.alive) { avatar.deathName = `Muerte_${1 + Math.floor(Math.random() * 3)}`; avatar.deathUntil = nowSeconds + 6; }
      avatar.alive = player.combat.alive;
      // Con armadura se les ve el chaleco puesto.
      for (const node of avatar.vest) node.setEnabled(player.combat.armor > 0);
      // Lejos de la cámara (solo con muchos jugadores): ni se dibuja ni se anima; al acercarse vuelve como estaba.
      const distance = eye ? Math.hypot(player.state.position.x - eye.x, player.state.position.z - eye.z) : 0;
      const far = distance > farMeters;
      if (far !== !!avatar.far) { avatar.far = far; avatar.lower.setPaused(far); avatar.upper.setPaused(far); }
      avatar.root.setEnabled((player.combat.alive || nowSeconds < avatar.deathUntil) && !player.disguise && !far);
      if (far) continue;
      // Un escondido no lleva nombre ni arma: delatarían dónde está.
      const hiding = player.role === 'hidden';
      avatar.label.setEnabled(!hiding && distance <= labelMeters || !hiding && !this.crowded);
      if (player.combat.weapon !== avatar.weaponId) {
        avatar.weapon.dispose(); avatar.flash.dispose(); avatar.flashMaterial.dispose();
        Object.assign(avatar, this.buildWeapon(weaponCategory(player.combat.weapon) === 'melee' ? avatar.grips.keyboard : avatar.grips.gun, player.combat.weapon)); avatar.weaponClip = null; avatar.swingUntil = 0;
      }
      const holding = hiding ? null : player.combat.held;
      for (const node of avatar.weapon.rootNodes) node.setEnabled(!hiding && !holding && !this.unarmed);
      this.showHeld(avatar.grips.gun, player.id, holding, player.yaw);
      const p = player.state.position;
      const speed = Math.hypot(player.state.velocity.x, player.state.velocity.z);
      const surface = water ? waterSurface(p, water) : null;
      const swimming = player.combat.alive && surface !== null && surface - p.y > waterConfig.swimDepth - 0.2 && !player.state.grounded;
      avatar.swim += ((swimming ? 1 : 0) - avatar.swim) * Math.min(1, elapsed * 6);
      avatar.swimMoving = speed > 0.6;
      avatar.stroking = swimming && avatar.swimMoving && player.combat.state !== 'Aiming' && player.combat.state !== 'Firing';
      avatar.stroke += elapsed * (avatar.swimMoving ? 5.5 : 2.5);
      // Al avanzar se tumba hacia adelante girando a la altura del pecho, no de los pies.
      const tilt = avatar.swim * (avatar.swimMoving ? 0.95 : 0.15), chest = 1.1, forward = chest * Math.sin(tilt);
      avatar.root.position.set(p.x - Math.sin(player.yaw) * forward, p.y + chest * (1 - Math.cos(tilt)), p.z - Math.cos(player.yaw) * forward);
      avatar.root.rotation.set(tilt, player.yaw, 0);
      // El nombre se queda derecho sobre la cabeza aunque el cuerpo vaya tumbado.
      const above = 2.35 - 0.55 * avatar.swim - chest * (1 - Math.cos(tilt));
      avatar.label.position.set(0, above * Math.cos(tilt) + forward * Math.sin(tilt), forward * Math.cos(tilt) - above * Math.sin(tilt));
      // Dando brazadas las manos van libres.
      if (avatar.stroking) for (const node of avatar.weapon.rootNodes) node.setEnabled(false);
      if (avatar.airborne && player.state.grounded) avatar.landingUntil = nowSeconds + 0.2;
      avatar.airborne = !player.state.grounded;
      const name = swimming ? 'Idle' : !player.state.grounded ? (player.state.velocity.y > 3 ? 'Salto_Inicio' : 'Salto_Aire')
        : player.state.crouched ? (speed > 0.15 ? 'Agachado_Caminar' : 'Agachado_Idle')
        : speed > 0.15 ? (speed > 5 ? 'Correr' : 'Caminar')
        : nowSeconds < avatar.landingUntil ? 'Salto_Caer' : 'Idle';
      const reference = name === 'Caminar' ? 1.2 : name === 'Correr' ? 2.8 : name === 'Agachado_Caminar' ? 0.83 : 0;
      const backward = player.state.velocity.x * Math.sin(player.yaw) + player.state.velocity.z * Math.cos(player.yaw) < -0.1;
      const speedRatio = reference ? Math.min(3, Math.max(0.6, speed / reference)) * (backward ? -1 : 1) : 1;
      if (!avatar.alive) {
        avatar.lower.update(avatar.deathName, 1, elapsed, false); avatar.upper.update(avatar.deathName, 1, elapsed, false);
        avatar.flash.setEnabled(false); continue;
      }
      avatar.lower.update(name, speedRatio, elapsed);
      // Sin armas los brazos van en su pose (con el arma, como siempre). Entra y sale suave.
      const posing = this.unarmed && !hiding && !holding;
      avatar.poseBlend += ((posing ? 1 : 0) - avatar.poseBlend) * Math.min(1, elapsed * 8);
      avatar.run += ((speed > 0.5 && player.state.grounded ? 1 : 0) - avatar.run) * Math.min(1, elapsed * 6);
      avatar.crouched = player.state.crouched;
      avatar.yaw = player.yaw;
      avatar.pitch = player.pitch;
      // La pistola se sostiene al frente también al caminar y recargar.
      const melee = weaponCategory(avatar.weaponId) === 'melee';
      if (melee && player.combat.shots > avatar.shots) { avatar.swingName = player.combat.shots % 2 ? 'Golpe_Teclado_A' : 'Golpe_Teclado_B'; avatar.swingUntil = nowSeconds + 0.6; }
      if (melee && player.combat.reloads > avatar.reloads) { avatar.swingName = 'Recargar_Teclado'; avatar.swingUntil = nowSeconds + 1.8; }
      const swinging = melee && nowSeconds < avatar.swingUntil;
      const upperName = hiding ? name : swinging ? avatar.swingName : avatar.stroking || (this.unarmed && !holding) ? 'Idle' : melee ? 'Sostener_Teclado' : 'Apuntar_Pistola';
      avatar.upper.update(upperName, hiding ? speedRatio : 1, elapsed, !swinging);
      const strike = player.combat.lastShot;
      if (melee && strike && strike.tick !== avatar.hitTick) {
        const keyboard = avatar.weaponPose.find((pose) => pose.node.name === 'Teclado')?.node;
        if (keyboard) this.flying.push(teclasVolando({ Vector3, Quaternion }, new Vector3(strike.point.x, strike.point.y, strike.point.z), new Vector3(Math.sin(player.yaw), 0.2, Math.cos(player.yaw)), { teclado: keyboard, suelo: p.y, arrancar: false }));
      }
      avatar.hitTick = strike?.tick ?? -1;
      let weaponAction: string | null = null;
      if (player.combat.reloads > avatar.reloads) weaponAction = player.combat.ammo === 0 ? 'ReloadEmpty' : 'Reload';
      if (player.combat.shots > avatar.shots) {
        weaponAction = player.combat.ammo === 0 ? 'FireLast' : 'Fire';
        if (weaponCategory(player.combat.weapon) !== 'melee') avatar.flashUntil = nowSeconds + 0.05;
      }
      if (this.ejections && (weaponAction === 'Fire' || weaponAction === 'FireLast') && !hiding) {
        const parts = avatar.weaponPose.map((pose) => pose.node);
        const port = parts.find((node) => node.name === 'EjectPort'), tip = parts.find((node) => node.name === (weaponAssets[avatar.weaponId].sockets as { muzzle?: string }).muzzle);
        if (port && tip) this.ejections.disparar(avatar.weaponId, { puerto: port, boca: tip });
      }
      avatar.shots = player.combat.shots;
      avatar.reloads = player.combat.reloads;
      if (weaponAction) {
        for (const group of avatar.weapon.animationGroups) group.stop();
        for (const pose of avatar.weaponPose) {
          pose.node.position.copyFrom(pose.position);
          if (pose.quaternion) pose.node.rotationQuaternion?.copyFrom(pose.quaternion);
        }
        avatar.weaponClip = avatar.weapon.animationGroups.find((group) => group.name === weaponAction) ?? null;
        avatar.weaponClip?.start(false);
      }
      avatar.batch?.sync();
      avatar.flash.setEnabled(player.combat.alive && nowSeconds < avatar.flashUntil);
      const text = `${player.name}${player.connected ? '' : ' · reconectando'}`;
      if (text !== avatar.text) { avatar.texture.drawText(text, null, 82, "bold 40px 'OW Fira Sans', sans-serif", '#f3f3d9', '#173337', true); avatar.text = text; }
    }
  }

  private destroy(avatar: Avatar) {
    avatar.phone?.getChildMeshes().forEach((mesh) => mesh.material?.dispose());
    avatar.phone?.dispose();
    for (const mesh of avatar.root.getChildMeshes()) this.shadows.removeShadowCaster(mesh);
    avatar.lower.dispose();
    avatar.upper.dispose();
    avatar.weapon.dispose();
    avatar.flashMaterial.dispose();
    avatar.model.dispose();
    avatar.root.dispose();
    avatar.labelMaterial.dispose();
    avatar.texture.dispose();
    for (const material of avatar.materials) material.dispose();
  }
  /** Punta del cañón del arma que se le ve a esa persona; `null` si no la trae a la vista. */
  muzzle(playerId: string) {
    const avatar = this.avatars.get(playerId), tip = avatar?.flash.parent;
    if (!(tip instanceof TransformNode) || !tip.isEnabled()) return null;
    tip.computeWorldMatrix(true);
    const at = tip.getAbsolutePosition();
    return { x: at.x, y: at.y, z: at.z };
  }
  snapshot() {
    return [...this.avatars].map(([id, avatar]) => ({
      id, clip: avatar.lower.current?.name ?? null,
      lowerBlend: avatar.lower.snapshot(), upperClip: avatar.upper.current?.name ?? null,
      pitch: avatar.pitch, weaponClip: avatar.weaponClip?.name ?? null,
      weaponAttached: avatar.weapon.rootNodes[0]?.parent?.name === 'Arma',
      hammer: avatar.hammer?.getAbsolutePosition().asArray() ?? null, weapon: avatar.weaponId,
      muzzle: avatar.flash.parent instanceof TransformNode ? avatar.flash.parent.getAbsolutePosition().asArray() : null,
      meshes: avatar.root.getChildMeshes().filter((mesh) => mesh.isEnabled()).map((mesh) => ({
        name: mesh.name, color: mesh.material instanceof PBRMaterial ? mesh.material.albedoColor.toHexString() : null,
      })),
    }));
  }
  get count() { return this.avatars.size; }
  dispose() {
    for (const avatar of this.avatars.values()) this.destroy(avatar);
    this.avatars.clear();
    this.scene.onBeforeAnimationsObservable.remove(this.beforeAnimation);
    this.scene.onAfterAnimationsObservable.remove(this.afterAnimation);
    for (const container of Object.values(this.weaponLibraries)) container.dispose();
    this.library.dispose();
  }
}
