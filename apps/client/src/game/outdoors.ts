import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** Todo lo que se ve por las ventanas: cielo con sol y nubes, pasto, plaza, calle, árboles y una ciudad lejana con neblina. Solo decoración: no choca con nada. */
const horizon = new Color3(0.78, 0.88, 0.97);
// Pseudoaleatorio fijo: el paisaje es el mismo para todos los jugadores.
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const canvas = (t: DynamicTexture) => t.getContext() as unknown as CanvasRenderingContext2D;
function texture(scene: Scene, name: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, alpha = false) {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true); draw(canvas(t), w, h); t.hasAlpha = alpha; t.update(); return t;
}
function flat(scene: Scene, name: string, map: Texture, opts: { alpha?: boolean; emissive?: boolean } = {}) {
  const m = new StandardMaterial(name, scene); m.diffuseTexture = map; m.specularColor = Color3.Black();
  if (opts.alpha) m.useAlphaFromDiffuseTexture = true;
  if (opts.emissive) { m.emissiveTexture = map; m.disableLighting = true; }
  return m;
}

/** `claro`: rectángulo (medio ancho, medio fondo) sin suelo, para un mapa a cielo abierto con albercas bajo el nivel del piso. En ese caso no hay plaza, calle ni ciudad. */
export function createOutdoors(scene: Scene, sunDirection: Vector3, claro?: { x: number; z: number }) {
  const random = rng(20261209), nodes: TransformNode[] = [], toDispose: { dispose(): void }[] = [];
  const root = new TransformNode('outdoors', scene); nodes.push(root);
  scene.clearColor = new Color4(horizon.r, horizon.g, horizon.b, 1);
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = horizon.clone(); scene.fogDensity = 0.0022;

  // Cielo: degradado de azul arriba a casi blanco en el horizonte.
  const skyTexture = texture(scene, 'sky', 8, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2f6fc4'); g.addColorStop(0.28, '#5b9be0'); g.addColorStop(0.46, '#a9d0f2'); g.addColorStop(0.5, '#d9ebf8'); g.addColorStop(1, '#d9ebf8');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const sky = MeshBuilder.CreateSphere('sky-dome', { diameter: 1200, segments: 12, sideOrientation: Mesh.BACKSIDE }, scene);
  const skyMaterial = flat(scene, 'sky', skyTexture, { emissive: true }); skyMaterial.fogEnabled = false; skyMaterial.backFaceCulling = false;
  sky.material = skyMaterial; sky.infiniteDistance = true; sky.isPickable = false; sky.parent = null; toDispose.push(sky, skyMaterial, skyTexture);

  // Sol: un disco brillante con halo, en la dirección contraria a la de la luz.
  const toSun = sunDirection.normalizeToNew().scale(-1);
  const glowTexture = texture(scene, 'sun-glow', 256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.1, 'rgba(255,244,205,0.95)'); g.addColorStop(0.22, 'rgba(255,236,180,0.35)'); g.addColorStop(1, 'rgba(255,230,170,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  }, true);
  const glowMaterial = flat(scene, 'sun-glow', glowTexture, { alpha: true, emissive: true }); glowMaterial.fogEnabled = false; glowMaterial.backFaceCulling = false;
  const sun = MeshBuilder.CreatePlane('sun-glow', { size: 240 }, scene);
  sun.material = glowMaterial; sun.position.copyFrom(toSun.scale(520)); sun.billboardMode = Mesh.BILLBOARDMODE_ALL; sun.isPickable = false; sun.infiniteDistance = true;
  toDispose.push(sun, glowMaterial, glowTexture);

  // Nubes: manchas suaves y planas repartidas en el cielo.
  const cloudTexture = texture(scene, 'cloud', 256, 128, (c) => {
    for (let i = 0; i < 16; i++) {
      const x = 40 + random() * 176, y = 40 + random() * 48, r = 22 + random() * 30, g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
  }, true);
  const cloudMaterial = flat(scene, 'cloud', cloudTexture, { alpha: true, emissive: true }); cloudMaterial.fogEnabled = false; cloudMaterial.backFaceCulling = false;
  for (let i = 0; i < 14; i++) {
    const a = random() * Math.PI * 2, elevation = 0.12 + random() * 0.5, distance = 480;
    const cloud = MeshBuilder.CreatePlane(`cloud-${i}`, { width: 170 + random() * 150, height: 48 + random() * 30 }, scene);
    cloud.material = cloudMaterial; cloud.billboardMode = Mesh.BILLBOARDMODE_ALL; cloud.isPickable = false; cloud.infiniteDistance = true;
    cloud.position.set(Math.cos(a) * distance * Math.cos(elevation), Math.sin(elevation) * distance, Math.sin(a) * distance * Math.cos(elevation)); toDispose.push(cloud);
  }
  toDispose.push(cloudMaterial, cloudTexture);

  // Pasto, plaza de concreto alrededor del edificio y una calle.
  const grassTexture = texture(scene, 'grass', 256, 256, (c, w, h) => {
    c.fillStyle = '#6a9a48'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { c.fillStyle = `hsl(${88 + random() * 22},${38 + random() * 22}%,${34 + random() * 18}%)`; c.fillRect(random() * w, random() * h, 2 + random() * 3, 2 + random() * 3); }
  });
  grassTexture.wrapU = grassTexture.wrapV = Texture.WRAP_ADDRESSMODE; grassTexture.uScale = grassTexture.vScale = 150;
  const ground = MeshBuilder.CreateGround('outdoor-grass', { width: 1500, height: 1500 }, scene);
  ground.position.y = -0.3; ground.material = flat(scene, 'grass', grassTexture); ground.isPickable = false; ground.receiveShadows = false; toDispose.push(ground, ground.material, grassTexture);
  if (claro) {
    // El pasto de afuera rodea el mapa en cuatro franjas.
    ground.setEnabled(false);
    const far = 750;
    for (const [x, z, width, height] of [[0, (far + claro.z) / 2, far * 2, far - claro.z], [0, -(far + claro.z) / 2, far * 2, far - claro.z],
      [(far + claro.x) / 2, 0, far - claro.x, claro.z * 2], [-(far + claro.x) / 2, 0, far - claro.x, claro.z * 2]] as const) {
      const strip = MeshBuilder.CreateGround('outdoor-grass-strip', { width, height }, scene);
      strip.position.set(x, -0.05, z); strip.material = ground.material; strip.isPickable = false; toDispose.push(strip);
    }
  }
  const concreteTexture = texture(scene, 'concrete', 128, 128, (c, w, h) => {
    c.fillStyle = '#b9bcbf'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { const v = 170 + random() * 40; c.fillStyle = `rgb(${v},${v},${v + 4})`; c.fillRect(random() * w, random() * h, 3, 3); }
    c.strokeStyle = 'rgba(80,84,88,0.55)'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
  });
  concreteTexture.wrapU = concreteTexture.wrapV = Texture.WRAP_ADDRESSMODE; concreteTexture.uScale = 26; concreteTexture.vScale = 18;
  const plaza = MeshBuilder.CreateGround('outdoor-plaza', { width: 78, height: 54 }, scene);
  plaza.setEnabled(!claro); plaza.position.y = -0.27; plaza.material = flat(scene, 'concrete', concreteTexture); plaza.isPickable = false; toDispose.push(plaza, plaza.material, concreteTexture);
  const roadTexture = texture(scene, 'road', 256, 64, (c, w, h) => {
    c.fillStyle = '#3b3e42'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { const v = 50 + random() * 20; c.fillStyle = `rgb(${v},${v},${v + 3})`; c.fillRect(random() * w, random() * h, 2, 2); }
    c.fillStyle = '#e8d96a'; for (let x = 8; x < w; x += 64) c.fillRect(x, h / 2 - 1.5, 32, 3);
  });
  roadTexture.wrapU = Texture.WRAP_ADDRESSMODE; roadTexture.uScale = 24;
  const road = MeshBuilder.CreateGround('outdoor-road', { width: 1500, height: 16 }, scene);
  road.setEnabled(!claro); road.position.set(0, -0.25, 52); road.material = flat(scene, 'road', roadTexture); road.isPickable = false; toDispose.push(road, road.material, roadTexture);

  // Árboles: tronco y copa, instanciados.
  const trunk = MeshBuilder.CreateCylinder('tree-trunk', { diameterTop: 0.35, diameterBottom: 0.5, height: 3.2, tessellation: 8 }, scene);
  const crown = MeshBuilder.CreateSphere('tree-crown', { diameter: 4.6, segments: 6 }, scene);
  const trunkMaterial = new StandardMaterial('tree-trunk', scene); trunkMaterial.diffuseColor = new Color3(0.32, 0.22, 0.14); trunkMaterial.specularColor = Color3.Black(); trunk.material = trunkMaterial;
  const crownMaterial = new StandardMaterial('tree-crown', scene); crownMaterial.diffuseColor = new Color3(0.25, 0.5, 0.2); crownMaterial.specularColor = Color3.Black(); crown.material = crownMaterial;
  trunk.isVisible = false; crown.isVisible = false; trunk.isPickable = false; crown.isPickable = false; toDispose.push(trunk, crown, trunkMaterial, crownMaterial);
  for (let i = 0; i < 46; i++) {
    const angle = random() * Math.PI * 2, d = 0.5 + random() * 0.5;
    const x = Math.cos(angle) * (48 + d * 60), z = Math.sin(angle) * (38 + d * 50), s = 0.8 + random() * 0.9;
    if (z > 40 && z < 66) continue; // no sobre la calle
    const t = trunk.createInstance(`tree-trunk-${i}`), k = crown.createInstance(`tree-crown-${i}`);
    t.position.set(x, 1.3 * s, z); t.scaling.setAll(s); k.position.set(x, 4.4 * s, z); k.scaling.setAll(s * (0.85 + random() * 0.4)); k.isPickable = false; t.isPickable = false; toDispose.push(t, k);
  }

  // Ciudad lejana: edificios con ventanas, cada vez más azulados por la neblina, y unas lomas.
  const windowTexture = (tint: string) => texture(scene, `skyline-${tint}`, 64, 128, (c, w, h) => {
    c.fillStyle = tint; c.fillRect(0, 0, w, h);
    for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) { c.fillStyle = random() > 0.2 ? 'rgba(170,205,235,0.85)' : 'rgba(90,110,130,0.9)'; c.fillRect(x, y, 4, 5); }
  });
  const skylineMaterials = ['#8a97a6', '#9aa5b3', '#7f8c9b'].map((tint, i) => { const t = windowTexture(tint); const m = flat(scene, `skyline-${i}`, t); toDispose.push(m, t); return m; });
  for (let i = 0; i < (claro ? 0 : 90); i++) {
    const angle = (i / 90) * Math.PI * 2 + random() * 0.05, distance = 170 + random() * 260, height = 18 + Math.pow(random(), 1.7) * 150, width = 14 + random() * 26;
    const x = Math.cos(angle) * distance, z = Math.sin(angle) * distance;
    if (Math.abs(z - 52) < 12) continue; // la calle
    const b = MeshBuilder.CreateBox(`skyline-${i}`, { width, height, depth: width * (0.7 + random() * 0.7) }, scene);
    b.position.set(x, height / 2 - 0.3, z); b.rotation.y = random() * Math.PI; b.material = skylineMaterials[i % 3]!; b.isPickable = false; toDispose.push(b);
  }
  const hillMaterial = new StandardMaterial('hill', scene); hillMaterial.diffuseColor = new Color3(0.42, 0.58, 0.5); hillMaterial.specularColor = Color3.Black(); toDispose.push(hillMaterial);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, hill = MeshBuilder.CreateSphere(`hill-${i}`, { diameter: 220 + random() * 120, segments: 8 }, scene);
    hill.position.set(Math.cos(a) * 560, -40 + random() * 10, Math.sin(a) * 560); hill.scaling.y = 0.28; hill.material = hillMaterial; hill.isPickable = false; toDispose.push(hill);
  }
  return {
    /** Dirección de la que viene la luz del sol, para alinear luces y sombras. */
    toSun,
    dispose() { for (const item of toDispose) item.dispose(); for (const n of nodes) n.dispose(); }
  };
}
export type Outdoors = ReturnType<typeof createOutdoors>;
