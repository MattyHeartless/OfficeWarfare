import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Material } from '@babylonjs/core/Materials/material';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

interface Slice { batch: Batch; start: number; length: number }
interface Batch { mesh: Mesh; rest: Float32Array; positions: Float32Array; dirty: boolean }
interface Part { node: TransformNode; meshes: (Mesh | InstancedMesh)[]; slices: Slice[]; rest: number[]; state: 'merged' | 'loose' | 'hidden' }

/** El cargador glTF repite algunas piezas como instancias: la geometría y el material son los del original. */
const sourceOf = (mesh: Mesh | InstancedMesh) => mesh instanceof InstancedMesh ? mesh.sourceMesh : mesh;

/** Posición, giro y tamaño de una pieza, para saber si se movió de su sitio. */
const placement = (node: TransformNode) => {
  const { position: p, scaling: s, rotation: r, rotationQuaternion: q } = node;
  return [p.x, p.y, p.z, s.x, s.y, s.z, ...(q ? [q.x, q.y, q.z, q.w] : [r.x, r.y, r.z, 2])];
};

/**
 * Dibuja juntas, una vez por material, las piezas rígidas que cuelgan de `root` (el teclado son más de cien).
 * Las piezas siguen existiendo: la que se mueve se dibuja sola y la que se apaga desaparece también del conjunto,
 * así que las teclas pueden seguir saltando y regresando. Hay que llamar `sync()` antes de dibujar cada cuadro.
 */
export function batchRigidParts(root: TransformNode) {
  const groups = new Map<string, { material: Material; kinds: string; items: { part: Part; data: VertexData }[] }>();
  root.computeWorldMatrix(true);
  const toRoot = Matrix.Invert(root.getWorldMatrix());
  const parts: Part[] = [];
  for (const node of root.getChildTransformNodes(true)) {
    if (!node.isEnabled(false)) continue;
    const meshes = [node, ...node.getChildMeshes(false)].filter((item): item is Mesh | InstancedMesh => (item instanceof Mesh || item instanceof InstancedMesh) && item.getTotalVertices() > 0 && !item.skeleton && !!sourceOf(item).material && item.isEnabled(false));
    if (!meshes.length) continue;
    const part: Part = { node, meshes, slices: [], rest: placement(node), state: 'merged' };
    parts.push(part);
    for (const mesh of meshes) {
      const source = sourceOf(mesh), material = source.material!;
      const kinds = source.getVerticesDataKinds().sort().join();
      const key = `${material.uniqueId}|${kinds}`;
      let group = groups.get(key);
      if (!group) { group = { material, kinds, items: [] }; groups.set(key, group); }
      const data = VertexData.ExtractFromMesh(source, true, true);
      data.transform(mesh.computeWorldMatrix(true).multiply(toRoot));
      group.items.push({ part, data });
    }
  }
  const batches: Batch[] = [...groups.values()].map((group, index) => {
    const [first, ...others] = group.items;
    const data = first!.data;
    const lengths = group.items.map((item) => item.data.positions!.length);
    if (others.length) data.merge(others.map((item) => item.data), true);
    const mesh = new Mesh(`conjunto-${root.name}-${index}`, root.getScene());
    data.applyToMesh(mesh, true);
    const source = sourceOf(first!.part.meshes[0]!);
    mesh.parent = root; mesh.material = group.material; mesh.isPickable = false;
    mesh.receiveShadows = source.receiveShadows; mesh.layerMask = source.layerMask;
    mesh.sideOrientation = source.sideOrientation; mesh.alwaysSelectAsActiveMesh = true;
    const rest = new Float32Array(mesh.getVerticesData(VertexBuffer.PositionKind)!);
    const batch: Batch = { mesh, rest, positions: rest.slice(), dirty: false };
    let start = 0;
    group.items.forEach((item, i) => { item.part.slices.push({ batch, start, length: lengths[i]! }); start += lengths[i]!; });
    return batch;
  });
  for (const part of parts) for (const mesh of part.meshes) mesh.isVisible = false;

  const sync = () => {
    for (const part of parts) {
      const state = !part.node.isEnabled(false) ? 'hidden' : placement(part.node).some((value, i) => Math.abs(value - part.rest[i]!) > 1e-5) ? 'loose' : 'merged';
      if (state === part.state) continue;
      if ((state === 'merged') !== (part.state === 'merged')) for (const { batch, start, length } of part.slices) {
        if (state === 'merged') batch.positions.set(batch.rest.subarray(start, start + length), start);
        else batch.positions.fill(0, start, start + length);
        batch.dirty = true;
      }
      for (const mesh of part.meshes) mesh.isVisible = state !== 'merged';
      part.state = state;
    }
    for (const batch of batches) if (batch.dirty) { batch.mesh.updateVerticesData(VertexBuffer.PositionKind, batch.positions); batch.dirty = false; }
  };
  return { sync, pieces: parts.length, draws: batches.length };
}
