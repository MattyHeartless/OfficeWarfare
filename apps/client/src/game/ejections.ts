import type { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { crearExpulsiones } from './expulsiones.js';
import modelUrl from '../../../../assets/optimized/effects/expulsiones/OWExpulsiones.glb?url';

/** Lo que escupe cada arma al disparar (casquillos, grapas, tinta, chispas). Solo visual; una instancia por escena. */
export async function createEjections(scene: Scene, options: Parameters<typeof crearExpulsiones>[3] = {}, size = 1) {
  registerBuiltInLoaders();
  const container = await LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb' });
  container.addAllToScene();
  const mold = (name: string) => {
    const mesh = container.meshes.find((m) => m.name === name);
    if (!(mesh instanceof Mesh)) throw new Error(`Falta la pieza ${name} de las expulsiones.`);
    // Las copias heredan el padre del molde, y la raíz del GLB las reflejaría de izquierda a derecha.
    mesh.parent = null;
    if (size !== 1) mesh.bakeTransformIntoVertices(Matrix.Scaling(size, size, size));
    return mesh;
  };
  return crearExpulsiones({ Vector3, Quaternion, Color3, StandardMaterial, MeshBuilder, DynamicTexture, Mesh }, scene,
    { casquillo: mold('Casquillo'), casquilloRifle: mold('CasquilloRifle'), grapa: mold('GrapaUsada') }, options);
}
export type Ejections = Awaited<ReturnType<typeof createEjections>>;
