/**
 * Aplica sobre los huesos del personaje las poses de `arm-poses.ts` (celular al oído, mirar el celular, correr como ninja…).
 * La usan la partida (`remote-avatars.ts`) y la sala de espera (`lobby-preview.ts`).
 */
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AssetContainer, InstantiatedEntries } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import { armAnglesFor, armPoseSpecs, type ArmPose } from './arm-poses';

/** El signo de `forward` es el sentido que levanta los brazos al frente; `outward`, el que los aleja del cuerpo. */
const forward = -1, outward = -1;
/** Celular: tamaño respecto al modelo, de qué lado del eje Z mira su pantalla, dónde queda respecto a la mano que lo agarra, y cuánto se cierran los dedos. */
const phoneScale = 1.2, phoneScreenSign = -1, earOffset = new Vector3(0.028, 0.075, 0), screenOffset = new Vector3(0, 0.07, 0.05);
const fingerCurl = 1.1, thumbCurl = 0.7, curlAxis = new Vector3(1, 0, 0);

export interface PosedBone { node: TransformNode; rest: Quaternion; part: 'lower' | 'hand' | 'fingers' | 'thumb' | 'neck' | 'head'; side: number }
/** Lo que hace falta de un personaje para ponerlo en pose. `run` va de 0 a 1 según cuánto va corriendo. */
export interface ArmRig {
  root: TransformNode; yaw: number; run: number; armPose: ArmPose; armPhase: number;
  spine: readonly { node: TransformNode }[];
  limbs: readonly { node: TransformNode; arm: boolean; side: number }[];
  posed: readonly PosedBone[];
  hands: (TransformNode | null)[]; phone: TransformNode | null;
}

/** Antebrazos, manos, dedos, cuello y cabeza del personaje, con su postura original. */
export function posedBones(model: InstantiatedEntries): PosedBone[] {
  const names = [['LowerArm_L', 'lower', 1], ['LowerArm_R', 'lower', -1], ['Hand_L', 'hand', 1], ['Hand_R', 'hand', -1], ['Fingers_L', 'fingers', 1], ['Fingers_R', 'fingers', -1], ['Thumb_L', 'thumb', 1], ['Thumb_R', 'thumb', -1], ['Neck', 'neck', 0], ['Head', 'head', 0]] as const;
  return names.flatMap(([name, part, side]) => {
    const node = model.skeletons[0]?.bones.find((b) => b.name === name)?.getTransformNode();
    return node?.rotationQuaternion ? [{ node, rest: node.rotationQuaternion.clone(), part, side }] : [];
  });
}

/** Gira un hueso alrededor de un eje del mundo, sobre la pose que ya traía. */
export function rotateAround(node: TransformNode, axisWorld: Vector3, angle: number) {
  if (!node.rotationQuaternion || !node.parent || Math.abs(angle) < 0.001) return;
  const parent = node.parent as TransformNode;
  parent.computeWorldMatrix(true);
  const parentWorld = parent.getWorldMatrix();
  const axis = Vector3.TransformNormal(axisWorld, Matrix.Invert(parentWorld)).normalize();
  node.rotationQuaternion = Quaternion.RotationAxis(axis, angle * (parentWorld.determinant() < 0 ? -1 : 1)).multiply(node.rotationQuaternion);
  node.computeWorldMatrix(true);
}

/** Suma la pose sobre la animación del cuadro. `blend` (0 a 1) es cuánto se nota, para entrar y salir suave. */
export function applyArmPose(scene: Scene, phoneLibrary: AssetContainer, rig: ArmRig, blend: number, now: number) {
  // La postura de antes de la pose, para devolverla en el siguiente cuadro (ver `posed`).
  for (const item of rig.posed) item.rest.copyFrom(item.node.rotationQuaternion ?? item.rest);
  const spec = armPoseSpecs[rig.armPose];
  if (rig.phone && (!spec.phone || blend <= 0.5)) rig.phone.setEnabled(false);
  if (blend < 0.01) return;
  const sideAxis = new Vector3(Math.cos(rig.yaw), 0, -Math.sin(rig.yaw)), frontAxis = new Vector3(Math.sin(rig.yaw), 0, Math.cos(rig.yaw));
  const up = new Vector3(0, 1, 0);
  // En escenas de mano derecha (la sala de espera) el personaje está en espejo: lo de un lado a otro cambia de signo.
  const mirror = scene.useRightHandedSystem ? -1 : 1, away = outward * mirror;
  // Agitar: cada brazo a su ritmo (uno sube cuando el otro baja) y cada persona a destiempo de las demás.
  const flail = (wave: number, side: number, offset: number) => wave * Math.sin(now * 8.5 + rig.armPhase + offset + (side > 0 ? 0 : 2.4));
  const lean = spec.lean * rig.run * blend;
  for (const { node } of rig.spine) rotateAround(node, sideAxis, forward * -lean / 2);
  for (const { node, arm, side } of rig.limbs) {
    if (!arm) continue;
    const angles = armAnglesFor(spec, side);
    rotateAround(node, sideAxis, forward * (angles.flex + angles.runFlex * rig.run + 0.4 * flail(angles.wave, side, 0)) * blend);
    rotateAround(node, frontAxis, side * away * (angles.abduct + 0.3 * flail(angles.wave, side, 1.6)) * blend);
  }
  const head = spec.head;
  // Cabeza: hacia abajo (+) o arriba, asiente y se ladea; el cuello pone un tercio y la cabeza el resto.
  const headPitch = head ? head.pitch + head.nod * Math.sin(now * head.nodSpeed + rig.armPhase) : 0;
  const headYaw = head ? head.sway * Math.sin(now * 0.9 + rig.armPhase * 1.7) : 0;
  const headRoll = head ? head.roll * -(spec.mainSide ?? 0) * mirror : 0;
  for (const { node, part, side } of rig.posed) {
    const angles = armAnglesFor(spec, side);
    if (part === 'lower') {
      rotateAround(node, sideAxis, forward * (angles.bend + (angles.wave ? 0.3 : 0) + 0.4 * flail(angles.wave, side, 3.1)) * blend);
      rotateAround(node, up, side * away * -angles.turn * blend);
    } else if (part === 'hand') {
      rotateAround(node, sideAxis, forward * angles.wflex * blend);
      rotateAround(node, up, side * away * -angles.wturn * blend);
    } else if (part === 'fingers' || part === 'thumb') {
      // Los dedos se cierran sobre el celular, girando en el eje del propio hueso.
      const curl = angles.grip * blend * (part === 'fingers' ? fingerCurl : thumbCurl);
      if (node.rotationQuaternion && Math.abs(curl) > 0.001) node.rotationQuaternion = node.rotationQuaternion.multiply(Quaternion.RotationAxis(curlAxis, curl * side));
    } else {
      const share = part === 'head' ? 0.7 : 0.3;
      // La cabeza se endereza lo que se inclinó el torso para no mirar al piso.
      rotateAround(node, sideAxis, (headPitch * blend - lean) * share);
      rotateAround(node, up, headYaw * share * blend);
      rotateAround(node, frontAxis, headRoll * share * blend);
    }
  }
  placePhone(scene, phoneLibrary, rig, blend);
}

/**
 * El celular (modelo de Blender) va agarrado por la mano: junto a la oreja de quien llama, o entre las dos manos de quien lo mira.
 * Siempre con la misma orientación respecto al cuerpo, para que no se tuerza con la mano.
 */
function placePhone(scene: Scene, phoneLibrary: AssetContainer, rig: ArmRig, blend: number) {
  const spec = armPoseSpecs[rig.armPose];
  if (!spec.phone) return;
  if (!rig.phone) {
    rig.phone = new TransformNode('celular', scene); rig.phone.parent = rig.root; rig.phone.scaling.setAll(phoneScale);
    for (const node of phoneLibrary.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true }).rootNodes) node.parent = rig.phone;
    for (const mesh of rig.phone.getChildMeshes()) mesh.isPickable = false;
  }
  rig.phone.setEnabled(blend > 0.5);
  if (blend <= 0.5) return;
  rig.root.computeWorldMatrix(true);
  const inverse = Matrix.Invert(rig.root.getWorldMatrix());
  const at = (hand: TransformNode | null) => { hand?.computeWorldMatrix(true); return hand ? Vector3.TransformCoordinates(hand.getAbsolutePosition(), inverse) : Vector3.Zero(); };
  const hands = rig.hands;
  const mirror = scene.useRightHandedSystem ? -1 : 1;
  let position: Vector3, screen: Vector3, top: Vector3;
  if (spec.phone === 'ear') {
    const side = spec.mainSide ?? -1;
    position = at(hands[side > 0 ? 0 : 1] ?? null).add(new Vector3(side * mirror * earOffset.x, earOffset.y, earOffset.z));
    screen = new Vector3(side * mirror * 0.99, 0, 0.1); top = new Vector3(0, 0.99, -0.12);
  } else {
    position = at(hands[0] ?? null).add(at(hands[1] ?? null)).scale(0.5).add(screenOffset);
    screen = new Vector3(0, 0.78, -0.63); top = new Vector3(0, 0.63, 0.78);
  }
  rig.phone.position.copyFrom(position);
  // En el modelo la pantalla mira hacia `phoneScreenSign` sobre Z: se gira para que mire hacia `screen` y su parte de arriba hacia `top`.
  rig.phone.rotationQuaternion = Quaternion.FromLookDirectionLH(screen.scale(phoneScreenSign), top);
}
