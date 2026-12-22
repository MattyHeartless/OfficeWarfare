import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { ArenaPlayer, PropClone } from '@office/protocol';
import { layoutProps, propTypes } from '@office/simulation';
import { isBalneario } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import towerUrl from '../../../../assets/optimized/environments/prop-hunt/props.glb?url';
import balnearioUrl from '../../../../assets/optimized/environments/balneario/props.glb?url';

interface Part { mesh: Mesh; position: Vector3; rotation: Quaternion; scaling: Vector3 }
interface Disguised { prop: string; root: TransformNode }

/** Objetos repartidos y disfraces. Todos salen de la misma plantilla, así que se ven idénticos. */
export async function createPropView(scene: Scene, mapId: MapId = 'office-tower-props') {
  const balneario = isBalneario(mapId), modelUrl = balneario ? balnearioUrl : towerUrl;
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb' });
  container.addAllToScene();
  const anchor = new TransformNode('prop-coordinate-adapter', scene); anchor.rotation.y = Math.PI;
  for (const root of container.rootNodes) root.parent = anchor;
  const nodes = [...container.transformNodes, ...container.meshes];
  const templates = new Map<string, Part[]>();
  for (const type of propTypes.values()) {
    if (type.id.startsWith('b_') !== balneario) continue;
    const node = nodes.find(n => n.name === type.nodo);
    if (!node) throw new Error(`Falta el objeto ${type.nombre}.`);
    const meshes = [node, ...node.getChildMeshes()].filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
    templates.set(type.id, meshes.map(mesh => {
      const world: Matrix = mesh.computeWorldMatrix(true);
      const position = new Vector3(), rotation = new Quaternion(), scaling = new Vector3();
      world.decompose(scaling, rotation, position);
      return { mesh, position, rotation, scaling };
    }));
  }
  // Las plantillas no se dibujan; solo sus copias.
  for (const mesh of container.meshes) { mesh.isVisible = false; mesh.isPickable = false; mesh.receiveShadows = true; }

  function create(prop: string, name: string): TransformNode {
    const root = new TransformNode(name, scene);
    for (const part of templates.get(prop)!) {
      const copy = part.mesh.createInstance(`${name}-${part.mesh.name}`);
      copy.parent = root; copy.isPickable = false;
      copy.position.copyFrom(part.position); copy.rotationQuaternion = part.rotation.clone(); copy.scaling.copyFrom(part.scaling);
    }
    return root;
  }
  const destroy = (node: TransformNode) => node.dispose(false, false);

  const floors = Array.from({ length: 6 }, (_, i) => new TransformNode(`prop-floor-${i}`, scene));
  let placed: TransformNode[] = [], seed: number | null = null;
  const disguises = new Map<string, Disguised>();
  const clones = new Map<number, TransformNode>();

  return {
    /** Vuelve a repartir solo cuando cambia la semilla. */
    layout(next: number) {
      if (next === seed) return;
      seed = next;
      for (const node of placed) destroy(node);
      placed = layoutProps(next, mapId).map((item, index) => {
        const root = create(item.prop, `placed-${index}`);
        root.parent = floors[item.floor]!;
        root.position.set(item.position.x, item.position.y, item.position.z);
        root.rotation.y = item.yaw;
        return root;
      });
    },
    showFloors(y: number) {
      const floor = Math.max(0, Math.min(5, Math.floor((y + 0.4) / 3.6)));
      floors.forEach((root, i) => root.setEnabled(Math.abs(i - floor) <= 1));
    },
    /** `own` usa la posición predicha para que el disfraz propio no vaya con retraso. */
    disguises(players: readonly ArenaPlayer[]) {
      const seen = new Set<string>();
      for (const player of players) {
        if (!player.disguise || !player.combat.alive) continue;
        seen.add(player.id);
        let item = disguises.get(player.id);
        if (item && item.prop !== player.disguise.prop) { destroy(item.root); item = undefined; }
        if (!item) { item = { prop: player.disguise.prop, root: create(player.disguise.prop, `disguise-${player.id}`) }; disguises.set(player.id, item); }
        const p = player.state.position;
        item.root.position.set(p.x, p.y, p.z); item.root.rotation.y = player.disguise.yaw;
      }
      for (const [id, item] of disguises) if (!seen.has(id)) { destroy(item.root); disguises.delete(id); }
    },
    /** Los señuelos no se mueven: se crean al aparecer y se quitan cuando los deshacen. */
    clones(list: readonly PropClone[]) {
      const seen = new Set<number>();
      for (const clone of list) {
        seen.add(clone.id);
        if (clones.has(clone.id)) continue;
        const root = create(clone.prop, `clone-${clone.id}`);
        root.position.set(clone.position.x, clone.position.y, clone.position.z); root.rotation.y = clone.yaw;
        clones.set(clone.id, root);
      }
      for (const [id, root] of clones) if (!seen.has(id)) { destroy(root); clones.delete(id); }
    },
    snapshot: () => ({ seed, placed: placed.length, disguises: [...disguises].map(([id, d]) => ({ id, prop: d.prop })) }),
    dispose() { for (const node of placed) destroy(node); for (const d of disguises.values()) destroy(d.root); for (const root of clones.values()) destroy(root); for (const f of floors) f.dispose(); container.dispose(); anchor.dispose(); }
  };
}
export type PropView = Awaited<ReturnType<typeof createPropView>>;
