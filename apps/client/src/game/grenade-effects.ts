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
import type { GrenadeState } from '@office/protocol';
import { mugModelUrl } from '../assets/weapon-resources';
import type { CombatAudio } from './combat-audio';

/** La taza real mide 11 cm; se agranda para que se vea al volar. */
const mugScale = 2.5, dropPool = 96, dropsPerBlast = 28, puddlePool = 6, puddleSeconds = 4;
interface Visual { pivot: TransformNode; explode: AnimationGroup | null; position: Vector3; velocity: Vector3; bounces: number; exploded: boolean; spin: Vector3; id: number; free: boolean }
interface Drop { mesh: Mesh; velocity: Vector3; life: number; landed: boolean; floorY: number }
interface Puddle { mesh: Mesh; age: number; active: boolean }
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Presentación pura de las tazas granada: vuelo, rebote y explosión de café. El daño lo decide el servidor. */
export async function createGrenadeEffects(scene: Scene, audio: CombatAudio) {
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(mugModelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  const visuals: Visual[] = [];
  for (let i = 0; i < grenadeConfig.maxActive; i++) {
    const instance = container.instantiateModelsToScene((name) => `${name}-mug-${i}`, false);
    const pivot = new TransformNode(`virtual-mug-${i}`, scene);
    for (const node of instance.rootNodes) (node as TransformNode).parent = pivot;
    for (const group of instance.animationGroups) group.stop();
    pivot.scaling.setAll(mugScale); pivot.setEnabled(false);
    visuals.push({ pivot, explode: instance.animationGroups.find((g) => g.name.startsWith('Explode')) ?? null, position: Vector3.Zero(), velocity: Vector3.Zero(), bounces: 0, exploded: false, spin: Vector3.Zero(), id: -1, free: true });
  }
  // Gotas de café: esferas pequeñas con gravedad que se aplastan al caer.
  const coffee = new StandardMaterial('virtual-coffee', scene); coffee.diffuseColor = new Color3(0.23, 0.12, 0.05); coffee.specularColor = new Color3(0.3, 0.2, 0.1);
  const drops: Drop[] = Array.from({ length: dropPool }, (_, i) => {
    const mesh = MeshBuilder.CreateSphere(`virtual-coffee-drop-${i}`, { diameter: 0.07, segments: 5 }, scene);
    mesh.material = coffee; mesh.isPickable = false; mesh.setEnabled(false); return { mesh, velocity: Vector3.Zero(), life: 0, landed: false, floorY: 0 };
  });
  let dropCursor = 0;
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
    const mesh = MeshBuilder.CreateGround(`virtual-puddle-${i}`, { width: 2.4, height: 2.4 }, scene);
    mesh.material = puddleMaterial; mesh.isPickable = false; mesh.setEnabled(false); return { mesh, age: 0, active: false };
  });
  let puddleCursor = 0;

  const attenuation = (d: number) => 1 / (1 + (d / 7) ** 2);
  let lastTick = -1, thrown = 0, exploded = 0;
  const blast = (v: Visual, now: number, own: Vector3) => {
    v.exploded = true; exploded++; v.velocity.setAll(0);
    const p = v.position, floorY = p.y - grenadeConfig.radius;
    v.pivot.rotation.set(0, v.pivot.rotation.y, 0); v.pivot.position.set(p.x, floorY + 0.055 * mugScale, p.z);
    if (v.explode) v.explode.start(false);
    for (let i = 0; i < dropsPerBlast; i++) {
      const drop = drops[dropCursor++ % dropPool]!, a = rand(0, Math.PI * 2), speed = rand(2.5, 7);
      drop.mesh.position.set(p.x, floorY + 0.15, p.z); drop.mesh.scaling.setAll(rand(0.7, 1.6));
      drop.velocity.set(Math.cos(a) * speed, rand(3, 8), Math.sin(a) * speed); drop.life = 0; drop.landed = false; drop.floorY = floorY + 0.03; drop.mesh.setEnabled(true);
    }
    const puddle = puddles[puddleCursor++ % puddlePool]!;
    puddle.mesh.position.set(p.x, floorY + 0.012, p.z); puddle.mesh.rotation.y = rand(0, Math.PI * 2); puddle.mesh.scaling.setAll(0.05);
    puddle.mesh.visibility = 1; puddle.age = 0; puddle.active = true; puddle.mesh.setEnabled(true);
    audio.effect('explode', attenuation(Vector3.Distance(p, own)));
    void now;
  };

  return {
    /** `list` es lo que manda el servidor; `tick` cambia cada vez que llega un snapshot nuevo. */
    update(list: readonly GrenadeState[], tick: number, own: Vector3, now: number, dt: number) {
      const fresh = tick !== lastTick; lastTick = tick;
      const seen = new Set<number>();
      for (const g of list) {
        seen.add(g.id);
        let v = visuals.find((x) => !x.free && x.id === g.id);
        if (!v) {
          v = visuals.find((x) => x.free); if (!v) continue;
          v.free = false; v.id = g.id; v.exploded = false; v.bounces = g.bounces; v.pivot.setEnabled(true); v.explode?.stop(); v.explode?.reset();
          v.position.set(g.position.x, g.position.y, g.position.z); v.spin.set(rand(8, 14), rand(-4, 4), rand(6, 12)); v.pivot.rotation.setAll(0);
          thrown++; audio.effect('throw', attenuation(Vector3.Distance(v.position, own)));
        }
        if (g.exploded) { if (!v.exploded) { v.position.set(g.position.x, g.position.y, g.position.z); blast(v, now, own); } continue; }
        if (g.bounces > v.bounces) { v.bounces = g.bounces; audio.effect('bounce', attenuation(Vector3.Distance(v.position, own))); }
        if (fresh) {
          // Un snapshot nuevo corrige la posición; entre snapshots se avanza con la misma física del servidor.
          v.position.x += (g.position.x - v.position.x) * 0.6; v.position.y += (g.position.y - v.position.y) * 0.6; v.position.z += (g.position.z - v.position.z) * 0.6;
          v.velocity.set(g.velocity.x, g.velocity.y, g.velocity.z);
        } else { v.velocity.y += grenadeConfig.gravity * dt; v.position.addInPlace(v.velocity.scale(dt)); }
        const moving = v.velocity.length() > 0.6;
        v.pivot.position.copyFrom(v.position);
        if (moving) v.pivot.rotation.set(v.pivot.rotation.x + v.spin.x * dt, v.pivot.rotation.y + v.spin.y * dt, v.pivot.rotation.z + v.spin.z * dt);
        else { const k = 1 - Math.exp(-10 * dt); v.pivot.rotation.x -= v.pivot.rotation.x * k; v.pivot.rotation.z -= v.pivot.rotation.z * k; v.pivot.position.y -= grenadeConfig.radius - 0.055 * mugScale; }
      }
      for (const v of visuals) if (!v.free && !seen.has(v.id)) { v.free = true; v.id = -1; v.pivot.setEnabled(false); v.explode?.stop(); }
      for (const drop of drops) {
        if (!drop.mesh.isEnabled()) continue;
        drop.life += dt;
        if (!drop.landed) {
          drop.velocity.y -= 14 * dt; drop.mesh.position.addInPlace(drop.velocity.scale(dt));
          if (drop.velocity.y < 0 && drop.mesh.position.y <= drop.floorY) { drop.landed = true; drop.mesh.position.y = drop.floorY; drop.mesh.scaling.y *= 0.25; drop.life = 1.5; }
          else if (drop.life > 2) drop.mesh.setEnabled(false);
        } else if (drop.life > 3.2) drop.mesh.setEnabled(false);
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
    },
    stats: () => ({ thrown, exploded, flying: visuals.filter((v) => !v.free && !v.exploded).length, visible: visuals.filter((v) => !v.free).length, drops: drops.filter((d) => d.mesh.isEnabled()).length, puddles: puddles.filter((p) => p.active).length,
      first: (() => { const v = visuals.find((x) => !x.free); return v ? { position: v.position.asArray(), exploded: v.exploded } : null; })() }),
    dispose() { container.dispose(); for (const v of visuals) v.pivot.dispose(false, true); for (const d of drops) d.mesh.dispose(); for (const p of puddles) p.mesh.dispose(); coffee.dispose(); puddleMaterial.dispose(); texture.dispose(); }
  };
}
export type GrenadeEffects = Awaited<ReturnType<typeof createGrenadeEffects>>;
