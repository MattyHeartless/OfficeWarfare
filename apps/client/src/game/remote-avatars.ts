import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { ArenaPlayer } from '@office/protocol';
interface Avatar { root: TransformNode; torso: Mesh; head: Mesh; legs: Mesh[]; label: Mesh; labelMaterial: StandardMaterial; texture: DynamicTexture; text: string }
const colors = ['#df956b', '#b5c77c', '#71aebf', '#d2af5a', '#c37c85', '#92b3a5', '#baad92', '#d8c89f'];
/** Avatares provisionales originales; no sustituyen el rig/GLB de fase 5. */
export class RemoteAvatars {
  private avatars = new Map<string, Avatar>();
  private materials = new Map<string, StandardMaterial>();
  constructor(private readonly scene: Scene, private readonly shadows: ShadowGenerator) {}
  private material(color: string) {
    let mat = this.materials.get(color);
    if (!mat) { mat = new StandardMaterial(`avatar-${color}`, this.scene); mat.diffuseColor = Color3.FromHexString(color); mat.specularColor = Color3.Black(); this.materials.set(color, mat); }
    return mat;
  }
  private create(player: ArenaPlayer): Avatar {
    const root = new TransformNode(`avatar-${player.id}`, this.scene);
    const box = (name: string, w: number, h: number, d: number, x: number, y: number, color: string) => {
      const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
      mesh.parent = root; mesh.position.set(x, y, 0); mesh.material = this.material(color); this.shadows.addShadowCaster(mesh); return mesh;
    };
    const torso = box('jacket', 0.52, 0.62, 0.3, 0, 1.07, colors[player.slot] ?? colors[0]!);
    box('arm-left', 0.14, 0.58, 0.17, -0.33, 1.02, '#e6c9a6');
    box('arm-right', 0.14, 0.58, 0.17, 0.33, 1.02, '#e6c9a6');
    const tie = box('tie', 0.09, 0.4, 0.035, 0, 1.1, '#25444b'); tie.position.z = 0.17;
    const legs = [-0.16, 0.16].map((x) => box('leg', 0.19, 0.7, 0.22, x, 0.38, '#2a414b'));
    const head = MeshBuilder.CreateSphere('head', { diameter: 0.39, segments: 4 }, this.scene);
    head.parent = root; head.position.y = 1.6; head.material = this.material('#e6c9a6'); this.shadows.addShadowCaster(head);
    const hair = box('hair', 0.36, 0.15, 0.32, 0, 1.76, '#3f3933');
    const label = MeshBuilder.CreatePlane('player-name', { width: 1.5, height: 0.3 }, this.scene);
    label.parent = root; label.position.y = 2.07; label.billboardMode = 7;
    const texture = new DynamicTexture('player-name', { width: 512, height: 128 }, this.scene, false);
    const labelMaterial = new StandardMaterial('player-label', this.scene); labelMaterial.diffuseTexture = texture;
    labelMaterial.emissiveColor = Color3.White(); labelMaterial.backFaceCulling = false; label.material = labelMaterial;
    hair.metadata = { originalY: hair.position.y };
    return { root, torso, head, legs, label, labelMaterial, texture, text: '' };
  }
  update(players: readonly ArenaPlayer[], ownId: string, nowSeconds: number) {
    const ids = new Set(players.filter((p) => p.id !== ownId).map((p) => p.id));
    for (const [id, avatar] of this.avatars) if (!ids.has(id)) { this.destroy(avatar); this.avatars.delete(id); }
    for (const player of players) {
      if (player.id === ownId) continue;
      let avatar = this.avatars.get(player.id);
      if (!avatar) { avatar = this.create(player); this.avatars.set(player.id, avatar); }
      avatar.root.setEnabled(player.combat.alive);
      const p = player.state.position;
      avatar.root.position.set(p.x, p.y, p.z); avatar.root.rotation.y = player.yaw;
      avatar.root.scaling.y = player.state.crouched ? 0.6 : 1;
      const speed = Math.hypot(player.state.velocity.x, player.state.velocity.z);
      avatar.legs.forEach((leg, index) => { leg.rotation.x = player.state.grounded ? Math.sin(nowSeconds * 10 + index * Math.PI) * Math.min(speed / 12, 0.4) : 0.2; });
      avatar.head.rotation.x = player.pitch;
      avatar.torso.visibility = player.connected ? 1 : 0.5;
      const text = `${player.name}${player.connected ? '' : ' · reconectando'}`;
      if (text !== avatar.text) { avatar.texture.drawText(text, null, 82, 'bold 40px sans-serif', '#f3f3d9', '#173337', true); avatar.text = text; }
    }
  }
  private destroy(avatar: Avatar) {
    for (const mesh of avatar.root.getChildMeshes()) this.shadows.removeShadowCaster(mesh);
    avatar.root.dispose(); avatar.labelMaterial.dispose(); avatar.texture.dispose();
  }
  get count() { return this.avatars.size; }
  dispose() { for (const avatar of this.avatars.values()) this.destroy(avatar); this.avatars.clear(); for (const mat of this.materials.values()) mat.dispose(); this.materials.clear(); }
}
