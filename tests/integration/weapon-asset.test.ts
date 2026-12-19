import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { weaponAssets } from '@office/game-config/weapon-assets';
it('importa el GLB real y conserva geometría, clips y puntos de efectos', async () => {
  registerBuiltInLoaders(); const engine = new NullEngine(); const scene = new Scene(engine);
  try {
    const bytes = await readFile('assets/optimized/weapons/ow-2000/ow-2000.glb');
    const container = await LoadAssetContainerAsync(new Uint8Array(bytes), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true, animationStartMode: 0 } } });
    expect(container.meshes.filter((mesh) => mesh.getTotalVertices() > 0)).toHaveLength(8);
    expect(container.meshes.reduce((sum, mesh) => sum + mesh.getTotalIndices() / 3, 0)).toBe(11770);
    expect(container.animationGroups.map((clip) => clip.name).sort()).toEqual(Object.values(weaponAssets['ow-2000'].animations).sort());
    const nodes = [...container.meshes, ...container.transformNodes];
    for (const socket of Object.values(weaponAssets['ow-2000'].sockets)) expect(nodes.some((node) => node.name === socket)).toBe(true);
    for (const clip of container.animationGroups) { expect(clip.targetedAnimations.length).toBeGreaterThan(0); expect(clip.to).toBeGreaterThan(clip.from); }
    container.addAllToScene();
    const anchor = new TransformNode('weapon-test', scene); anchor.rotation.y = weaponAssets['ow-2000'].firstPerson.rotation.y;
    for (const root of container.rootNodes) root.parent = anchor;
    const muzzle = nodes.find((node) => node.name === 'Muzzle')!;
    const hammer = nodes.find((node) => node.name === 'Hammer')!;
    muzzle.computeWorldMatrix(true); hammer.computeWorldMatrix(true);
    expect(muzzle.getAbsolutePosition().z).toBeGreaterThan(hammer.getAbsolutePosition().z);
    container.dispose();
  } finally { scene.dispose(); engine.dispose(); }
});

for (const id of ['ow-engrapadora', 'ow-rayo', 'ow-impresora', 'ow-50'] as const) it(`el GLB de ${id} trae todos sus clips y puntos de efectos`, async () => {
  registerBuiltInLoaders(); const engine = new NullEngine(); const scene = new Scene(engine);
  try {
    const bytes = await readFile(`assets/optimized/weapons/${id}/${id}.glb`);
    const container = await LoadAssetContainerAsync(new Uint8Array(bytes), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true, animationStartMode: 0 } } });
    expect(container.meshes.some((mesh) => mesh.getTotalVertices() > 0)).toBe(true);
    const clips = container.animationGroups.map((clip) => clip.name);
    for (const name of Object.values(weaponAssets[id].animations)) expect(clips).toContain(name);
    const nodes = [...container.meshes, ...container.transformNodes];
    for (const socket of Object.values(weaponAssets[id].sockets)) expect(nodes.some((node) => node.name === socket)).toBe(true);
    for (const clip of container.animationGroups) { expect(clip.targetedAnimations.length).toBeGreaterThan(0); expect(clip.to).toBeGreaterThan(clip.from); }
    container.dispose();
  } finally { scene.dispose(); engine.dispose(); }
});
