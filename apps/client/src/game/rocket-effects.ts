import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { RocketState } from '@office/protocol';
import { createBlast } from './blast';
import rocketUrl from '../../../../assets/optimized/effects/bazooka/cohete.glb?url';
import muzzleUrl from '../../../../assets/optimized/effects/bazooka/fogonazo_boca.glb?url';
import backUrl from '../../../../assets/optimized/effects/bazooka/rebufo.glb?url';

type Point = { x: number; y: number; z: number };
export interface RocketSounds { once(name: string, source: Point): void; loopStart(name: string): void; loopMove(name: string, source: Point): void; loopStop(name: string): void }
export interface RocketShooter {
  ownId: string;
  /** Ojos de la cámara: tu fogonazo y tu rebufo salen alrededor de ellos, no encima. */
  eye: Point;
  /** Boca del arma de quien disparó, tal como se ve (null si no se sabe). */
  muzzle(owner: string): Point | null;
}
/** Segundos que tarda el cohete dibujado en pasar de la boca del arma a su trayectoria real. */
const joinSeconds = 0.3;

/** Cohetes de la bazooka: modelo, humo, fogonazos, sonido y explosión. Solo dibuja lo que decide el servidor. */
export async function createRocketEffects(scene: Scene) {
  registerBuiltInLoaders();
  const load = (url: string) => LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  const [rocket, muzzle, back] = await Promise.all([load(rocketUrl), load(muzzleUrl), load(backUrl)]);
  /** Copia de un modelo mirando hacia `direction`, con sus animaciones andando. */
  const spawn = (container: AssetContainer, at: Point, direction: Point, loop: boolean) => {
    const holder = new TransformNode('rocket-fx', scene), anchor = new TransformNode('rocket-fx-adapter', scene);
    anchor.parent = holder; anchor.rotation.y = Math.PI;
    const copy = container.instantiateModelsToScene((name) => name, false, { doNotInstantiate: true });
    for (const node of copy.rootNodes) { node.parent = anchor; for (const mesh of node.getChildMeshes()) mesh.isPickable = false; }
    for (const group of copy.animationGroups) group.start(loop);
    holder.position.set(at.x, at.y, at.z);
    holder.rotation.set(-Math.asin(Math.max(-1, Math.min(1, direction.y))), Math.atan2(direction.x, direction.z), 0);
    return { holder, dispose: () => { copy.dispose(); holder.dispose(false, false); } };
  };
  const smoke = new StandardMaterial('rocket-smoke', scene); smoke.diffuseColor = new Color3(0.6, 0.61, 0.63); smoke.emissiveColor = new Color3(0.18, 0.18, 0.19); smoke.specularColor = Color3.Black();
  const base = MeshBuilder.CreateIcoSphere('rocket-smoke', { radius: 1, subdivisions: 1 }, scene);
  base.material = smoke; base.isPickable = false; base.setEnabled(false);
  const trail = Array.from({ length: 160 }, () => { const mesh = base.clone('rocket-trail'); mesh.setEnabled(false); return { mesh, age: 1, size: 0.1 }; });
  let puff = 0;
  const blasts = Array.from({ length: 3 }, () => createBlast(scene));
  let blast = 0;
  interface Flying { model: ReturnType<typeof spawn>; server: Point; since: number; offset: Vector3; age: number; drawn: Vector3; exploded: boolean }
  const flying = new Map<number, Flying>();
  let effects: { model: ReturnType<typeof spawn>; left: number }[] = [];
  let humming = false;
  return {
    update(rockets: readonly RocketState[], dt: number, shooter: RocketShooter, sounds: RocketSounds | null) {
      for (const state of rockets) {
        let item = flying.get(state.id);
        if (!item) {
          // Ya explotado al verlo por primera vez (se entró a media explosión): no hay nada que dibujar.
          if (state.exploded) {
            sounds?.once(`bazooka_explosion_${1 + (state.id % 3)}`, state.position); blasts[blast++ % blasts.length]!.start(state.position);
            flying.set(state.id, { model: spawn(rocket, state.position, { x: 0, y: 0, z: 1 }, false), server: state.position, since: 0, offset: Vector3.Zero(), age: 0, drawn: Vector3.Zero(), exploded: true });
            flying.get(state.id)!.model.holder.setEnabled(false);
            continue;
          }
          const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z) || 1;
          const d = { x: state.velocity.x / speed, y: state.velocity.y / speed, z: state.velocity.z / speed };
          const mine = state.owner === shooter.ownId;
          const mouth = shooter.muzzle(state.owner) ?? state.position;
          const front = mine ? { x: shooter.eye.x + d.x * 1.5, y: shooter.eye.y + d.y * 1.5 - 0.15, z: shooter.eye.z + d.z * 1.5 } : mouth;
          const rear = mine ? { x: shooter.eye.x - d.x * 1.1, y: shooter.eye.y - d.y * 1.1, z: shooter.eye.z - d.z * 1.1 } : { x: mouth.x - d.x * 1.2, y: mouth.y - d.y * 1.2, z: mouth.z - d.z * 1.2 };
          effects.push({ model: spawn(muzzle, front, d, false), left: 2.5 }, { model: spawn(back, rear, d, false), left: 2.5 });
          const offset = new Vector3(mouth.x - state.position.x, mouth.y - state.position.y, mouth.z - state.position.z);
          item = { model: spawn(rocket, mouth, d, true), server: state.position, since: 0, offset, age: 0, drawn: new Vector3(mouth.x, mouth.y, mouth.z), exploded: false };
          flying.set(state.id, item);
        }
        if (item.exploded) continue;
        if (state.exploded) {
          item.exploded = true; item.model.holder.setEnabled(false);
          sounds?.once(`bazooka_explosion_${1 + (state.id % 3)}`, state.position);
          blasts[blast++ % blasts.length]!.start(state.position);
          continue;
        }
        if (state.position.x !== item.server.x || state.position.y !== item.server.y || state.position.z !== item.server.z) { item.server = state.position; item.since = 0; }
        item.since += dt; item.age += dt;
        // Entre un aviso y otro sigue avanzando; al salir se va juntando desde la boca del arma.
        const ahead = Math.min(item.since, 0.1), join = Math.max(0, 1 - item.age / joinSeconds);
        const next = new Vector3(item.server.x + state.velocity.x * ahead, item.server.y + state.velocity.y * ahead, item.server.z + state.velocity.z * ahead).addInPlace(item.offset.scale(join));
        const step = next.subtract(item.drawn), length = step.length();
        for (let at = 0.35; at < length && item.age > 0.04; at += 0.35) {
          const p = trail[puff++ % trail.length]!;
          p.mesh.position.copyFrom(item.drawn.add(step.scale(at / length))); p.age = 0; p.size = 0.09 + Math.random() * 0.09; p.mesh.setEnabled(true);
        }
        item.drawn.copyFrom(next); item.model.holder.position.copyFrom(next);
      }
      for (const [id, item] of flying) if (!rockets.some((r) => r.id === id)) { item.model.dispose(); flying.delete(id); }
      const live = [...flying.values()].find((item) => !item.exploded);
      if (live && sounds) { if (!humming) { sounds.loopStart('bazooka_vuelo'); humming = true; } sounds.loopMove('bazooka_vuelo', live.drawn); }
      else if (humming) { sounds?.loopStop('bazooka_vuelo'); humming = false; }
      effects = effects.filter((fx) => { fx.left -= dt; if (fx.left <= 0) fx.model.dispose(); return fx.left > 0; });
      for (const p of trail) {
        if (!p.mesh.isEnabled(false)) continue;
        p.age += dt / 1.1;
        if (p.age >= 1) { p.mesh.setEnabled(false); continue; }
        p.mesh.scaling.setAll(p.size * (1 + p.age * 2.5)); p.mesh.visibility = 0.65 * (1 - p.age);
      }
      for (const b of blasts) b.update(dt);
    },
    dispose() {
      for (const item of flying.values()) item.model.dispose();
      for (const fx of effects) fx.model.dispose();
      for (const b of blasts) b.dispose();
      for (const p of trail) p.mesh.dispose();
      base.dispose(); smoke.dispose(); rocket.dispose(); muzzle.dispose(); back.dispose();
    }
  };
}
