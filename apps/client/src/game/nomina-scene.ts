import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { fpsConfig, networkConfig } from '@office/game-config';
import { nominaData } from '@office/game-config/nomina-data';
import { blastConfig } from '@office/game-config/payroll';
import { nominaObstaculos, obstaculoDatos } from '@office/game-config/nomina-obstaculos';
import { obstaculoCuadro } from '@office/simulation';
import { propTypes } from '@office/simulation';
import type { PayrollState, MapState } from '@office/protocol';
import type { BuildingAudioSink } from './building-scene';
import minoUrl from '../../../../assets/optimized/environments/nomina/mino.glb?url';
import propsUrl from '../../../../assets/optimized/environments/prop-hunt/props.glb?url';

/** Los .glb de los obstáculos móviles, por nombre de archivo. */
const obstacleUrls = import.meta.glob<string>('../../../../assets/optimized/environments/nomina/obstaculos/*.glb', { eager: true, query: '?url', import: 'default' });
const obstacleUrl = (file: string) => Object.entries(obstacleUrls).find(([key]) => key.endsWith(`/${file}`))?.[1];

interface Part { mesh: Mesh; position: Vector3; rotation: Quaternion; scaling: Vector3 }
type Point = { x: number; y: number; z: number };
/** Cuánto dura el fogonazo y el trazo de cada disparo, en segundos. */
const flashSeconds = 0.14, aimSeconds = 0.6;

/**
 * «Corre por tu nómina»: un campo enorme de pasto con muchos obstáculos (los mismos objetos de la oficina), bardas muy altas
 * con huecos cuadrados arriba por donde asoman los cañones de los francotiradores, y a Omino-Pal la campamocha al fondo.
 * Se dibuja con las mismas medidas que usa el servidor (nomina-data.ts), así lo que se ve es lo que choca.
 */
export async function createNominaScene(engine: AbstractEngine) {
  registerBuiltInLoaders();
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.62, 0.78, 0.92, 1);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  const ambient = new HemisphericLight('nomina-fill', new Vector3(0.1, 1, 0.2), scene); ambient.intensity = 0.9; ambient.groundColor = new Color3(0.45, 0.5, 0.42);
  const sun = new DirectionalLight('nomina-sun', new Vector3(-0.35, -1, 0.3), scene); sun.intensity = 1.2; sun.position.set(30, 90, 40);
  const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.002;
  const material = (name: string, c: [number, number, number], emissive = 0) => {
    const m = new StandardMaterial(name, scene); m.diffuseColor = new Color3(...c); m.specularColor = Color3.Black(); if (emissive) m.emissiveColor = m.diffuseColor.scale(emissive); return m;
  };
  const box = (name: string, w: number, h: number, d: number, x: number, y: number, z: number, m: StandardMaterial) => {
    const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene); mesh.position.set(x, y + h / 2, z); mesh.material = m; mesh.isPickable = false; return mesh;
  };
  const { ancho, salidaZ, metaZ, fondoZ, atrasZ, altoBarda, ventana, hueco, canones } = nominaData, largo = fondoZ - atrasZ, centro = (fondoZ + atrasZ) / 2;

  // Pasto: textura con manchas para que no se vea plano.
  const grass = new DynamicTexture('pasto', 512, scene, true); const g = grass.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = '#4f8a2e'; g.fillRect(0, 0, 512, 512);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5000; i++) { const t = rnd(); g.fillStyle = t < 0.4 ? '#5f9c37' : t < 0.75 ? '#437a26' : '#6aa83f'; g.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 3, 4 + rnd() * 8); }
  grass.update(); grass.uScale = ancho / 10; grass.vScale = largo / 10;
  const grassMaterial = new StandardMaterial('pasto', scene); grassMaterial.diffuseTexture = grass; grassMaterial.specularColor = Color3.Black();
  const floor = MeshBuilder.CreateGround('nomina-pasto', { width: ancho, height: largo }, scene); floor.position.set(0, 0, centro); floor.material = grassMaterial; floor.isPickable = false; floor.receiveShadows = true;

  // Bardas muy altas. Entre las alturas de la ventana hay huecos cuadrados donde asoma cada cañón.
  const concrete = material('nomina-barda', [0.62, 0.6, 0.56]), trim = material('nomina-barda-remate', [0.42, 0.4, 0.38]);
  const [y0, y1] = ventana as readonly [number, number];
  /** Una barda a lo largo de un eje con huecos en las posiciones dadas. */
  const wall = (alongZ: boolean, fixed: number, from: number, to: number, holes: readonly number[]) => {
    const thick = 1, mid = (from + to) / 2, len = to - from;
    const place = (a: number, b: number, bottom: number, top: number, m = concrete) => {
      if (b - a < 0.01) return;
      const c = (a + b) / 2, l = b - a;
      box('barda', alongZ ? thick : l, top - bottom, alongZ ? l : thick, alongZ ? fixed : c, bottom, alongZ ? c : fixed, m);
    };
    place(from, to, 0, y0); place(from, to, y1, altoBarda - 0.6); place(from, to, altoBarda - 0.6, altoBarda, trim);
    const sorted = [...holes].sort((a, b) => a - b); let cursor = from;
    for (const h of sorted) { place(cursor, h - hueco / 2, y0, y1); cursor = h + hueco / 2; }
    place(cursor, to, y0, y1); void mid; void len;
  };
  const half = ancho / 2;
  wall(true, -half - 0.5, atrasZ, fondoZ, canones.filter(c => c[3] === 1).map(c => c[2]));
  wall(true, half + 0.5, atrasZ, fondoZ, canones.filter(c => c[3] === -1).map(c => c[2]));
  wall(false, fondoZ + 0.5, -half - 1, half + 1, canones.filter(c => c[4] === -1).map(c => c[0]));
  wall(false, atrasZ - 0.5, -half - 1, half + 1, []);
  const line = (z: number, depth: number, color: [number, number, number], name: string) => {
    const m = MeshBuilder.CreateGround(name, { width: ancho, height: depth }, scene); m.position.set(0, 0.02, z); m.material = material(name, color, 0.6); m.isPickable = false;
  };
  line(salidaZ, 0.4, [0.9, 0.15, 0.12], 'linea-salida');
  // La meta es solo una línea pintada en el pasto: dos rayas de cuadros blancos y negros, sin arco ni postes.
  const checks = new DynamicTexture('meta-cuadros', 512, scene, true); const k = checks.getContext() as unknown as CanvasRenderingContext2D;
  for (let row = 0; row < 2; row++) for (let col = 0; col < 64; col++) { k.fillStyle = (row + col) % 2 ? '#111' : '#f4f4f0'; k.fillRect(col * 8, row * 256, 8, 256); }
  checks.update(); checks.uScale = 1; checks.vScale = 1;
  const goal = MeshBuilder.CreateGround('linea-meta-cuadros', { width: ancho, height: 1.2 }, scene); goal.position.set(0, 0.025, metaZ);
  const goalMaterial = new StandardMaterial('linea-meta-cuadros', scene); goalMaterial.diffuseTexture = checks; goalMaterial.emissiveTexture = checks; goalMaterial.specularColor = Color3.Black(); goal.material = goalMaterial; goal.isPickable = false;

  // El premio: pegado a la pared del fondo, montones de lingotes, fajos de billetes, monedas y letreros de «AGUINALDO», para que se vea qué se gana.
  {
    const wallZ = fondoZ, rng = (() => { let seed = 20241218; return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    const gold = material('lingote', [1, 0.78, 0.15], 0.55), bill = material('billetes', [0.25, 0.65, 0.3], 0.35), band = material('faja', [0.95, 0.92, 0.8], 0.4), coin = material('moneda', [1, 0.82, 0.2], 0.6);
    const batch = (mesh: Mesh, matrices: Matrix[]) => { mesh.isPickable = false; mesh.thinInstanceAdd(matrices); mesh.alwaysSelectAsActiveMesh = true; };
    const at = (x: number, y: number, z: number, yaw = 0) => Matrix.Compose(Vector3.One(), Quaternion.FromEulerAngles(0, yaw, 0), new Vector3(x, y, z));
    const bar = MeshBuilder.CreateBox('premio-lingote', { width: 2.4, height: 0.8, depth: 1.2 }, scene); bar.material = gold;
    const bundle = MeshBuilder.CreateBox('premio-fajo', { width: 1.8, height: 0.55, depth: 0.9 }, scene); bundle.material = bill;
    const strip = MeshBuilder.CreateBox('premio-faja', { width: 0.3, height: 0.58, depth: 0.94 }, scene); strip.material = band;
    const disc = MeshBuilder.CreateCylinder('premio-moneda', { diameter: 1.1, height: 0.14, tessellation: 18 }, scene); disc.material = coin;
    const bars: Matrix[] = [], bundles: Matrix[] = [], strips: Matrix[] = [], discs: Matrix[] = [];
    /** Pirámide de lingotes: cada piso un lingote menos por lado. */
    const pyramid = (cx: number, cz: number, base: number) => { for (let l = 0; l < base; l++) { const n = base - l; for (let i = 0; i < n; i++) for (let j = 0; j < Math.max(1, n - 1); j++) bars.push(at(cx + (i - (n - 1) / 2) * 2.5, 0.4 + l * 0.8, cz + (j - (Math.max(1, n - 1) - 1) / 2) * 1.3)); } };
    /** Pila de fajos de billetes, algo desordenada. */
    const stack = (cx: number, cz: number, rows: number, high: number) => { for (let l = 0; l < high; l++) for (let i = 0; i < rows - (l >> 1); i++) { const x = cx + (i - (rows - (l >> 1) - 1) / 2) * 2, y = 0.275 + l * 0.55, yaw = (rng() - 0.5) * 0.3 + (l % 2 ? Math.PI / 2 * 0 : 0); bundles.push(at(x, y, cz, yaw)); strips.push(at(x, y, cz, yaw)); } };
    /** Montón de monedas tiradas, en tres capas. */
    const coins = (cx: number, cz: number, radius: number) => { for (let l = 0; l < 3; l++) for (let k = 0; k < 36 - l * 10; k++) { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (radius - l * 0.9); discs.push(Matrix.Compose(new Vector3(1, 1, 1), Quaternion.FromEulerAngles((rng() - 0.5) * 0.5, rng() * 6.28, (rng() - 0.5) * 0.5), new Vector3(cx + Math.cos(a) * r, 0.1 + l * 0.18, cz + Math.sin(a) * r))); } };
    for (const side of [-1, 1]) {
      pyramid(side * 14, wallZ - 3.2, 6); pyramid(side * 25, wallZ - 3.2, 7); pyramid(side * 35, wallZ - 3.2, 5);
      stack(side * 19.5, wallZ - 2.2, 4, 6); stack(side * 30, wallZ - 2.2, 4, 5); stack(side * 10.5, wallZ - 2, 3, 4);
      coins(side * 16.5, wallZ - 8, 3.2); coins(side * 27.5, wallZ - 8.5, 3.6); coins(side * 22, wallZ - 6.5, 2.4);
    }
    batch(bar, bars); batch(bundle, bundles); batch(strip, strips); batch(disc, discs);
    // Letreros grandes en la pared, debajo de las ventanas de los cañones.
    for (const side of [-1, 1]) {
      const sign = new DynamicTexture(`premio-letrero-${side}`, { width: 1024, height: 256 }, scene, true), c = sign.getContext() as unknown as CanvasRenderingContext2D;
      c.fillStyle = '#7a1018'; c.fillRect(0, 0, 1024, 256); c.strokeStyle = '#f7c948'; c.lineWidth = 14; c.strokeRect(14, 14, 996, 228);
      c.fillStyle = '#f7c948'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 150px Arial Black, Arial, sans-serif'; c.fillText('AGUINALDO', 512, 112); c.font = 'bold 56px Arial, sans-serif'; c.fillText('$ $ $   ¡TE LO GANASTE!   $ $ $', 512, 218);
      sign.update();
      const board = MeshBuilder.CreatePlane(`premio-letrero-${side}`, { width: 15, height: 3.75 }, scene), boardMaterial = new StandardMaterial(`premio-letrero-${side}`, scene);
      boardMaterial.diffuseTexture = sign; boardMaterial.emissiveTexture = sign; boardMaterial.specularColor = Color3.Black(); boardMaterial.backFaceCulling = false;
      board.material = boardMaterial; board.position.set(side * 22, 8.6, wallZ - 0.05); board.rotation.y = 0; board.isPickable = false;
    }
  }

  // Obstáculos: los objetos de oficina que ya existen (props.glb), repartidos igual que en el servidor.
  const container = await LoadAssetContainerAsync(propsUrl, scene, { pluginExtension: '.glb' });
  container.addAllToScene();
  const anchor = new TransformNode('nomina-props-adapter', scene); anchor.rotation.y = Math.PI;
  for (const root of container.rootNodes) root.parent = anchor;
  const nodes = [...container.transformNodes, ...container.meshes];
  const templates = new Map<string, Part[]>();
  for (const item of nominaData.obstaculos) {
    if (templates.has(item.id)) continue;
    const type = propTypes.get(item.id); const node = type && nodes.find(n => n.name === type.nodo);
    if (!node) throw new Error(`Falta el objeto ${item.id} para el mapa de nómina.`);
    const meshes = [node, ...node.getChildMeshes()].filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
    templates.set(item.id, meshes.map(mesh => {
      const world: Matrix = mesh.computeWorldMatrix(true); const position = new Vector3(), rotation = new Quaternion(), scaling = new Vector3();
      world.decompose(scaling, rotation, position); return { mesh, position, rotation, scaling };
    }));
  }
  for (const mesh of container.meshes) { mesh.isVisible = false; mesh.isPickable = false; }
  nominaData.obstaculos.forEach((item, index) => {
    const root = new TransformNode(`obstaculo-${index}`, scene); root.position.set(item.x, 0, item.z); root.rotation.y = item.yaw;
    for (const part of templates.get(item.id)!) {
      const copy = part.mesh.createInstance(`obstaculo-${index}-${part.mesh.name}`); copy.parent = root; copy.isPickable = false; copy.receiveShadows = true;
      copy.position.copyFrom(part.position); copy.rotationQuaternion = part.rotation.clone(); copy.scaling.copyFrom(part.scaling);
    }
  });

  // Cañones de francotirador asomando por los huecos. Cada uno gira hacia su víctima al disparar.
  const steel = material('nomina-canon', [0.1, 0.1, 0.12]), glow = material('nomina-fogonazo', [1, 0.8, 0.3], 1), traceMaterial = material('nomina-traza', [1, 0.9, 0.5], 1);
  const cannons = canones.map((c, i) => {
    const pivot = new TransformNode(`canon-${i}`, scene); pivot.position.set(c[0] + c[3] * 0.4, c[1], c[2] + c[4] * 0.4);
    const barrel = MeshBuilder.CreateCylinder(`canon-tubo-${i}`, { diameter: 0.34, height: 3.4, tessellation: 12 }, scene); barrel.parent = pivot; barrel.rotation.x = Math.PI / 2; barrel.position.z = 1.2; barrel.material = steel; barrel.isPickable = false;
    const brake = MeshBuilder.CreateCylinder(`canon-freno-${i}`, { diameter: 0.55, height: 0.5, tessellation: 12 }, scene); brake.parent = pivot; brake.rotation.x = Math.PI / 2; brake.position.z = 2.9; brake.material = steel; brake.isPickable = false;
    const flash = MeshBuilder.CreateSphere(`canon-fogonazo-${i}`, { diameter: 1.4 }, scene); flash.parent = pivot; flash.position.z = 3.5; flash.material = glow; flash.isVisible = false; flash.isPickable = false;
    const trace = MeshBuilder.CreateBox(`canon-traza-${i}`, { width: 0.12, height: 0.12, depth: 1 }, scene); trace.material = traceMaterial; trace.isVisible = false; trace.isPickable = false;
    const rest = new Vector3(c[0] + c[3] * 24, 0.5, c[2] + c[4] * 24); pivot.lookAt(rest);
    shadows.addShadowCaster(barrel, false);
    return { pivot, flash, trace, rest, aimed: 0 };
  });

  // Omino-Pal la campamocha (modelo de Blender), grande para que se vea desde lejos. El modelo mira hacia +z con giro 0: así canta de espaldas a los jugadores; al vigilar gira media vuelta y los mira.
  const mino = new TransformNode('mino', scene); mino.position.set(nominaData.mino.x, 0, nominaData.mino.z); mino.scaling.setAll(nominaData.mino.escala); mino.rotation.y = 0;
  const minoContainer = await LoadAssetContainerAsync(minoUrl, scene, { pluginExtension: '.glb' });
  minoContainer.addAllToScene();
  for (const root of minoContainer.rootNodes) root.parent = mino;
  for (const mesh of minoContainer.meshes) { mesh.isPickable = false; shadows.addShadowCaster(mesh, false); mesh.receiveShadows = true; }
  const lamp = MeshBuilder.CreateSphere('mino-luz', { diameter: 0.4 }, scene); lamp.parent = mino; lamp.position.set(0, 3.3, 0); lamp.isPickable = false;
  const lampMaterial = material('mino-luz', [0.2, 0.9, 0.3], 1); lamp.material = lampMaterial;

  // Explosiones: un fogonazo que crece y se apaga, y una llama que parpadea sobre el objeto mientras dura el aturdimiento.
  const blastFlash = material('nomina-explosion', [1, 0.55, 0.12], 1), blastFlame = material('nomina-llama', [1, 0.3, 0.05], 1);
  blastFlash.alpha = 0.85; blastFlame.alpha = 0.8;
  const blastSlots = Array.from({ length: 12 }, (_, i) => {
    const flash = MeshBuilder.CreateSphere(`explosion-${i}`, { diameter: 2.4, segments: 8 }, scene); flash.material = blastFlash; flash.isVisible = false; flash.isPickable = false;
    const flame = MeshBuilder.CreateSphere(`llama-${i}`, { diameter: 0.9, segments: 6 }, scene); flame.material = blastFlame; flame.isVisible = false; flame.isPickable = false;
    return { flash, flame };
  });
  // Partículas: bola de fuego, humo que sube y chispas que caen. Se reutilizan 6 juegos; cada explosión dispara una sola vez.
  const puff = new DynamicTexture('nomina-bocanada', { width: 64, height: 64 }, scene, true), puffContext = puff.getContext() as unknown as CanvasRenderingContext2D;
  const glowGradient = puffContext.createRadialGradient(32, 32, 0, 32, 32, 32); glowGradient.addColorStop(0, 'rgba(255,255,255,1)'); glowGradient.addColorStop(0.45, 'rgba(255,255,255,0.55)'); glowGradient.addColorStop(1, 'rgba(255,255,255,0)');
  puffContext.fillStyle = glowGradient; puffContext.fillRect(0, 0, 64, 64); puff.hasAlpha = true; puff.update();
  const makeSystem = (name: string, capacity: number, setup: (system: ParticleSystem) => void) => {
    const system = new ParticleSystem(name, capacity, scene); system.particleTexture = puff; system.emitter = new Vector3(0, -50, 0);
    system.emitRate = 0; system.manualEmitCount = -1; system.disposeOnStop = false; system.isLocal = false; setup(system); system.start(); return system;
  };
  const blastParticles = Array.from({ length: 6 }, (_, i) => ({
    fire: makeSystem(`fuego-${i}`, 80, s => {
      s.minSize = 0.7; s.maxSize = 1.8; s.minLifeTime = 0.25; s.maxLifeTime = 0.7; s.blendMode = ParticleSystem.BLENDMODE_ONEONE;
      s.createSphereEmitter(0.5); (s.particleEmitterType as { radiusRange?: number }).radiusRange = 1; s.minEmitPower = 1.5; s.maxEmitPower = 4.5; s.gravity = new Vector3(0, 3, 0);
      s.color1 = new Color4(1, 0.75, 0.25, 1); s.color2 = new Color4(1, 0.35, 0.05, 1); s.colorDead = new Color4(0.3, 0.03, 0, 0);
    }),
    smoke: makeSystem(`humo-${i}`, 50, s => {
      s.minSize = 1.2; s.maxSize = 2.8; s.minLifeTime = 1.4; s.maxLifeTime = 3; s.blendMode = ParticleSystem.BLENDMODE_STANDARD;
      s.createSphereEmitter(0.4); s.minEmitPower = 0.6; s.maxEmitPower = 1.8; s.gravity = new Vector3(0, 1.1, 0);
      s.addSizeGradient(0, 0.4); s.addSizeGradient(1, 1.7);
      s.color1 = new Color4(0.28, 0.27, 0.26, 0.75); s.color2 = new Color4(0.12, 0.12, 0.12, 0.65); s.colorDead = new Color4(0.05, 0.05, 0.05, 0);
    }),
    sparks: makeSystem(`chispas-${i}`, 80, s => {
      s.minSize = 0.07; s.maxSize = 0.18; s.minLifeTime = 0.4; s.maxLifeTime = 1.1; s.blendMode = ParticleSystem.BLENDMODE_ONEONE;
      s.createSphereEmitter(0.2); s.minEmitPower = 5; s.maxEmitPower = 11; s.gravity = new Vector3(0, -16, 0);
      s.color1 = new Color4(1, 0.9, 0.45, 1); s.color2 = new Color4(1, 0.55, 0.15, 1); s.colorDead = new Color4(0.4, 0.1, 0, 0);
    })
  }));
  let particleCursor = 0; const burst = new Set<string>();
  const explodeAt = (x: number, z: number) => {
    const set = blastParticles[particleCursor++ % blastParticles.length]!;
    for (const [system, count] of [[set.fire, 45], [set.smoke, 22], [set.sparks, 55]] as const) { (system.emitter as Vector3).set(x, 0.9, z); system.manualEmitCount = count; }
  };
  const drawBlasts = (state: PayrollState | undefined, tick: number) => {
    for (const b of state?.blasts ?? []) {
      const key = `${b.prop}:${b.tick}`, prop = nominaData.obstaculos[b.prop];
      if (burst.has(key)) continue; burst.add(key);
      if (prop && tick - b.tick < networkConfig.simulationHz) explodeAt(prop.x, prop.z);
    }
    if (burst.size > 400) burst.clear();
    const recent = [...(state?.blasts ?? [])].slice(-blastSlots.length);
    blastSlots.forEach((slot, i) => {
      const blast = recent[i], prop = blast && nominaData.obstaculos[blast.prop], age = blast ? (tick - blast.tick) / networkConfig.simulationHz : 99;
      if (!blast || !prop || age < 0 || age > blastConfig.memorySeconds) { slot.flash.isVisible = false; slot.flame.isVisible = false; return; }
      const t = performance.now() / 1000;
      slot.flash.isVisible = age < 0.45; slot.flash.position.set(prop.x, 1.1, prop.z); slot.flash.scaling.setAll(0.4 + age * 3.2);
      blastFlash.alpha = Math.max(0, 0.9 - age * 2);
      slot.flame.isVisible = age < blastConfig.memorySeconds - 0.5; slot.flame.position.set(prop.x, 1.2 + Math.sin(t * 17 + i) * 0.12, prop.z);
      slot.flame.scaling.set(1 + Math.sin(t * 23 + i) * 0.25, 1.4 + Math.sin(t * 31 + i) * 0.35, 1 + Math.cos(t * 19 + i) * 0.25);
    });
  };

  // Obstáculos móviles: cada uno sigue el reloj de la ronda (el mismo que usa el servidor para los golpes), así todos ven lo mismo.
  const obstacleContainers = new Map<string, Awaited<ReturnType<typeof LoadAssetContainerAsync>>>();
  for (const placed of nominaObstaculos) {
    if (obstacleContainers.has(placed.tipo)) continue;
    const url = obstacleUrl(obstaculoDatos(placed.tipo).archivo);
    if (!url) throw new Error(`Falta el obstáculo ${placed.tipo} para el mapa de nómina.`);
    obstacleContainers.set(placed.tipo, await LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } }));
  }
  const obstacles = nominaObstaculos.map((placed, index) => {
    const root = new TransformNode(`obstaculo-movil-${index}`, scene); root.position.set(placed.x, 0, placed.z); root.rotation.y = placed.yaw;
    const instance = obstacleContainers.get(placed.tipo)!.instantiateModelsToScene(name => `${name}-mov-${index}`, false);
    for (const node of instance.rootNodes) (node as TransformNode).parent = root;
    for (const mesh of root.getChildMeshes()) { mesh.isPickable = false; shadows.addShadowCaster(mesh, false); mesh.receiveShadows = true; }
    for (const group of instance.animationGroups) group.stop();
    const group = instance.animationGroups.find(g => g.name.startsWith(`${obstaculoDatos(placed.tipo).clip}-mov-`)) ?? null;
    if (group) { group.start(false, 1, group.from, group.to); group.pause(); }
    return { placed, root, group };
  });
  /** Pone cada obstáculo en el cuadro que le toca a los `seconds` de la ronda; los muy lejanos no se dibujan ni se animan. */
  const updateObstacles = (seconds: number, where: { x: number; z: number }) => {
    for (const o of obstacles) {
      const near = Math.abs(o.placed.z - where.z) < 170;
      o.root.setEnabled(near);
      if (!near || !o.group) continue;
      const frames = obstaculoDatos(o.placed.tipo).cuadros - 1;
      o.group.goToFrame(o.group.from + (o.group.to - o.group.from) * (obstaculoCuadro(o.placed, seconds) / frames));
    }
  };

  let angle = 0;
  const aim = new Vector3(), muzzle = new Vector3(), mid = new Vector3();
  /** Gira a Omino-Pal según la fase y dibuja los disparos. `where` da dónde está cada persona para apuntarle. */
  const updatePayroll = (state: PayrollState | undefined, tick: number, dt: number, where?: (id: string) => Point | undefined) => {
    const watching = !!state && (state.phase === 'watching');
    angle += ((watching ? Math.PI : 0) - angle) * Math.min(1, dt * 14);
    mino.rotation.y = angle;
    lampMaterial.emissiveColor = watching ? new Color3(1, 0.1, 0.1) : new Color3(0.2, 0.9, 0.3);
    lamp.scaling.setAll(1 + 0.12 * Math.sin(performance.now() / (state ? Math.max(60, state.songTicks * 3) : 300)));
    drawBlasts(state, tick);
    for (const c of cannons) { c.flash.isVisible = false; c.trace.isVisible = false; c.aimed = 0; }
    for (const shot of state?.shots ?? []) {
      const c = cannons[shot.cannon], target = where?.(shot.id); const age = (tick - shot.tick) / networkConfig.simulationHz;
      if (!c || !target || age < 0 || age > aimSeconds) continue;
      aim.set(target.x, target.y + 1.4, target.z); c.pivot.lookAt(aim); c.aimed = 1;
      if (age < flashSeconds) {
        c.flash.isVisible = true; c.flash.scaling.setAll(1 - age / flashSeconds * 0.5);
        c.flash.computeWorldMatrix(true); muzzle.copyFrom(c.flash.getAbsolutePosition());
        mid.copyFrom(muzzle).addInPlace(aim).scaleInPlace(0.5);
        c.trace.position.copyFrom(mid); c.trace.scaling.z = Vector3.Distance(muzzle, aim); c.trace.lookAt(aim); c.trace.isVisible = true;
      }
    }
    // Los cañones sin víctima vuelven a mirar al campo.
    for (const c of cannons) if (!c.aimed) c.pivot.lookAt(c.rest);
  };
  return { scene, shadows, enableAudio: () => {}, setAudioSink: (_sink: BuildingAudioSink | null) => {},
    setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; }, setDynamicShadows: (_enabled: boolean) => {},
    update: (_y: number, _state: MapState, _tick: number, _liftY: number) => {}, updatePayroll, updateObstacles,
    snapshot: () => ({ id: 'nomina', meshes: scene.meshes.length, triangles: 0, texturesReady: true }),
    dispose: () => {} };
}
