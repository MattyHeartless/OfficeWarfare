import { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Axis } from '@babylonjs/core/Maths/math.axis';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { BoxCollider } from '@office/game-config';
import { initialWeaponAssetId, weaponEffects } from '@office/game-config/weapon-assets';
import type { ProjectileModelId, WeaponAssetId } from '@office/game-config/weapon-assets';
type Vec3 = BoxCollider['min'];
import { projectileModelUrls } from '../assets/weapon-resources';
import { impactNormal } from './impact';

/** Proyectiles en vuelo por modelo, estelas y cuántas marcas de cada tipo se reciclan. */
const flightPool = 24, trailPool = 32;
const markPool = { hole: 64, staple: 64, scorch: 48, sheet: 24, coffee: 24 } as const;
const sparkPool = 36;
/** El aro rojo de la quemadura se enfría en este tiempo; la hoja se desvanece en este otro. */
const scorchCoolSeconds = 1.5, sheetFadeSeconds = 2;
/** A velocidad real la bala casi no se ve: su estela se queda un momento y se desvanece. Solo las armas así de rápidas. */
const fastBullet = 300, lingerSeconds = 0.14, lingerMeters = 30;
/** Tamaño base de las texturas de marca (la marca final se escala desde aquí). */
const holeSize = 0.12;
const modelIds = Object.keys(projectileModelUrls) as ProjectileModelId[];
type MarkKind = keyof typeof markPool;

interface Flight { pivot: TransformNode; models: TransformNode[]; model: ProjectileModelId; slot: number; trail: Mesh | null; trailSlot: number; trailMax: number; spin: number; weapon: WeaponAssetId;
  start: Vector3; end: Vector3; direction: Vector3; length: number; startedAt: number; duration: number; solid: boolean;
  /** Bala que sale desde abajo del agua: el primer tramo va lento y, al salir, a su velocidad normal. */
  wet?: { length: number; speed: number; dry: number } | undefined; hit: Vec3 | null; shot: Vec3 }
interface Timed { mesh: Mesh; material: StandardMaterial; born: number }
interface Spark { mesh: Mesh; velocity: Vector3; born: number }

function canvasTexture(scene: Scene, name: string, width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const texture = new DynamicTexture(name, { width, height }, scene, true);
  draw(texture.getContext() as unknown as CanvasRenderingContext2D);
  texture.hasAlpha = true; texture.update();
  return texture;
}
function decalMaterial(scene: Scene, name: string, texture: DynamicTexture, emissive = new Color3(0.08, 0.08, 0.08)) {
  const material = new StandardMaterial(name, scene);
  material.diffuseTexture = texture; material.useAlphaFromDiffuseTexture = true; material.specularColor = Color3.Black();
  material.emissiveColor = emissive; material.backFaceCulling = false; material.zOffset = -2;
  return material;
}
/** Contorno irregular de varios lóbulos (la quemadura y la mancha de café no son círculos perfectos). */
function blob(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number, lobes: number, jitter: number) {
  context.beginPath();
  for (let i = 0; i <= lobes * 4; i++) {
    const a = (i / (lobes * 4)) * Math.PI * 2, noise = Math.abs((Math.sin((i % (lobes * 4)) * 12.9898) * 43758.5453) % 1);
    const r = radius * (1 - jitter / 2 + jitter * noise);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) context.moveTo(x, y); else context.lineTo(x, y);
  }
  context.closePath();
}

/** Presentación pura: proyectiles en vuelo y marcas de impacto de cada arma. No decide impactos ni daño. */
export async function createBulletEffects(scene: Scene) {
  registerBuiltInLoaders();
  const containers = {} as Record<ProjectileModelId, AssetContainer>;
  for (const id of modelIds) containers[id] = await LoadAssetContainerAsync(projectileModelUrls[id], scene, { pluginExtension: '.glb' });

  /** Un modelo del proyectil colgado de un pivote. El modelo mira a -Z (como las armas); el pivote mira a +Z hacia el destino. */
  function makePivot(model: ProjectileModelId, name: string) {
    const instance = containers[model].instantiateModelsToScene((n) => `${name}-${n}`, false);
    const pivot = new TransformNode(name, scene), models = instance.rootNodes as TransformNode[];
    for (const node of models) { node.parent = pivot; node.rotation.y = Math.PI; }
    pivot.setEnabled(false);
    return { pivot, models };
  }
  const pools = {} as Record<ProjectileModelId, { items: { pivot: TransformNode; models: TransformNode[] }[]; free: number[] }>;
  for (const id of modelIds) pools[id] = { items: Array.from({ length: flightPool }, (_, i) => makePivot(id, `virtual-${id}-${i}`)), free: Array.from({ length: flightPool }, (_, i) => i) };

  const trailMaterials = Array.from({ length: trailPool }, (_, i) => { const m = new StandardMaterial(`virtual-trail-${i}`, scene); m.disableLighting = true; return m; });
  const trails = Array.from({ length: trailPool }, (_, i) => {
    const mesh = MeshBuilder.CreateBox(`virtual-trail-${i}`, { width: 1, height: 1, depth: 1 }, scene);
    mesh.material = trailMaterials[i]!; mesh.isPickable = false; mesh.setEnabled(false); return mesh;
  });
  const freeTrails: number[] = Array.from({ length: trailPool }, (_, i) => i);

  // ---- Marcas. Cada tipo reutiliza un grupo fijo de mallas: nunca se crean mallas por disparo.
  // Agujero de bala: núcleo oscuro, aro quemado y unas grietas.
  const holeTexture = canvasTexture(scene, 'virtual-hole', 128, 128, (context) => {
    const burn = context.createRadialGradient(64, 64, 4, 64, 64, 62);
    burn.addColorStop(0, 'rgba(8,8,8,1)'); burn.addColorStop(0.22, 'rgba(12,12,12,0.98)'); burn.addColorStop(0.34, 'rgba(40,36,32,0.65)');
    burn.addColorStop(0.7, 'rgba(60,54,48,0.18)'); burn.addColorStop(1, 'rgba(60,54,48,0)');
    context.fillStyle = burn; context.fillRect(0, 0, 128, 128);
    context.strokeStyle = 'rgba(20,18,16,0.7)'; context.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r1 = 17 + (i % 3) * 4, r2 = 34 + (i * 7) % 20; context.beginPath(); context.moveTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); context.lineTo(64 + Math.cos(a + 0.12) * r2, 64 + Math.sin(a + 0.12) * r2); context.stroke(); }
  });
  const holeMaterial = decalMaterial(scene, 'virtual-hole', holeTexture);
  // Quemadura: mancha negra irregular y, aparte, un aro rojo que se enfría (cada marca tiene su propio material para el aro).
  const scorchTexture = canvasTexture(scene, 'virtual-scorch', 128, 128, (context) => {
    const core = context.createRadialGradient(64, 64, 2, 64, 64, 58);
    core.addColorStop(0, 'rgba(6,6,6,1)'); core.addColorStop(0.55, 'rgba(10,10,10,0.96)'); core.addColorStop(1, 'rgba(20,18,16,0)');
    context.fillStyle = core; blob(context, 64, 64, 54, 9, 0.35); context.fill();
  });
  const scorchMaterial = decalMaterial(scene, 'virtual-scorch', scorchTexture, new Color3(0.02, 0.02, 0.02));
  const ringTexture = canvasTexture(scene, 'virtual-scorch-ring', 128, 128, (context) => {
    const ring = context.createRadialGradient(64, 64, 26, 64, 64, 48);
    ring.addColorStop(0, 'rgba(255,60,30,0)'); ring.addColorStop(0.35, 'rgba(255,70,35,0.95)'); ring.addColorStop(0.7, 'rgba(255,40,20,0.5)'); ring.addColorStop(1, 'rgba(255,40,20,0)');
    context.fillStyle = ring; blob(context, 64, 64, 50, 10, 0.3); context.fill();
  });
  // Hoja pegada: fondo blanco hueso, renglones y, a veces, el sello rojo.
  const sheetTextures = [false, true].map((stamp) => canvasTexture(scene, `virtual-sheet-${stamp ? 'sello' : 'liso'}`, 128, 180, (context) => {
    context.fillStyle = '#f4f1e6'; context.fillRect(0, 0, 128, 180);
    context.strokeStyle = 'rgba(70,70,76,0.75)'; context.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { context.beginPath(); context.moveTo(14, 56 + i * 14); context.lineTo(114, 56 + i * 14 + (i % 2) * 2); context.stroke(); }
    context.strokeStyle = 'rgba(120,110,95,0.55)'; context.lineWidth = 3; context.strokeRect(1.5, 1.5, 125, 177);
    if (stamp) { context.fillStyle = 'rgba(200,40,40,0.85)'; context.fillRect(14, 14, 62, 26); context.fillStyle = '#f4f1e6'; for (let i = 0; i < 5; i++) context.fillRect(20 + i * 11, 20, 6, 14); }
  }));
  // Mancha de café: marrón, con gotas satélite y un borde más claro.
  const coffeeTexture = canvasTexture(scene, 'virtual-coffee', 128, 128, (context) => {
    context.fillStyle = 'rgba(122,82,48,0.55)'; blob(context, 64, 64, 50, 8, 0.4); context.fill();
    context.fillStyle = 'rgba(70,40,20,0.92)'; blob(context, 64, 64, 40, 8, 0.45); context.fill();
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, r = 46 + (i * 17) % 14, d = 2.5 + (i * 5) % 5; context.beginPath(); context.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, d, 0, Math.PI * 2); context.fill(); }
  });
  const coffeeMaterial = decalMaterial(scene, 'virtual-coffee', coffeeTexture, new Color3(0.06, 0.04, 0.02));

  function plane(name: string, size: number | { width: number; height: number }, material: StandardMaterial) {
    const mesh = MeshBuilder.CreatePlane(name, typeof size === 'number' ? { size } : size, scene);
    mesh.material = material; mesh.isPickable = false; mesh.setEnabled(false); return mesh;
  }
  const holes = Array.from({ length: markPool.hole }, (_, i) => plane(`virtual-hole-${i}`, holeSize, holeMaterial));
  const coffees = Array.from({ length: markPool.coffee }, (_, i) => plane(`virtual-coffee-${i}`, 0.5, coffeeMaterial));
  const scorches = Array.from({ length: markPool.scorch }, (_, i) => {
    const ringMaterial = decalMaterial(scene, `virtual-scorch-ring-${i}`, ringTexture, new Color3(1, 0.22, 0.1)); ringMaterial.zOffset = -3;
    return { base: plane(`virtual-scorch-${i}`, holeSize, scorchMaterial), ring: plane(`virtual-scorch-ring-${i}`, holeSize, ringMaterial), material: ringMaterial, born: -Infinity };
  });
  const sheets: Timed[] = Array.from({ length: markPool.sheet }, (_, i) => {
    const material = decalMaterial(scene, `virtual-sheet-${i}`, sheetTextures[i % 2]!, new Color3(0.25, 0.25, 0.24));
    return { mesh: plane(`virtual-sheet-${i}`, { width: 0.11, height: 0.155 }, material), material, born: -Infinity };
  });
  // Grapa clavada: es el mismo modelo de la grapa que vuela, hundido en la pared.
  const staples = Array.from({ length: markPool.staple }, (_, i) => makePivot('grapa', `virtual-staple-${i}`));
  // Chispas rojas de la quemadura.
  const sparkMaterial = new StandardMaterial('virtual-spark', scene); sparkMaterial.emissiveColor = new Color3(1, 0.3, 0.12); sparkMaterial.disableLighting = true;
  const sparks: Spark[] = Array.from({ length: sparkPool }, (_, i) => {
    const mesh = MeshBuilder.CreateBox(`virtual-spark-${i}`, { size: 0.012 }, scene); mesh.material = sparkMaterial; mesh.isPickable = false; mesh.setEnabled(false);
    return { mesh, velocity: new Vector3(), born: -Infinity };
  });
  const cursor = { hole: 0, staple: 0, scorch: 0, sheet: 0, coffee: 0, spark: 0 };
  const placed = { hole: 0, staple: 0, scorch: 0, sheet: 0, coffee: 0 };

  const flights: Flight[] = [];
  const fading: { slot: number; born: number; alpha: number }[] = [];
  /** Tiende la estela sobre el tramo recorrido y la deja apagándose. */
  function linger(f: Flight, now: number) {
    const trail = f.trail!, length = Math.min(lingerMeters, Math.max(0.001, f.length - 0.8));
    trail.position.copyFrom(f.end.subtract(f.direction.scale(length / 2))); trail.scaling.z = length; trail.lookAt(trail.position.add(f.direction));
    fading.push({ slot: f.trailSlot, born: now, alpha: trailMaterials[f.trailSlot]!.alpha });
  }

  /** Pone una marca sobre una superficie: 4 mm hacia afuera, con el frente hacia la normal y girada al azar. */
  function put(kind: MarkKind, point: Vec3, normal: Vec3, size: number, now: number) {
    const n = new Vector3(normal.x, normal.y, normal.z), roll = Math.random() * Math.PI * 2;
    const face = (node: TransformNode, offset: number, scale: number) => {
      node.position.set(point.x + n.x * offset, point.y + n.y * offset, point.z + n.z * offset);
      node.lookAt(node.position.add(n)); node.rotate(Axis.Z, roll); node.scaling.setAll(scale); node.setEnabled(true);
    };
    placed[kind]++;
    if (kind === 'hole') face(holes[cursor.hole++ % markPool.hole]!, 0.004, (size / holeSize) * (0.8 + Math.random() * 0.5));
    else if (kind === 'coffee') face(coffees[cursor.coffee++ % markPool.coffee]!, 0.004, (size / 0.5) * (0.85 + Math.random() * 0.3));
    else if (kind === 'sheet') {
      const sheet = sheets[cursor.sheet++ % markPool.sheet]!;
      face(sheet.mesh, 0.004, 1); sheet.born = now; sheet.material.alpha = 1;
    } else if (kind === 'scorch') {
      const mark = scorches[cursor.scorch++ % markPool.scorch]!, scale = (size / holeSize) * (0.85 + Math.random() * 0.3);
      face(mark.base, 0.004, scale); face(mark.ring, 0.0055, scale); mark.born = now; mark.material.alpha = 1; mark.material.emissiveColor.set(1, 0.22, 0.1);
      for (let i = 0; i < 5; i++) {
        const spark = sparks[cursor.spark++ % sparkPool]!, spread = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
        spark.mesh.position.set(point.x + n.x * 0.01, point.y + n.y * 0.01, point.z + n.z * 0.01);
        spark.velocity.copyFrom(n.scale(1 + Math.random() * 1.2).add(spread.scale(1.6))); spark.born = now; spark.mesh.scaling.setAll(1); spark.mesh.setEnabled(true);
      }
    } else {
      // Grapa clavada: patas hacia adentro, hundida unos 2/3 (solo asoma el puente).
      const staple = staples[cursor.staple++ % markPool.staple]!;
      staple.pivot.position.set(point.x - n.x * 0.0066, point.y - n.y * 0.0066, point.z - n.z * 0.0066);
      staple.pivot.lookAt(staple.pivot.position.subtract(n)); staple.pivot.rotate(Axis.Z, roll); staple.pivot.scaling.setAll(3); staple.pivot.setEnabled(true);
    }
  }
  function mark(weapon: WeaponAssetId, point: Vec3, direction: Vec3, solids: readonly BoxCollider[], now: number) {
    const impact = weaponEffects[weapon].impact, normal = impactNormal(point, direction, solids);
    put(impact.kind, point, normal, impact.size, now);
  }

  return {
    /**
     * `hitPlayer` es true si el disparo pegó en un jugador; entonces no queda marca. `tracerEnd`, si se da, es hacia
     * dónde se dibuja el vuelo; la marca sigue quedando en `point`, que es donde el servidor dice que pegó.
     */
    fire(origin: Vec3, point: Vec3, hitPlayer: boolean, own: boolean, now: number, muzzle?: Vec3 | null, weapon: WeaponAssetId = initialWeaponAssetId, wet?: { length: number; speed: number }, tracerEnd?: Vec3 | null) {
      const profile = weaponEffects[weapon].projectile, pool = pools[profile.model], slot = pool.free.pop();
      if (slot === undefined) return;
      const d = new Vector3(point.x - origin.x, point.y - origin.y, point.z - origin.z), total = d.length();
      if (total < 0.5) { pool.free.push(slot); return; }
      d.scaleInPlace(1 / total);
      const right = Vector3.Cross(Vector3.Up(), d); if (right.lengthSquared() < 1e-6) right.set(1, 0, 0); right.normalize();
      // Sale del cañón, no de los ojos: un poco adelante, a la derecha y abajo.
      const lead = own ? 0.7 : 0.5, side = own ? 0.13 : 0.1, drop = own ? 0.11 : 0.15;
      // Si se conoce dónde se ve el cañón en pantalla, sale de ahí; si no, de un punto aproximado.
      const start = muzzle ? new Vector3(muzzle.x, muzzle.y, muzzle.z) : new Vector3(origin.x + d.x * lead + right.x * side, origin.y + d.y * lead - drop, origin.z + d.z * lead + right.z * side);
      const to = tracerEnd ?? point;
      const end = new Vector3(to.x, to.y, to.z), travel = Vector3.Distance(start, end);
      const item = pool.items[slot]!, trailSlot = profile.trail ? freeTrails.pop() ?? -1 : -1;
      const trail = trailSlot >= 0 ? trails[trailSlot]! : null;
      const flight: Flight = { pivot: item.pivot, models: item.models, model: profile.model, slot, trail, trailSlot, trailMax: profile.trail?.maxLength ?? 0, spin: profile.spin, weapon,
        start, end, direction: end.subtract(start).normalize(), length: travel, startedAt: now, duration: Math.max(0.03, wet ? Math.min(wet.length, travel) / wet.speed + Math.max(0, travel - wet.length) / profile.speed : travel / profile.speed) * 1000, wet: wet && { ...wet, dry: profile.speed }, solid: !hitPlayer, hit: point, shot: { x: d.x, y: d.y, z: d.z } };
      flight.pivot.scaling.setAll(profile.scale); for (const model of item.models) model.rotation.z = Math.random() * Math.PI * 2;
      flight.pivot.position.copyFrom(start); flight.pivot.lookAt(end); flight.pivot.setEnabled(true);
      if (trail && profile.trail) {
        const material = trailMaterials[trailSlot]!; material.emissiveColor = Color3.FromHexString(profile.trail.color); material.alpha = profile.trail.alpha;
        trail.scaling.set(profile.trail.width, profile.trail.width, 0.001); trail.setEnabled(true);
      }
      flights.push(flight);
    },
    /** Solo la marca de un disparo cuyo vuelo ya se mostró (el tuyo, adelantado). */
    impact(origin: Vec3, point: Vec3, weapon: WeaponAssetId, now: number, solids: readonly BoxCollider[]) {
      const d = new Vector3(point.x - origin.x, point.y - origin.y, point.z - origin.z);
      if (d.length() < 0.5) return;
      d.normalize();
      mark(weapon, point, { x: d.x, y: d.y, z: d.z }, solids, now);
    },
    update(now: number, solids: readonly BoxCollider[]) {
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i]!, u = Math.min(1, (now - f.startedAt) / f.duration);
        let travelled = f.length * u;
        if (f.wet && u < 1) {
          const seconds = (now - f.startedAt) / 1000, submerged = f.wet.length / f.wet.speed;
          travelled = Math.min(f.length, seconds < submerged ? seconds * f.wet.speed : f.wet.length + (seconds - submerged) * f.wet.dry);
        }
        const position = f.start.add(f.direction.scale(travelled));
        f.pivot.position.copyFrom(position);
        if (f.spin) for (const model of f.models) model.rotation.z += f.spin * Math.PI * 2 * 0.016;
        if (f.trail) {
          const length = Math.min(f.trailMax, travelled), center = position.subtract(f.direction.scale(length / 2));
          f.trail.position.copyFrom(center); f.trail.scaling.z = Math.max(0.001, length); f.trail.lookAt(f.trail.position.add(f.direction));
        }
        if (u >= 1) {
          if (f.solid && f.hit) mark(f.weapon, f.hit, f.shot, solids, now);
          f.pivot.setEnabled(false); pools[f.model].free.push(f.slot);
          if (f.trail) {
            if (!f.wet && weaponEffects[f.weapon].projectile.speed >= fastBullet) linger(f, now);
            else { f.trail.setEnabled(false); freeTrails.push(f.trailSlot); }
          }
          flights.splice(i, 1);
        }
      }
      for (let i = fading.length - 1; i >= 0; i--) {
        const f = fading[i]!, k = (now - f.born) / (lingerSeconds * 1000);
        if (k < 1) { trailMaterials[f.slot]!.alpha = f.alpha * (1 - k); continue; }
        trails[f.slot]!.setEnabled(false); freeTrails.push(f.slot); fading.splice(i, 1);
      }
      // El aro de la quemadura se enfría de rojo a negro y desaparece.
      for (const s of scorches) {
        if (!s.ring.isEnabled()) continue;
        const k = (now - s.born) / (scorchCoolSeconds * 1000);
        if (k >= 1) { s.ring.setEnabled(false); continue; }
        s.material.alpha = 1 - k; s.material.emissiveColor.set(1 - k * 0.8, 0.22 * (1 - k), 0.1 * (1 - k));
      }
      // Las hojas se quedan pegadas 30 s y se desvanecen en 2.
      const life = (weaponEffects['ow-impresora'].impact.lifetimeSeconds ?? 30) * 1000;
      for (const sheet of sheets) {
        if (!sheet.mesh.isEnabled()) continue;
        const age = now - sheet.born;
        if (age >= life + sheetFadeSeconds * 1000) sheet.mesh.setEnabled(false);
        else if (age > life) sheet.material.alpha = 1 - (age - life) / (sheetFadeSeconds * 1000);
      }
      for (const spark of sparks) {
        if (!spark.mesh.isEnabled()) continue;
        const age = (now - spark.born) / 1000;
        if (age > 0.35) { spark.mesh.setEnabled(false); continue; }
        spark.velocity.y -= 9 * 0.016; spark.mesh.position.addInPlace(spark.velocity.scale(0.016)); spark.mesh.scaling.setAll(1 - age / 0.35);
      }
    },
    /** Mancha de café en una superficie (la taza al explotar). `normal` sale de la superficie hacia afuera. */
    splat(kind: 'coffee', point: Vec3, normal: Vec3, size: number, now: number) { put(kind, point, normal, size, now); },
    /** Quita proyectiles en vuelo y todas las marcas (por ejemplo, al empezar otra ronda). */
    clear() {
      for (const f of flights) { f.pivot.setEnabled(false); pools[f.model].free.push(f.slot); if (f.trail) { f.trail.setEnabled(false); freeTrails.push(f.trailSlot); } }
      flights.length = 0;
      for (const f of fading) { trails[f.slot]!.setEnabled(false); freeTrails.push(f.slot); }
      fading.length = 0;
      for (const mesh of [...holes, ...coffees, ...sheets.map((s) => s.mesh), ...sparks.map((s) => s.mesh), ...scorches.flatMap((s) => [s.base, s.ring])]) mesh.setEnabled(false);
      for (const staple of staples) staple.pivot.setEnabled(false);
      for (const key of Object.keys(cursor) as (keyof typeof cursor)[]) cursor[key] = 0;
      for (const key of Object.keys(placed) as (keyof typeof placed)[]) placed[key] = 0;
    },
    stats: () => ({ bullets: flights.length, holes: holes.filter((hole) => hole.isEnabled()).length, first: flights[0] ? { position: flights[0].pivot.position.asArray(), visibleMeshes: flights[0].pivot.getChildMeshes().filter((m) => m.isVisible && m.isEnabled()).length, trailEnabled: flights[0].trail?.isEnabled() ?? false,
      direction: flights[0].direction.asArray(), weapon: flights[0].weapon,
      // Tamaño del modelo en el mundo por eje: el más largo debe ir con la dirección del vuelo.
      extent: (() => { const boxes = flights[0].pivot.getChildMeshes().filter((m) => m.getTotalVertices() > 0).map((m) => { m.computeWorldMatrix(true); return m.getBoundingInfo().boundingBox; });
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const b of boxes) { b.minimumWorld.asArray().forEach((v, i) => { lo[i] = Math.min(lo[i]!, v); }); b.maximumWorld.asArray().forEach((v, i) => { hi[i] = Math.max(hi[i]!, v); }); }
        return hi.map((v, i) => v - lo[i]!); })() } : null,
      marks: { ...placed, activeStaples: staples.filter((s) => s.pivot.isEnabled()).length, activeScorches: scorches.filter((s) => s.base.isEnabled()).length, activeSheets: sheets.filter((s) => s.mesh.isEnabled()).length, activeCoffee: coffees.filter((c) => c.isEnabled()).length } }),
    activeBullets: () => flights.length, activeHoles: () => holes.filter((hole) => hole.isEnabled()).length,
    dispose() {
      for (const id of modelIds) { for (const item of pools[id].items) item.pivot.dispose(); containers[id].dispose(); }
      for (const t of trails) t.dispose(); for (const m of trailMaterials) m.dispose();
      for (const mesh of [...holes, ...coffees, ...sheets.map((s) => s.mesh), ...sparks.map((s) => s.mesh), ...scorches.flatMap((s) => [s.base, s.ring])]) mesh.dispose();
      for (const staple of staples) staple.pivot.dispose();
      for (const s of scorches) s.material.dispose(); for (const s of sheets) s.material.dispose();
      for (const x of [holeMaterial, scorchMaterial, coffeeMaterial, sparkMaterial, holeTexture, scorchTexture, ringTexture, coffeeTexture, ...sheetTextures]) x.dispose();
    }
  };
}
export type BulletEffects = Awaited<ReturnType<typeof createBulletEffects>>;
