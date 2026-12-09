import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { characterCatalog, characterCategories, characterPieceColor } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';

/** Deja visibles las piezas elegidas y les pone sus colores. Devuelve los materiales creados. */
export function dressCharacter(root: TransformNode, look: CharacterLook, key: string, onWorn?: (mesh: AbstractMesh) => void): PBRMaterial[] {
  const descendants = root.getDescendants();
  const materials = new Set<PBRMaterial>();
  // El equipo suelto (chaleco antibalas) no es una pieza del catálogo: se muestra solo cuando el juego lo pida.
  for (const node of descendants) if (node.name.startsWith('Equipo_')) (node as TransformNode).setEnabled(false);
  for (const category of characterCategories) {
    for (const piece of characterCatalog[category]) {
      if (!piece.nodo) continue;
      const nodes = descendants.filter(({ name }) => name === piece.nodo);
      if (!nodes.length) throw new Error(`Falta la pieza del personaje ${piece.id}.`);
      for (const node of nodes) node.setEnabled(piece.id === look[category]);
      const meshes = root.getChildMeshes().filter((mesh) => nodes.some((node) => mesh === node || mesh.isDescendantOf(node)));
      for (const mesh of meshes) {
        if (!(mesh.material instanceof PBRMaterial)) continue;
        const material = mesh.material.clone(`${key}-${mesh.name}`);
        materials.add(material);
        if (mesh.material.name === 'tela' && category !== 'cabeza') {
          material.albedoColor = Color3.FromHexString(characterPieceColor(look, category)).toLinearSpace();
        }
        if (mesh.material.name === 'piel') material.albedoColor = Color3.FromHexString(characterPieceColor(look, 'piel')).toLinearSpace();
        if (category === 'accesorio') material.backFaceCulling = false;
        mesh.material = material;
        mesh.isPickable = false;
        if (piece.id === look[category]) onWorn?.(mesh);
      }
    }
  }
  return [...materials];
}
