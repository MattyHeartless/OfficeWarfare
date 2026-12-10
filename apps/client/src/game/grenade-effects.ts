import { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { grenadeConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { blastWalls, crossesWall, freeDistance, awayFromWalls, vertexLimits, clippedPositions } from './blast-walls';
import type { GrenadeState } from '@office/protocol';
import { mugModelUrl } from '../assets/weapon-resources';
type Point = { x: number; y: number; z: number };

/** La taza real mide 11 cm; se agranda para que se vea al volar. */
const mugScale = 2.5, dropPool = 96, dropsPerBlast = 60, puddlePool = 6, puddleSeconds = 4;
interface Visual { pivot: TransformNode; explode: AnimationGroup | null; position: Vector3; velocity: Vector3; bounces: number; exploded: boolean; spin: Vector3; id: number; free: boolean; age: number; restore: () => void }
interface Drop { mesh: Mesh; velocity: Vector3; life: number; landed: boolean; floorY: number; walls: readonly BoxCollider[] }
interface Puddle { mesh: Mesh; unit: number[]; age: number; active: boolean }
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Presentación pura de las tazas granada: vuelo, rebote y explosión de café. El daño lo decide el servidor. */
export async function createGrenadeEffects(scene: Scene, emit: (name: string, source: Point) => void, solids: () => readonly BoxCollider[] = () => []) {
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(mugModelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  const visuals: Visual[] = [];
  for (let i = 0; i < grenadeConfig.maxActive; i++) {
    const instance = container.instantiateModelsToScene((name) => `${name}-mug-${i}`, false);
    const pivot = new TransformNode(`virtual-mug-${i}`, scene);
    for (const node of instance.rootNodes) (node as TransformNode).parent = pivot;
    for (const group of instance.animationGroups) group.stop();
    pivot.scaling.setAll(mugScale); pivot.setEnabled(false);
    // Pose entera: el primer cuadro de Explode ya es la taza rota, así que no se puede "rebobinar" la animación.
    const rest = pivot.getDescendants().filter((n): n is TransformNode => n instanceof TransformNode)
      .map((node) => ({ node, position: node.position.clone(), scaling: node.scaling.clone(), quaternion: node.rotationQuaternion?.clone() ?? null }));
    const restore = () => { for (const r of rest) { r.node.position.copyFrom(r.position); r.node.scaling.copyFrom(r.scaling); if (r.quaternion) r.node.rotationQuaternion?.copyFrom(r.quaternion); } };
    visuals.push({ age: 1, restore, pivot, explode: instance.animationGroups.find((g) => g.name.startsWith('Explode')) ?? null, position: Vector3.Zero(), velocity: Vector3.Zero(), bounces: 0, exploded: false, spin: Vector3.Zero(), id: -1, free: true });
  }
  // Gotas de café: esferas pequeñas con gravedad que se aplastan al caer.
  const coffee = new StandardMaterial('virtual-coffee', scene); coffee.diffuseColor = new Color3(0.23, 0.12, 0.05); coffee.specularColor = new Color3(0.3, 0.2, 0.1);
  const drops: Drop[] = Array.from({ length: dropPool }, (_, i) => {
    const mesh = MeshBuilder.CreateSphere(`virtual-coffee-drop-${i}`, { diameter: 0.07, segments: 5 }, scene);
    mesh.material = coffee; mesh.isPickable = false; mesh.setEnabled(false); return { mesh, velocity: Vector3.Zero(), life: 0, landed: false, floorY: 0, walls: [] };
  });
  let dropCursor = 0;
  // Onda de la explosión: esfera de café que crece hasta ~60 % del radio de daño y se desvanece, más un aro en el piso.
  const blastMaterial = new StandardMaterial('virtual-blast', scene); blastMaterial.emissiveColor = new Color3(1, 0.62, 0.25); blastMaterial.disableLighting = true; blastMaterial.backFaceCulling = false;
  const ringMaterial = new StandardMaterial('virtual-blast-ring', scene); ringMaterial.emissiveColor = new Color3(0.55, 0.32, 0.14); ringMaterial.disableLighting = true; ringMaterial.backFaceCulling = false;
  const blasts = Array.from({ length: 6 }, (_, i) => {
    const sphere = MeshBuilder.CreateSphere(`virtual-blast-${i}`, { diameter: 2, segments: 12, updatable: true }, scene); sphere.alwaysSelectAsActiveMesh = true; sphere.material = blastMaterial.clone(`virtual-blast-m-${i}`); sphere.isPickable = false; sphere.setEnabled(false);
    // El disco se acuesta en los propios vértices, para recortarlos en coordenadas del mapa.
    const ring = MeshBuilder.CreateDisc(`virtual-blast-ring-${i}`, { radius: 1, tessellation: 40, updatable: true }, scene); ring.rotation.x = Math.PI / 2; ring.bakeCurrentTransformIntoVertices(); ring.alwaysSelectAsActiveMesh = true; ring.material = ringMaterial.clone(`virtual-blast-ring-m-${i}`); ring.isPickable = false; ring.setEnabled(false);
    const shape = (mesh: Mesh) => { const unit = Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!); return { mesh, unit, limits: [] as number[], out: new Float32Array(unit.length) }; };
    return { sphere, ring, ball: shape(sphere), floor: shape(ring), age: 0, active: false };
  });
  let blastCursor = 0; const blastSeconds = 0.45, blastReach = grenadeConfig.blastRadius * 0.6;
  // Charco: mancha irregular que crece y se desvanece.
  const texture = new DynamicTexture('virtual-puddle', { width: 256, height: 256 }, scene, true);
  const context = texture.getContext() as unknown as CanvasRenderingContext2D;
  const blob = (x: number, y: number, r: number) => { context.beginPath(); context.arc(x, y, r, 0, Math.PI * 2); context.fill(); };
  context.fillStyle = 'rgba(60,32,14,0.95)'; blob(128, 128, 64);
  for (let i = 0; i < 22; i++) { const a = Math.random() * Math.PI * 2, d = rand(36, 70); blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rand(9, 26)); }
  context.fillStyle = 'rgba(90,50,22,0.9)'; for (let i = 0; i < 28; i++) { const a = Math.random() * Math.PI * 2, d = rand(84, 122); blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rand(2, 7)); }
  texture.hasAlpha = true; texture.update();
  const puddleMaterial = new StandardMaterial('virtual-puddle', scene);
  puddleMaterial.diffuseTexture = texture; puddleMaterial.useAlphaFromDiffuseTexture = true; puddleMaterial.specularColor = Color3.Black(); puddleMaterial.zOffset = -2; puddleMaterial.backFaceCulling = false;
  const puddles: Puddle[] = Array.from({ length: puddlePool }, (_, i) => {
    const mesh = MeshBuilder.CreateGround(`virtual-puddle-${i}`, { width: 2.4, height: 2.4, subdivisions: 12, updatable: true }, scene);
    mesh.material = puddleMaterial; mesh.isPickable = false; mesh.setEnabled(false); return { mesh, unit: Array.from(mesh.getVerticesData(VertexBuffer.PositionKind)!), age: 0, active: false };
  });
  let puddleCursor = 0;

  let lastTick = -1, thrown = 0, exploded = 0;
  const blast = (v: Visual) => {
    v.exploded = true; exploded++; v.velocity.setAll(0);
    const p = v.position, floorY = p.y - grenadeConfig.radius;
    // Nada del estallido cruza paredes, puertas ni losas.
    const walls = blastWalls(p, solids(), grenadeConfig.blastRadius + 1);
    const shown = awayFromWalls({ x: p.x, y: p.y + 0.2, z: p.z }, walls, 0.3);
    v.pivot.rotation.set(0, v.pivot.rotation.y, 0); v.pivot.position.set(shown.x, floorY + 0.055 * mugScale, shown.z);
    if (v.explode) v.explode.start(false);
    for (let i = 0; i < dropsPerBlast; i++) {
      const drop = drops[dropCursor++ % dropPool]!, a = rand(0, Math.PI * 2), speed = rand(3, 11);
      drop.mesh.position.set(p.x, floorY + 0.15, p.z); drop.mesh.scaling.setAll(rand(0.7, 1.6));
      drop.velocity.set(Math.cos(a) * speed, rand(3, 8), Math.sin(a) * speed); drop.life = 0; drop.landed = false; drop.floorY = floorY + 0.03; drop.walls = walls; drop.mesh.setEnabled(true);
    }
    const wave = blasts[blastCursor++ % blasts.length]!;
    const middle = p.y + freeDistance(p, { x: 0, y: 1, z: 0 }, walls, 0.6 - grenadeConfig.radius);
    wave.sphere.position.set(p.x, middle, p.z); wave.ring.position.set(p.x, floorY + 0.03, p.z);
    wave.ball.limits = vertexLimits({ x: p.x, y: middle, z: p.z }, wave.ball.unit, walls, blastReach, false);
    wave.floor.limits = vertexLimits({ x: p.x, y: middle, z: p.z }, wave.floor.unit, walls, grenadeConfig.blastRadius, true);
 wave.age = 0; wave.active = true; wave.sphere.setEnabled(true); wave.ring.setEnabled(true);
    const puddle = puddles[puddleCursor++ % puddlePool]!;
    puddle.mesh.position.set(p.x, floorY + 0.012, p.z); puddle.mesh.scaling.setAll(0.05);
    // La mancha gira al azar y se recorta contra las paredes.
    const turn = rand(0, Math.PI * 2), turned = puddle.unit.slice();
    for (let i = 0; i < turned.length; i += 3) { const x = puddle.unit[i]!, z = puddle.unit[i + 2]!; turned[i] = x * Math.cos(turn) + z * Math.sin(turn); turned[i + 2] = z * Math.cos(turn) - x * Math.sin(turn); }
    const limits = vertexLimits({ x: p.x, y: p.y + 0.2, z: p.z }, turned, walls, 2, true);
    puddle.mesh.updateVerticesData(VertexBuffer.PositionKind, clippedPositions(turned, limits, 1, true, new Float32Array(turned.length)));
    puddle.mesh.visibility = 1; puddle.age = 0; puddle.active = true; puddle.mesh.setEnabled(true);
    emit('explode', { x: p.x, y: p.y, z: p.z });
  };

  return {
    /** `list` es lo que manda el servidor; `tick` cambia cada vez que llega un snapshot nuevo. */
    update(list: readonly GrenadeState[], tick: number, dt: number, hand: { owner: string; point: Point } | null = null) {
      const fresh = tick !== lastTick; lastTick = tick;
      const seen = new Set<number>();
      for (const g of list) {
        seen.add(g.id);
        let v = visuals.find((x) => !x.free && x.id === g.id), born = false;
        if (!v) {
          v = visuals.find((x) => x.free); if (!v) continue;
          v.free = false; v.id = g.id; v.exploded = false; v.bounces = g.bounces; v.pivot.setEnabled(true); v.explode?.stop(); v.restore();
          // Tu propio lanzamiento arranca en tu mano; las correcciones del servidor lo llevan a su trayectoria.
          const from = hand && hand.owner === g.owner ? hand.point : g.position;
          born = true; v.age = from === g.position ? 1 : 0; v.velocity.set(g.velocity.x, g.velocity.y, g.velocity.z);
          v.position.set(from.x, from.y, from.z); v.spin.set(rand(8, 14), rand(-4, 4), rand(6, 12)); v.pivot.rotation.setAll(0);
          thrown++; emit('throw', { x: v.position.x, y: v.position.y, z: v.position.z });
        }
        if (g.exploded) { if (!v.exploded) { v.position.set(g.position.x, g.position.y, g.position.z); blast(v); } continue; }
        if (g.bounces > v.bounces) { v.bounces = g.bounces; emit('bounce', { x: v.position.x, y: v.position.y, z: v.position.z }); }
        if (born) { /* en su primer cuadro se queda donde nace */ } else if (fresh) {
          // Un snapshot nuevo corrige la posición; entre snapshots se avanza con la misma física del servidor.
          v.position.x += (g.position.x - v.position.x) * 0.6; v.position.y += (g.position.y - v.position.y) * 0.6; v.position.z += (g.position.z - v.position.z) * 0.6;
          v.velocity.set(g.velocity.x, g.velocity.y, g.velocity.z);
        } else { v.velocity.y += grenadeConfig.gravity * dt; v.position.addInPlace(v.velocity.scale(dt)); }
        const moving = v.velocity.length() > 0.6;
        // Nace del tamaño que tenía en la mano y crece enseguida para verse a distancia.
        v.age += dt; v.pivot.scaling.setAll(mugScale * (0.35 + 0.65 * Math.min(1, v.age / 0.3)));
        v.pivot.position.copyFrom(v.position);
        if (moving) v.pivot.rotation.set(v.pivot.rotation.x + v.spin.x * dt, v.pivot.rotation.y + v.spin.y * dt, v.pivot.rotation.z + v.spin.z * dt);
        else { const k = 1 - Math.exp(-10 * dt); v.pivot.rotation.x -= v.pivot.rotation.x * k; v.pivot.rotation.z -= v.pivot.rotation.z * k; v.pivot.position.y -= grenadeConfig.radius - 0.055 * mugScale; }
      }
      for (const v of visuals) if (!v.free && !seen.has(v.id)) { v.free = true; v.id = -1; v.pivot.setEnabled(false); v.explode?.stop(); }
      for (const drop of drops) {
        if (!drop.mesh.isEnabled()) continue;
        drop.life += dt;
        if (!drop.landed) {
          drop.velocity.y -= 14 * dt;
          const next = drop.mesh.position.add(drop.velocity.scale(dt));
          // Al chocar con una pared la gota se queda de este lado y cae.
          if (crossesWall(drop.mesh.position, next, drop.walls)) { drop.velocity.x = 0; drop.velocity.z = 0; drop.velocity.y = Math.min(0, drop.velocity.y); }
          else drop.mesh.position.copyFrom(next);
          if (drop.velocity.y < 0 && drop.mesh.position.y <= drop.floorY) { drop.landed = true; drop.mesh.position.y = drop.floorY; drop.mesh.scaling.y *= 0.25; drop.life = 1.5; }
          else if (drop.life > 2) drop.mesh.setEnabled(false);
        } else if (drop.life > 3.2) drop.mesh.setEnabled(false);
      }
      for (const wave of blasts) {
        if (!wave.active) continue;
        wave.age += dt; const k = Math.min(1, wave.age / blastSeconds), grow = 1 - (1 - k) ** 3;
        if (k >= 1) { wave.active = false; wave.sphere.setEnabled(false); wave.ring.setEnabled(false); continue; }
        wave.sphere.updateVerticesData(VertexBuffer.PositionKind, clippedPositions(wave.ball.unit, wave.ball.limits, 0.3 + grow * (blastReach - 0.3), false, wave.ball.out)); wave.sphere.visibility = 0.55 * (1 - k) ** 1.5;
        wave.ring.updateVerticesData(VertexBuffer.PositionKind, clippedPositions(wave.floor.unit, wave.floor.limits, 0.3 + grow * (grenadeConfig.blastRadius - 0.3), true, wave.floor.out)); wave.ring.visibility = 0.6 * (1 - k);
      }
      for (const puddle of puddles) {
        if (!puddle.active) continue;
        puddle.age += dt;
        puddle.mesh.scaling.setAll(Math.min(1, 0.05 + puddle.age / 0.35));
        puddle.mesh.visibility = Math.max(0, Math.min(1, (puddleSeconds - puddle.age) / 1.2));
        if (puddle.age >= puddleSeconds) { puddle.active = false; puddle.mesh.setEnabled(false); }
      }
    },
    clear() {
      for (const v of visuals) { v.free = true; v.id = -1; v.pivot.setEnabled(false); v.explode?.stop(); }
      for (const d of drops) d.mesh.setEnabled(false);
      for (const p of puddles) { p.active = false; p.mesh.setEnabled(false); }
      for (const w of blasts) { w.active = false; w.sphere.setEnabled(false); w.ring.setEnabled(false); }
    },
    stats: () => ({ thrown, exploded, flying: visuals.filter((v) => !v.free && !v.exploded).length, visible: visuals.filter((v) => !v.free).length, drops: drops.filter((d) => d.mesh.isEnabled()).length, puddles: puddles.filter((p) => p.active).length,
      first: (() => { const v = visuals.find((x) => !x.free); return v ? { position: v.position.asArray(), exploded: v.exploded } : null; })() }),
    dispose() { container.dispose(); for (const v of visuals) v.pivot.dispose(false, true); for (const d of drops) d.mesh.dispose(); for (const p of puddles) p.mesh.dispose(); for (const w of blasts) { w.sphere.dispose(); w.ring.dispose(); } blastMaterial.dispose(); ringMaterial.dispose(); coffee.dispose(); puddleMaterial.dispose(); texture.dispose(); }
  };
}
export type GrenadeEffects = Awaited<ReturnType<typeof createGrenadeEffects>>;
