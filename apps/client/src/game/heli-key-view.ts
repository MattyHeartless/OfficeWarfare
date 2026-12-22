import { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { MapState } from '@office/protocol';

/** La llave del helicóptero tirada: dorada, flotando, con un haz de luz para verla de lejos. Solo presentación. */
export function createHeliKeyView(scene: Scene) {
  const gold = new StandardMaterial('heli-key-gold', scene); gold.diffuseColor = new Color3(1, 0.75, 0.15); gold.emissiveColor = new Color3(0.55, 0.38, 0.05);
  const glow = new StandardMaterial('heli-key-beam', scene); glow.emissiveColor = new Color3(1, 0.85, 0.3); glow.disableLighting = true; glow.alpha = 0.16; glow.backFaceCulling = false;
  const root = new TransformNode('heli-key', scene), body = new TransformNode('heli-key-body', scene); body.parent = root;
  const add = (mesh: Mesh, x: number, y: number) => { mesh.parent = body; mesh.position.set(x, y, 0); mesh.material = gold; mesh.isPickable = false; return mesh; };
  add(MeshBuilder.CreateTorus('heli-key-ring', { diameter: 0.34, thickness: 0.09, tessellation: 20 }, scene), -0.26, 0).rotation.x = Math.PI / 2;
  add(MeshBuilder.CreateBox('heli-key-shaft', { width: 0.5, height: 0.08, depth: 0.08 }, scene), 0.15, 0);
  add(MeshBuilder.CreateBox('heli-key-tooth-a', { width: 0.08, height: 0.16, depth: 0.07 }, scene), 0.36, -0.1);
  add(MeshBuilder.CreateBox('heli-key-tooth-b', { width: 0.07, height: 0.11, depth: 0.07 }, scene), 0.22, -0.08);
  const beam = MeshBuilder.CreateCylinder('heli-key-beam', { height: 6, diameter: 0.45, tessellation: 10, cap: Mesh.NO_CAP }, scene);
  beam.parent = root; beam.position.y = 3; beam.material = glow; beam.isPickable = false;
  root.setEnabled(false);
  return {
    update(key: MapState['key'], now: number) {
      const lying = !!key && !key.holder;
      root.setEnabled(lying);
      if (!lying) return;
      root.position.set(key.x, key.y, key.z);
      body.position.y = 0.8 + Math.sin(now / 500) * 0.08; body.rotation.y = now / 700;
    },
    dispose() { root.dispose(false, false); gold.dispose(); glow.dispose(); }
  };
}
