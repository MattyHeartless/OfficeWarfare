import type { Scene } from '@babylonjs/core/scene';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/instancedMesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { grenadeConfig, jugConfig } from '@office/game-config';
import type { GrenadeState } from '@office/protocol';
import type { BoxCollider } from '@office/game-config';
import { blastWalls, crossesWall, clearance, awayFromWalls, vertexLimits, clippedPositions } from './blast-walls';
import { crearAguaGarrafon } from './aguaGarrafon.js';
import { explosionAgua } from './explosionAgua.js';
import { crearPantallaMojada } from './pantallaMojada.js';
import jugUrl from '../../../../assets/optimized/effects/garrafon/OWGarrafon.glb?url';

type Point = { x: number; y: number; z: number };
const scale = 0.8, pool = 4;

/** Presentación del garrafón: vuelo con agua dentro, salpicadura y pantalla mojada. Quién queda mojado lo decide el servidor. */
export async function createJugEffects(scene: Scene, camera: Camera, emit: (name: string, source: Point) => void, solids: () => readonly BoxCollider[] = () => []) {
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(jugUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  const visuals = Array.from({ length: pool }, (_, i) => {
    const instance = container.instantiateModelsToScene((name) => `jug-live-${i}-${name}`, false);
    const pivot = new TransformNode(`virtual-jug-${i}`, scene);
    for (const node of instance.rootNodes) (node as TransformNode).parent = pivot;
    for (const group of instance.animationGroups) group.stop();
    pivot.scaling.setAll(scale);
    const nodes = pivot.getDescendants();
    const broken = nodes.find((n) => n.name.endsWith('-Rotura')) as TransformNode | undefined;
    const waterNode = nodes.find((n) => n.name.endsWith('-Agua'));
    const body = nodes.find((n) => n.name.endsWith('-Cuerpo'));
    if (body instanceof Mesh) body.alphaIndex = 2;
    const water = waterNode ? crearAguaGarrafon({ Mesh, VertexData, VertexBuffer, Vector3, Matrix, PBRMaterial, Color3 }, scene, waterNode) : null;
    pivot.setEnabled(false);
    // Pose entera: al reusar el garrafón hay que quitarle lo que dejó la animación de romperse.
    const rest = (nodes.filter((n) => n instanceof TransformNode) as TransformNode[])
      .map((node) => ({ node, position: node.position.clone(), scaling: node.scaling.clone(), quaternion: node.rotationQuaternion?.clone() ?? null }));
    const restore = () => { for (const r of rest) { r.node.position.copyFrom(r.position); r.node.scaling.copyFrom(r.scaling); if (r.quaternion) r.node.rotationQuaternion?.copyFrom(r.quaternion); } };
    return { restore, pivot, broken, water, explode: instance.animationGroups.find((g: AnimationGroup) => g.name.includes('Explode')) ?? null, id: -1, bounces: 0, exploded: false, age: 1 };
  });
  const splashes: ReturnType<typeof explosionAgua>[] = [];
  const wetScreen = crearPantallaMojada({ PostProcess, ShaderStore }, camera);
  let lastWet = -1;
  return {
    update(list: readonly GrenadeState[], dt: number, hand: { owner: string; point: Point } | null = null) {
      const seen = new Set<number>();
      for (const g of list) {
        seen.add(g.id);
        let v = visuals.find((x) => x.id === g.id);
        if (!v) {
          v = visuals.find((x) => x.id === -1); if (!v) continue;
          v.id = g.id; v.bounces = g.bounces; v.exploded = false; v.explode?.stop(); v.restore(); v.broken?.setEnabled(false);
          v.pivot.setEnabled(true); v.pivot.rotation.setAll(0);
          // Tu propio lanzamiento arranca en tu mano.
          const from = hand && hand.owner === g.owner ? hand.point : g.position;
          v.age = from === g.position ? 1 : 0; v.pivot.position.set(from.x, from.y, from.z); v.water?.reiniciar();
          emit('jug_throw', g.position);
        }
        if (g.exploded) {
          if (v.exploded) continue;
          v.pivot.scaling.setAll(scale);
          v.exploded = true;
          const floor = g.position.y - grenadeConfig.radius;
          // Ni los pedazos ni el agua cruzan paredes, puertas o losas.
          const walls = blastWalls(g.position, solids(), jugConfig.blastRadius + 2);
          const shown = awayFromWalls({ x: g.position.x, y: g.position.y + 0.2, z: g.position.z }, walls, 0.55);
          v.pivot.rotation.setAll(0); v.pivot.position.set(shown.x, floor + 0.22 * scale, shown.z);
          const limits = {
            choca: (from: Point, to: Point) => crossesWall(from, to, walls),
            libre: (point: Point, max: number) => clearance(point, walls, max),
            recorte: (center: Point, unit: ArrayLike<number>, reach: number) => vertexLimits({ x: center.x, y: center.y + 0.4, z: center.z }, unit, walls, reach, true),
            recortar: clippedPositions
          };
          v.broken?.setEnabled(true); v.explode?.start(false);
          splashes.push(explosionAgua({ StandardMaterial, MeshBuilder, DynamicTexture, Mesh, Color3, Vector3, VertexBuffer }, scene, new Vector3(shown.x, g.position.y, shown.z), { radio: jugConfig.blastRadius, suelo: floor, paredes: limits }));
          emit('jug_explode', g.position);
          continue;
        }
        if (g.bounces > v.bounces) { v.bounces = g.bounces; v.water?.agitar(0.8); emit('jug_bounce', g.position); emit('jug_slosh', g.position); }
        const k = 1 - Math.exp(-18 * dt);
        v.pivot.position.x += (g.position.x - v.pivot.position.x) * k; v.pivot.position.y += (g.position.y - v.pivot.position.y) * k; v.pivot.position.z += (g.position.z - v.pivot.position.z) * k;
        if (Math.hypot(g.velocity.x, g.velocity.y, g.velocity.z) > 0.6) { v.pivot.rotation.x += 7 * dt; v.pivot.rotation.z += 4 * dt; }
        v.age += dt; v.pivot.scaling.setAll(scale * (0.6 + 0.4 * Math.min(1, v.age / 0.3)));
        v.water?.update(dt);
      }
      for (const v of visuals) if (v.id !== -1 && !seen.has(v.id)) { v.id = -1; v.pivot.setEnabled(false); v.explode?.stop(); }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const fx = splashes[i]!; fx.update(dt);
        if (fx.terminado) { fx.dispose(); splashes.splice(i, 1); }
      }
    },
    /** Moja la pantalla una sola vez por cada explosión que te alcanzó. */
    wet(state: { tick: number; strength: number } | null) {
      if (!state || state.tick === lastWet) return;
      lastWet = state.tick;
      wetScreen.mojar(state.strength, jugConfig.wetSeconds);
    },
    dispose() { for (const fx of splashes) fx.dispose(); wetScreen.dispose?.(); for (const v of visuals) v.pivot.dispose(); container.dispose(); }
  };
}
export type JugEffects = Awaited<ReturnType<typeof createJugEffects>>;
