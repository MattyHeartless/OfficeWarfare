import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { fpsConfig, networkConfig } from '@office/game-config';
import { nominaData } from '@office/game-config/nomina-data';
import { propTypes } from '@office/simulation';
import type { PayrollState, MapState } from '@office/protocol';
import type { BuildingAudioSink } from './building-scene';
import minoUrl from '../../../../assets/optimized/environments/nomina/mino.glb?url';
import propsUrl from '../../../../assets/optimized/environments/prop-hunt/props.glb?url';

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

  let angle = 0;
  const aim = new Vector3(), muzzle = new Vector3(), mid = new Vector3();
  /** Gira a Omino-Pal según la fase y dibuja los disparos. `where` da dónde está cada persona para apuntarle. */
  const updatePayroll = (state: PayrollState | undefined, tick: number, dt: number, where?: (id: string) => Point | undefined) => {
    const watching = !!state && (state.phase === 'watching');
    angle += ((watching ? Math.PI : 0) - angle) * Math.min(1, dt * 14);
    mino.rotation.y = angle;
    lampMaterial.emissiveColor = watching ? new Color3(1, 0.1, 0.1) : new Color3(0.2, 0.9, 0.3);
    lamp.scaling.setAll(1 + 0.12 * Math.sin(performance.now() / (state ? Math.max(60, state.songTicks * 3) : 300)));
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
    update: (_y: number, _state: MapState, _tick: number, _liftY: number) => {}, updatePayroll,
    snapshot: () => ({ id: 'nomina', meshes: scene.meshes.length, triangles: 0, texturesReady: true }),
    dispose: () => {} };
}
