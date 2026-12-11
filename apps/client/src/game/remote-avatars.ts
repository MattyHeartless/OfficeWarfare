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
import { weaponResourceUrls } from '../assets/weapon-resources';
import { weaponSlots } from '@office/game-config';
import { weaponAssets } from '@office/game-config/weapon-assets';
import type { Ejections } from './ejections';
import { teclasVolando } from './teclasVolando.js';
import { batchRigidParts } from './rigid-batch';
import type { WeaponAssetId } from '@office/game-config/weapon-assets';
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
}

/** La apariencia y la pose se dibujan a partir del estado oficial de la sala. */
export class RemoteAvatars {
  private avatars = new Map<string, Avatar>();
  private previousTime: number | null = null;
  private readonly beforeAnimation: Observer<Scene>;
  private readonly afterAnimation: Observer<Scene>;

  private constructor(
    private readonly scene: Scene, private readonly shadows: ShadowGenerator,
    private readonly library: AssetContainer, private readonly weaponLibraries: Record<WeaponAssetId, AssetContainer>,
  ) {
    this.beforeAnimation = scene.onBeforeAnimationsObservable.add(() => {
      for (const avatar of this.avatars.values()) {
        for (const { node, rest } of [...avatar.spine, ...avatar.limbs]) node.rotationQuaternion?.copyFrom(rest);
      }
    });
    this.afterAnimation = scene.onAfterAnimationsObservable.add(() => {
      for (const avatar of this.avatars.values()) {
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
      }
    });
  }

  /**
   * El personaje no trae animación de nado, así que se mueve aquí sobre la que tenga: patada siempre, y brazada de
   * crol al avanzar si no está apuntando. Flotando, los brazos siguen sosteniendo el arma.
   */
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
    try {
      for (const id of weaponSlots) {
        libraries[id] = await LoadAssetContainerAsync(weaponResourceUrls[id], scene, {
          pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } },
        });
      }
      return new RemoteAvatars(scene, shadows, library, libraries as Record<WeaponAssetId, AssetContainer>);
    } catch (error) {
      for (const container of Object.values(libraries)) container.dispose();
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
        if (mesh.isVisible) this.shadows.addShadowCaster(mesh);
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
    const materials = dressCharacter(root, player.appearance ?? defaultCharacterLook, player.id, (mesh) => this.shadows.addShadowCaster(mesh));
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
    return { root, label, model, labelMaterial, texture, materials, text: '',
      lower: new AvatarAnimationLayer(lowerClips), upper: new AvatarAnimationLayer(upperClips),
      ...held, grips, swingName: 'Golpe_Teclado_A', swingUntil: 0, hitTick: player.combat.lastShot?.tick ?? -1, weaponClip: null,
      spine, limbs, swim: 0, stroke: 0, swimMoving: false, stroking: false, shots: player.combat.shots, reloads: player.combat.reloads,
      vest: descendants.filter((node): node is TransformNode => node instanceof TransformNode && node.name === 'Equipo_chaleco'), alive: player.combat.alive, deathName: 'Muerte_1', deathUntil: 0, flashUntil: 0, yaw: player.yaw, pitch: player.pitch, crouched: player.state.crouched, airborne: false, landingUntil: 0 };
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
    this.previousTime = nowSeconds;
    const ids = new Set(players.filter((p) => p.id !== ownId).map((p) => p.id));
    for (const [id, avatar] of this.avatars) if (!ids.has(id)) { this.destroy(avatar); this.avatars.delete(id); }
    for (const player of players) {
      if (player.id === ownId) continue;
      let avatar = this.avatars.get(player.id);
      if (!avatar) { avatar = this.create(player); this.avatars.set(player.id, avatar); }
      // Al morir se elige al azar una de las 3 caídas y el cuerpo se queda tirado unos segundos.
      if (avatar.alive && !player.combat.alive) { avatar.deathName = `Muerte_${1 + Math.floor(Math.random() * 3)}`; avatar.deathUntil = nowSeconds + 6; }
      avatar.alive = player.combat.alive;
      // Con armadura se les ve el chaleco puesto.
      for (const node of avatar.vest) node.setEnabled(player.combat.armor > 0);
      avatar.root.setEnabled((player.combat.alive || nowSeconds < avatar.deathUntil) && !player.disguise);
      // Un escondido no lleva nombre ni arma: delatarían dónde está.
      const hiding = player.role === 'hidden';
      avatar.label.setEnabled(!hiding);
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
      avatar.crouched = player.state.crouched;
      avatar.yaw = player.yaw;
      avatar.pitch = player.pitch;
      // La pistola se sostiene al frente también al caminar y recargar.
      const melee = weaponCategory(avatar.weaponId) === 'melee';
      if (melee && player.combat.shots > avatar.shots) { avatar.swingName = player.combat.shots % 2 ? 'Golpe_Teclado_A' : 'Golpe_Teclado_B'; avatar.swingUntil = nowSeconds + 0.6; }
      if (melee && player.combat.reloads > avatar.reloads) { avatar.swingName = 'Recargar_Teclado'; avatar.swingUntil = nowSeconds + 1.8; }
      const swinging = melee && nowSeconds < avatar.swingUntil;
      const upperName = hiding ? name : swinging ? avatar.swingName : avatar.stroking ? 'Idle' : melee ? 'Sostener_Teclado' : 'Apuntar_Pistola';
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
