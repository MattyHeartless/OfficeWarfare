import type { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
export interface Expulsiones {
  disparar(arma: string, nodos: { puerto: TransformNode; boca: TransformNode }): void;
  update(dt: number): void;
  vivos(): number;
  limpiar(): void;
}
export function crearExpulsiones(
  babylon: Record<string, unknown>, scene: Scene, moldes: { casquillo: Mesh; casquilloRifle: Mesh; grapa: Mesh },
  opciones?: { suelo?: (pos: Vector3) => number; alRebotar?: (arma: string, pos: Vector3) => void }
): Expulsiones;
