import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { fpsConfig, movementConfig } from '@office/game-config';
import type { ViewSettings, BoxCollider } from '@office/game-config';
import { rayBox, lookDirection } from '@office/simulation';
import type { MovementState } from '@office/simulation';
import { huntConfig } from '@office/game-config/prop-hunt';
export class CameraController {
  readonly camera: UniversalCamera;
  private eyeHeight = movementConfig.standingHeight - fpsConfig.eyeInset;
  private bobPhase = 0;
  private fov = Math.PI / 2;
  constructor(scene: Scene) {
    this.camera = new UniversalCamera('fps-camera', Vector3.Zero(), scene);
    this.camera.inputs.clear(); this.camera.minZ = 0.05; this.camera.maxZ = 100;
    this.camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
  }
  update(previous: MovementState, current: MovementState, alpha: number, yaw: number, pitch: number, aim: boolean, settings: ViewSettings, dt: number, running: boolean, solids: readonly BoxCollider[], followHeight: number | null = null) {
    const blend = 1 - Math.exp(-fpsConfig.cameraResponse * dt);
    this.eyeHeight += ((current.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset - this.eyeHeight) * blend;
    this.fov += ((settings.fov * Math.PI / 180) * (aim ? fpsConfig.aimFovMultiplier : 1) - this.fov) * blend;
    const speed = Math.hypot(current.velocity.x, current.velocity.z);
    this.bobPhase += dt * fpsConfig.bobFrequency * Math.min(1.5, speed / movementConfig.walkSpeed);
    const bob = settings.headBob && running && current.grounded ? Math.sin(this.bobPhase) * fpsConfig.bobAmplitude * Math.min(1, speed) : 0;
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    this.camera.position.set(lerp(previous.position.x, current.position.x), lerp(previous.position.y, current.position.y) + this.eyeHeight + bob, lerp(previous.position.z, current.position.z));
    // La transición de altura nunca lleva el ojo al interior de un techo bajo.
    for (const solid of solids) {
      const p = this.camera.position;
      if (p.x > solid.min.x && p.x < solid.max.x && p.z > solid.min.z && p.z < solid.max.z && solid.min.y > current.position.y + fpsConfig.groundTolerance) {
        p.y = Math.min(p.y, solid.min.y - this.camera.minZ);
      }
    }
    // Disfrazado: cámara en tercera persona, sin atravesar muros. La mira sigue la misma línea.
    if (followHeight !== null) {
      const focus = { x: this.camera.position.x, y: lerp(previous.position.y, current.position.y) + followHeight, z: this.camera.position.z };
      const forward = lookDirection(yaw, pitch), back = { x: -forward.x, y: -forward.y, z: -forward.z };
      let distance: number = huntConfig.cameraDistance;
      for (const solid of solids) { const hit = rayBox(focus, back, solid, distance + 0.2); if (hit !== null) distance = Math.min(distance, Math.max(0.1, hit - 0.2)); }
      this.camera.position.set(focus.x + back.x * distance, focus.y + back.y * distance, focus.z + back.z * distance);
    }
    this.camera.rotation.set(pitch, yaw, 0); this.camera.fov = this.fov;
  }
  dispose() { this.camera.dispose(); }
}
