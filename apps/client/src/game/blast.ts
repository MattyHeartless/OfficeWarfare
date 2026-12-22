import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

type Vec3 = { x: number; y: number; z: number };
/** Explosión grande (fuego, humo, pedazos y destello): la usan el helicóptero y la bazooka. */
export function createBlast(scene: Scene) {
  const material = (name: string, color: Color3, glow: boolean) => {
    const m = new StandardMaterial(name, scene);
    if (glow) { m.emissiveColor = color; m.disableLighting = true; } else { m.diffuseColor = color; m.specularColor = Color3.Black(); }
    return m;
  };
  const hot = material('blast-hot', new Color3(1, 0.85, 0.35), true), fire = material('blast-fire', new Color3(1, 0.4, 0.05), true);
  const smoke = material('blast-smoke', new Color3(0.13, 0.12, 0.11), false), metal = material('blast-metal', new Color3(0.07, 0.07, 0.08), false);
  const root = new TransformNode('heli-blast', scene);
  const piece = (kind: 'fire' | 'smoke' | 'debris', i: number) => {
    const mesh = kind === 'debris' ? MeshBuilder.CreateBox('blast-debris', { width: 0.3 + Math.random() * 1.1, height: 0.12, depth: 0.3 + Math.random() * 0.6 }, scene) : MeshBuilder.CreateIcoSphere('blast-puff', { radius: 1, subdivisions: 2 }, scene);
    mesh.parent = root; mesh.isPickable = false; mesh.material = kind === 'debris' ? metal : kind === 'smoke' ? smoke : i % 3 ? fire : hot;
    mesh.setEnabled(false);
    return { kind, mesh, velocity: new Vector3(), delay: 0, life: 1, size: 1 };
  };
  const pieces = [...Array.from({ length: 14 }, (_, i) => piece('fire', i)), ...Array.from({ length: 16 }, (_, i) => piece('smoke', i)), ...Array.from({ length: 22 }, (_, i) => piece('debris', i))];
  const light = new PointLight('heli-blast-light', Vector3.Zero(), scene);
  light.diffuse = new Color3(1, 0.6, 0.2); light.range = 45; light.intensity = 0;
  let age = -1, floor = 0;
  const random = (spread: number) => (Math.random() - 0.5) * spread;
  return {
    start(at: Vec3) {
      age = 0; floor = at.y + 0.1; light.position.set(at.x, at.y + 3, at.z);
      for (const p of pieces) {
        p.mesh.position.set(at.x + random(p.kind === 'debris' ? 2 : 5), at.y + 1 + Math.random() * 2, at.z + random(p.kind === 'debris' ? 2 : 5));
        p.velocity.set(random(p.kind === 'debris' ? 18 : 6), p.kind === 'debris' ? 4 + Math.random() * 12 : p.kind === 'smoke' ? 2 + Math.random() * 4 : 1 + Math.random() * 5, random(p.kind === 'debris' ? 18 : 6));
        p.delay = p.kind === 'smoke' ? 0.15 + Math.random() * 2.5 : p.kind === 'fire' ? Math.random() * 0.25 : 0;
        p.life = p.kind === 'smoke' ? 3 + Math.random() * 2 : p.kind === 'fire' ? 0.5 + Math.random() * 0.7 : 5;
        p.size = p.kind === 'smoke' ? 1.2 + Math.random() * 1.6 : p.kind === 'fire' ? 1.5 + Math.random() * 2 : 1;
        p.mesh.rotation.set(random(6), random(6), random(6));
      }
    },
    update(dt: number) {
      if (age < 0) return;
      age += dt;
      light.intensity = Math.max(0, 6 * (1 - age / 0.9));
      let alive = false;
      for (const p of pieces) {
        const t = (age - p.delay) / p.life;
        p.mesh.setEnabled(t >= 0 && t < 1);
        if (t < 1) alive = true;
        if (t < 0 || t >= 1) continue;
        p.mesh.position.addInPlace(p.velocity.scale(dt));
        if (p.kind === 'debris') {
          p.velocity.y -= 16 * dt; p.mesh.rotation.x += dt * 7; p.mesh.rotation.z += dt * 5;
          if (p.mesh.position.y < floor) { p.mesh.position.y = floor; p.velocity.setAll(0); p.mesh.rotation.set(0, p.mesh.rotation.y, 0); }
        } else {
          p.velocity.scaleInPlace(Math.max(0, 1 - dt * 1.5));
          p.mesh.scaling.setAll(p.size * (0.3 + 0.7 * Math.min(1, t * 4)) * (p.kind === 'smoke' ? 1 + t * 0.6 : 1));
          p.mesh.visibility = p.kind === 'smoke' ? 0.75 * (1 - t) : 1 - t * t;
        }
      }
      if (!alive) age = -1;
    },
    dispose() { light.dispose(); root.dispose(false, true); }
  };
}
