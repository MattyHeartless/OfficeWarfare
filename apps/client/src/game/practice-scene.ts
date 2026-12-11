import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { practiceMap } from '@office/game-config/practice-map';
import { fpsConfig } from '@office/game-config';

export function createPracticeScene(engine: AbstractEngine) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.77, 0.85, 0.88, 1);
  scene.ambientColor = new Color3(0.08, 0.1, 0.12);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  const ambient = new HemisphericLight('ambient', new Vector3(0.1, 1, 0.2), scene);
  ambient.intensity = 0.65; ambient.groundColor = new Color3(0.4, 0.43, 0.47);
  const sun = new DirectionalLight('sun', new Vector3(-0.6, -1, 0.45), scene);
  sun.position = new Vector3(12, 24, -12); sun.intensity = 0.75;
  sun.shadowMinZ = 1; sun.shadowMaxZ = 65;
  const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.003; shadows.normalBias = 0.06;
  // En esta fase solo se mueve la cámara; no recalcular sombras de muebles estáticos.
  const shadowMap = shadows.getShadowMap();
  if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const materials = new Map<string, StandardMaterial>();
  const groups = new Map<StandardMaterial, Mesh[]>();
  function material(color: string, glow = false) {
    const key = color + String(glow);
    let mat = materials.get(key);
    if (!mat) {
      mat = new StandardMaterial(key, scene); mat.diffuseColor = Color3.FromHexString(color);
      mat.specularColor = new Color3(0.07, 0.07, 0.07);
      if (glow) mat.emissiveColor = Color3.FromHexString(color).scale(0.6);
      materials.set(key, mat);
    }
    return mat;
  }
  function register(mesh: Mesh, color: string, glow = false) {
    const mat = material(color, glow); mesh.material = mat;
    const group = groups.get(mat) ?? []; group.push(mesh); groups.set(mat, group);
    return mesh;
  }
  function box(name: string, x: number, y: number, z: number, w: number, h: number, d: number, color: string, glow = false) {
    const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    mesh.position.set(x, y + h / 2, z);
    return register(mesh, color, glow);
  }
  function label(name: string, text: string, x: number, y: number, z: number, width: number, bg = '#233c3e', fg = '#e4f0cf') {
    const texture = new DynamicTexture(name, { width: 1024, height: 256 }, scene, false);
    texture.drawText(text, null, 160, "bold 76px 'OW Fira Sans', sans-serif", fg, bg, true);
    const mat = new StandardMaterial(`${name}-label`, scene); mat.diffuseTexture = texture;
    mat.emissiveColor = new Color3(0.5, 0.5, 0.5); mat.backFaceCulling = false;
    const plane = MeshBuilder.CreatePlane(name, { width, height: width / 4 }, scene);
    plane.position.set(x, y, z); plane.material = mat;
  }
  for (const solid of practiceMap.solids) {
    const { min, max, surface, id } = solid;
    const x = (min.x + max.x) / 2, z = (min.z + max.z) / 2;
    const w = max.x - min.x, h = max.y - min.y, d = max.z - min.z;
    if (surface === 'desk') {
      box(`${id}-top`, x, max.y - 0.13, z, w, 0.13, d, '#ceb88c');
      for (const side of [-1, 1]) box(`${id}-base-${side}`, x + side * (w / 2 - 0.18), min.y, z, 0.18, h - 0.13, d - 0.12, '#33535a');
      box(`${id}-drawers`, x - w / 2 + 0.6, min.y + 0.08, z, 0.8, h - 0.21, d - 0.2, '#e3ddcc');
    } else if (id === 'wall-east' || id === 'wall-west') {
      box(id, x, 0, z, w, 0.85, d, '#ece7d9');
      box(`${id}-glass`, x, 0.85, z, w * 0.6, 3.2, d, '#b3d3d9');
      for (let i = -14; i <= 14; i += 4) box(`${id}-frame-${i}`, x - Math.sign(x) * 0.05, 0.85, i, 0.32, 3.5, 0.12, '#37606a');
      box(`${id}-header`, x, 4, z, w + 0.15, 0.4, d, '#e5e0d2');
    } else {
      const colors = { floor: '#d8d3c5', wall: '#ece7d9', divider: '#3e6870', platform: '#ce7548', ceiling: '#e1b75c' };
      box(id, x, min.y, z, w, h, d, colors[surface]);
      if (surface === 'divider') box(`${id}-cap`, x, max.y, z, w + 0.04, 0.035, d + 0.04, '#9aaf9b');
    }
  }
  // Visuales sin autoridad: la colisión procede únicamente de practiceMap.solids.
  for (const z of [-5, 2, 9]) for (const x of [-6, 6]) {
    for (const offset of [-0.85, 0.85]) {
      const cx = x + offset;
      box('monitor-stand', cx, 0.85, z + 0.3, 0.12, 0.25, 0.12, '#24383e');
      box('monitor', cx, 1.05, z + 0.3, 0.9, 0.55, 0.08, '#24383e');
      box('screen', cx, 1.09, z + 0.25, 0.81, 0.46, 0.015, '#8dc6bd', true);
      for (let line = 0; line < 3; line++) box('screen-line', cx - 0.08, 1.17 + line * 0.1, z + 0.238, 0.5 - line * 0.1, 0.025, 0.01, '#d8ebc2', true);
      box('keyboard', cx, 0.85, z - 0.25, 0.7, 0.035, 0.23, '#52666a');
      box('chair-seat', cx, 0.43, z - 1.25, 0.65, 0.15, 0.65, '#a96642');
      box('chair-back', cx, 0.52, z - 1.5, 0.65, 0.62, 0.12, '#a96642');
      box('chair-leg', cx, 0, z - 1.25, 0.1, 0.43, 0.1, '#34474a');
    }
  }
  // Alfombra central, juntas del suelo y guía de recorrido.
  box('ceiling', 0, 4.42, 0, 32, 0.12, 32, '#dedfd7');
  material('#dedfd7').emissiveColor = Color3.FromHexString('#dedfd7').scale(0.2);
  box('carpet', 0, 0.002, 0, 4.6, 0.008, 27, '#527c7b');
  for (let z = -14; z < 16; z += 2) box('lane', 0, 0.012, z, 0.06, 0.008, 0.65, '#d6ddaa');
  for (let x = -14; x <= 14; x += 4) box('floor-seam', x, 0.001, 0, 0.015, 0.005, 31.6, '#c0bdb3');
  for (const z of [-9, -2, 5, 12]) {
    box('ceiling-beam', 0, 4.1, z, 31.5, 0.25, 0.25, '#ede9da');
    for (const x of [-6, 0, 6]) box('ceiling-light', x, 4.05, z, 2, 0.06, 0.36, '#fff4d6', true);
  }
  function plant(x: number, z: number) {
    const pot = MeshBuilder.CreateCylinder('pot', { diameterTop: 0.65, diameterBottom: 0.45, height: 0.6, tessellation: 8 }, scene);
    pot.position.set(x, 0.3, z); register(pot, '#e2c4a3');
    box('stem', x, 0.6, z, 0.08, 0.9, 0.08, '#5c6b45');
    for (const [dx, y, dz] of [[0, 1.5, 0], [-0.25, 1.1, 0.12], [0.2, 1.2, -0.15]]) {
      const leaf = MeshBuilder.CreateSphere('leaves', { diameter: 0.9, segments: 3 }, scene);
      leaf.scaling.set(0.8, 1.1, 0.75); leaf.position.set(x + dx!, y!, z + dz!); register(leaf, '#668361');
    }
  }
  for (const x of [-14.5, 14.5]) for (const z of [-13, 13]) plant(x, z);
  label('brand', 'OFFICE / WARFARE', 0, 2.8, 15.76, 7);
  label('reception-sign', '01 / RECEPCIÓN', -8, 2.7, -15.7, 5);
  label('passage-sign', 'AGÁCHATE', 12, 2.1, -2.95, 2.8, '#e1b75c', '#233c3e');
  label('jump-sign', 'SALTA / 02', -12, 2.7, 15.7, 4, '#ce7548', '#fff1df');
  // Fusionar geometría estática por material: el número de muebles no multiplica draw calls.
  const receiverOnly = new Set(['#dedfd7', '#d8d3c5', '#527c7b', '#c0bdb3'].map((color) => material(color)));
  for (const [mat, meshes] of groups) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) throw new Error(`No se pudo construir el grupo visual ${mat.name}.`);
    merged.name = `static-${mat.name}`; merged.receiveShadows = true; merged.freezeWorldMatrix();
    if (!receiverOnly.has(mat)) shadows.addShadowCaster(merged);
  }
  return { scene, shadows, setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; },
    setDynamicShadows: (enabled: boolean) => {
      const map = shadows.getShadowMap();
      const rate = enabled ? RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME : RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      if (map && map.refreshRate !== rate) map.refreshRate = rate;
    } };
}
