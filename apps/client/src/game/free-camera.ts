import type { MovementInput } from '@office/simulation';

/** Cámara libre de Prop Hunt: vuela la vista y el objeto disfrazado se queda donde está, mirando a donde miraba. */
export interface PropView { position: { x: number; y: number; z: number }; bodyYaw: number; bodyPitch: number }

const speed = 4.5, fastSpeed = 9;
/** Hasta dónde puede alejarse del objeto: cubre cualquier mapa sin perderse en el vacío. */
const reach = 80;

export function flyCamera(camera: PropView, move: Pick<MovementInput, 'moveX' | 'moveZ' | 'jump' | 'crouch' | 'sprint'>, yaw: number, pitch: number, body: PropView['position'], dt: number, scale = 1) {
  const step = (move.sprint ? fastSpeed : speed) * dt * scale, flat = Math.cos(pitch), p = camera.position;
  // Se avanza hacia donde se mira; Espacio sube y C baja.
  p.x += (Math.sin(yaw) * flat * move.moveZ + Math.cos(yaw) * move.moveX) * step;
  p.z += (Math.cos(yaw) * flat * move.moveZ - Math.sin(yaw) * move.moveX) * step;
  p.y += (-Math.sin(pitch) * move.moveZ + Number(move.jump) - Number(move.crouch)) * step;
  for (const axis of ['x', 'y', 'z'] as const) p[axis] = Math.max(body[axis] - reach, Math.min(body[axis] + reach, p[axis]));
}

/** Lo que se manda mientras la cámara está libre: el objeto no se mueve ni hace nada. */
export const stillInput = <T extends object>(intent: T, camera: PropView) => ({ ...intent,
  moveX: 0, moveZ: 0, jump: false, crouch: false, sprint: false, aim: false, fire: false, reload: false, grenade: false, jug: false, draw: false,
  interact: false, liftFloor: null, transform: false, revert: false, freeze: false, clone: false, turn: 0, yaw: camera.bodyYaw });
