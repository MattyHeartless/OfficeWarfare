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
import type { BoxCollider } from '@office/game-config';
type Vec3 = BoxCollider['min'];
import { bulletModelUrl } from '../assets/weapon-resources';
import { impactNormal } from './impact';

const bulletPool = 24, decalPool = 48;
/** La bala real mide ~2 cm; se agranda para poder verla en vuelo. */
const bulletScale = 8, visualSpeed = 120, trailMax = 3, decalSize = 0.12;
interface Flight { pivot: TransformNode; trail: Mesh; start: Vector3; end: Vector3; direction: Vector3; length: number; startedAt: number; duration: number; solid: boolean; hit: Vec3 | null; shot: Vec3 }

/** Presentación pura: balas en vuelo con estela y huecos de bala. No decide impactos ni daño. */
export async function createBulletEffects(scene: Scene) {
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(bulletModelUrl, scene, { pluginExtension: '.glb' });
  const pivots: TransformNode[] = [];
  for (let i = 0; i < bulletPool; i++) {
    const instance = container.instantiateModelsToScene((name) => `${name}-${i}`, false);
    const pivot = new TransformNode(`virtual-bullet-${i}`, scene);
    // El modelo mira a -Z (como las armas); el pivote mira a +Z hacia el destino.
    for (const node of instance.rootNodes) { (node as TransformNode).parent = pivot; (node as TransformNode).rotation.y = Math.PI; }
    pivot.scaling.setAll(bulletScale); pivot.setEnabled(false); pivots.push(pivot);
  }
  const trailMaterial = new StandardMaterial('virtual-trail', scene);
  trailMaterial.emissiveColor = new Color3(1, 0.82, 0.45); trailMaterial.disableLighting = true; trailMaterial.alpha = 0.55;
  const trails = Array.from({ length: bulletPool }, (_, i) => {
    const mesh = MeshBuilder.CreateBox(`virtual-trail-${i}`, { width: 0.03, height: 0.03, depth: 1 }, scene);
    mesh.material = trailMaterial; mesh.isPickable = false; mesh.setEnabled(false); return mesh;
  });

  // Agujero: núcleo oscuro, aro quemado y unas grietas. El fondo es transparente.
  const texture = new DynamicTexture('virtual-hole', { width: 128, height: 128 }, scene, true);
  const context = texture.getContext() as unknown as CanvasRenderingContext2D;
  const burn = context.createRadialGradient(64, 64, 4, 64, 64, 62);
  burn.addColorStop(0, 'rgba(8,8,8,1)'); burn.addColorStop(0.22, 'rgba(12,12,12,0.98)'); burn.addColorStop(0.34, 'rgba(40,36,32,0.65)');
  burn.addColorStop(0.7, 'rgba(60,54,48,0.18)'); burn.addColorStop(1, 'rgba(60,54,48,0)');
  context.fillStyle = burn; context.fillRect(0, 0, 128, 128);
  context.strokeStyle = 'rgba(20,18,16,0.7)'; context.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r1 = 17 + (i % 3) * 4, r2 = 34 + (i * 7) % 20; context.beginPath(); context.moveTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); context.lineTo(64 + Math.cos(a + 0.12) * r2, 64 + Math.sin(a + 0.12) * r2); context.stroke(); }
  texture.hasAlpha = true; texture.update();
  const holeMaterial = new StandardMaterial('virtual-hole', scene);
  holeMaterial.diffuseTexture = texture; holeMaterial.useAlphaFromDiffuseTexture = true; holeMaterial.specularColor = Color3.Black();
  holeMaterial.emissiveColor = new Color3(0.08, 0.08, 0.08); holeMaterial.backFaceCulling = false; holeMaterial.zOffset = -2;
  const holes = Array.from({ length: decalPool }, (_, i) => {
    const mesh = MeshBuilder.CreatePlane(`virtual-hole-${i}`, { size: decalSize }, scene);
    mesh.material = holeMaterial; mesh.isPickable = false; mesh.setEnabled(false); return mesh;
  });
  let holeCursor = 0;

  const flights: Flight[] = [];
  const free: number[] = Array.from({ length: bulletPool }, (_, i) => i);
  const index = new Map<Flight, number>();

  function placeHole(point: Vec3, direction: Vec3, solids: readonly BoxCollider[]) {
    const normal = impactNormal(point, direction, solids), hole = holes[holeCursor++ % decalPool]!;
    const n = new Vector3(normal.x, normal.y, normal.z);
    hole.position.set(point.x + n.x * 0.004, point.y + n.y * 0.004, point.z + n.z * 0.004);
    // El plano mira a +Z: se orienta para que su frente salga de la pared y se gira al azar.
    hole.lookAt(hole.position.add(n)); hole.rotate(n, Math.random() * Math.PI * 2);
    hole.scaling.setAll(0.8 + Math.random() * 0.5); hole.setEnabled(true);
  }
  return {
    /** `hit` es true si la bala pegó en un jugador; entonces no queda hueco. */
    fire(origin: Vec3, point: Vec3, hitPlayer: boolean, own: boolean, now: number, muzzle?: Vec3 | null) {
      const slot = free.pop(); if (slot === undefined) return;
      const d = new Vector3(point.x - origin.x, point.y - origin.y, point.z - origin.z), total = d.length();
      if (total < 0.5) { free.push(slot); return; }
      d.scaleInPlace(1 / total);
      const right = Vector3.Cross(Vector3.Up(), d); if (right.lengthSquared() < 1e-6) right.set(1, 0, 0); right.normalize();
      // Sale del cañón, no de los ojos: un poco adelante, a la derecha y abajo.
      const lead = own ? 0.7 : 0.5, side = own ? 0.13 : 0.1, drop = own ? 0.11 : 0.15;
      // Si se conoce dónde se ve el cañón en pantalla, sale de ahí; si no, de un punto aproximado.
      const start = muzzle ? new Vector3(muzzle.x, muzzle.y, muzzle.z) : new Vector3(origin.x + d.x * lead + right.x * side, origin.y + d.y * lead - drop, origin.z + d.z * lead + right.z * side);
      const end = new Vector3(point.x, point.y, point.z), travel = Vector3.Distance(start, end);
      const flight: Flight = { pivot: pivots[slot]!, trail: trails[slot]!, start, end, direction: end.subtract(start).normalize(), length: travel,
        startedAt: now, duration: Math.max(0.03, travel / visualSpeed) * 1000, solid: !hitPlayer, hit: point, shot: { x: d.x, y: d.y, z: d.z } };
      flight.pivot.position.copyFrom(start); flight.pivot.lookAt(end); flight.pivot.setEnabled(true); flight.trail.setEnabled(true);
      flights.push(flight); index.set(flight, slot);
    },
    update(now: number, solids: readonly BoxCollider[]) {
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i]!, u = Math.min(1, (now - f.startedAt) / f.duration), travelled = f.length * u;
        const position = f.start.add(f.direction.scale(travelled));
        f.pivot.position.copyFrom(position);
        const trail = Math.min(trailMax, travelled), center = position.subtract(f.direction.scale(trail / 2));
        f.trail.position.copyFrom(center); f.trail.scaling.z = Math.max(0.001, trail); f.trail.lookAt(f.trail.position.add(f.direction));
        if (u >= 1) {
          if (f.solid && f.hit) placeHole(f.hit, f.shot, solids);
          f.pivot.setEnabled(false); f.trail.setEnabled(false);
          const slot = index.get(f)!; index.delete(f); free.push(slot); flights.splice(i, 1);
        }
      }
    },
    /** Quita balas en vuelo y todos los huecos (por ejemplo, al empezar otra ronda). */
    clear() {
      for (const f of flights) { f.pivot.setEnabled(false); f.trail.setEnabled(false); free.push(index.get(f)!); }
      flights.length = 0; index.clear();
      for (const hole of holes) hole.setEnabled(false);
      holeCursor = 0;
    },
    stats: () => ({ bullets: flights.length, holes: holes.filter((hole) => hole.isEnabled()).length, first: flights[0] ? { position: flights[0].pivot.position.asArray(), visibleMeshes: flights[0].pivot.getChildMeshes().filter((m) => m.isVisible && m.isEnabled()).length, trailEnabled: flights[0].trail.isEnabled(),
      direction: flights[0].direction.asArray(),
      // Tamaño del modelo en el mundo por eje: el más largo debe ir con la dirección del vuelo.
      extent: (() => { const boxes = flights[0].pivot.getChildMeshes().filter((m) => m.getTotalVertices() > 0).map((m) => { m.computeWorldMatrix(true); return m.getBoundingInfo().boundingBox; });
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const b of boxes) { b.minimumWorld.asArray().forEach((v, i) => { lo[i] = Math.min(lo[i]!, v); }); b.maximumWorld.asArray().forEach((v, i) => { hi[i] = Math.max(hi[i]!, v); }); }
        return hi.map((v, i) => v - lo[i]!); })() } : null }),
    activeBullets: () => flights.length, activeHoles: () => holes.filter((hole) => hole.isEnabled()).length,
    dispose() { for (const p of pivots) p.dispose(); for (const t of trails) t.dispose(); for (const h of holes) h.dispose(); holeMaterial.dispose(); texture.dispose(); trailMaterial.dispose(); container.dispose(); }
  };
}
export type BulletEffects = Awaited<ReturnType<typeof createBulletEffects>>;
