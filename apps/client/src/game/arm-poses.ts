/**
 * Poses de brazos de Corre por tu nómina. Sin armas, los demás no sostienen nada: cada persona toma una pose
 * al azar (siempre la misma para la misma persona) y se mueve por código sobre los huesos, como el nado y el empujón.
 * Esta parte no usa Babylon: solo elige la pose y guarda los ángulos, para poder probarla sola.
 */
export const armPoses = ['surrender', 'phone', 'texting', 'naruto'] as const;
/** Festejos del podio: no entran en el sorteo de las poses de la partida. */
export const celebrationPoses = ['cheer', 'fist', 'hello'] as const;
export type ArmPose = (typeof armPoses)[number] | (typeof celebrationPoses)[number];

/**
 * Ángulos en radianes, siempre para el brazo izquierdo; el derecho es el espejo.
 * - `flex`: sube el brazo al frente (negativo, lo manda hacia atrás).
 * - `abduct`: lo separa del cuerpo (negativo, lo cruza hacia el pecho).
 * - `bend`: dobla el codo. `turn`: gira el antebrazo hacia el cuerpo.
 * - `wflex` y `wturn`: lo mismo para la muñeca (hacia dónde apuntan los dedos).
 * - `grip`: cuánto se cierran los dedos (0 abiertos, 1 agarrando el celular).
 * - `runFlex`: lo que se suma a `flex` al ir corriendo.
 * - `wave`: cuánto agita el brazo (0 = quieto): suben y bajan a destiempo, se abren y cierran, y los codos se doblan y estiran.
 */
export interface ArmAngles { flex: number; abduct: number; bend: number; turn: number; wflex: number; wturn: number; grip: number; runFlex: number; wave: number }

/** Movimiento de la cabeza: `pitch` agacha (+) o levanta, `roll` la ladea hacia el lado del celular, `nod` asiente y `sway` la gira de un lado a otro. */
export interface HeadMotion { pitch: number; roll: number; nod: number; nodSpeed: number; sway: number }

/**
 * - `lean`: cuánto se inclina el torso al frente mientras corre; la cabeza se endereza para seguir mirando al frente.
 * - `phone`: lleva un celular: `ear` pegado a la oreja de la mano `mainSide`, o `screen` con las dos manos frente al pecho.
 * - `mainSide` es el lado (1 izquierdo, -1 derecho) que sostiene el celular en `ear`; `free` son los ángulos del otro brazo.
 */
export interface ArmPoseSpec extends ArmAngles { lean: number; head?: HeadMotion; phone?: 'ear' | 'screen'; mainSide?: 1 | -1; free?: ArmAngles }

/** Los ángulos que le tocan a un brazo (`side`: 1 izquierdo, -1 derecho). */
export function armAnglesFor(spec: ArmPoseSpec, side: number): ArmAngles {
  return spec.free && spec.mainSide !== undefined && side !== spec.mainSide ? spec.free : spec;
}

const still = { wflex: 0, wturn: 0, grip: 0, runFlex: 0, wave: 0 };

export const armPoseSpecs: Record<ArmPose, ArmPoseSpec> = {
  surrender: { flex: 2.75, abduct: -0.15, bend: 0.3, turn: 0, ...still, wave: 1, lean: 0 },
  // La mano derecha lleva el celular a la oreja (ángulos sacados con el esqueleto del personaje); la otra gesticula.
  phone: {
    flex: 1.8, abduct: 0.86, bend: 2.48, turn: 0.18, ...still, wflex: -0.9, grip: 1, lean: 0, phone: 'ear', mainSide: -1,
    head: { pitch: 0.04, roll: 0.14, nod: 0.09, nodSpeed: 3.1, sway: 0.12 },
    free: { flex: 0.5, abduct: 0.2, bend: 1.3, turn: 0.3, ...still, grip: 0.3, wave: 0.8 },
  },
  // Las dos manos sostienen el celular frente al pecho y la cabeza mira hacia abajo, a la pantalla.
  texting: {
    flex: 0.66, abduct: 0, bend: 1.19, turn: 0.89, ...still, wturn: -0.64, grip: 1, lean: 0, phone: 'screen',
    head: { pitch: 0.5, roll: 0, nod: 0.03, nodSpeed: 2, sway: 0.05 },
  },
  // Los dos brazos arriba en V, sacudiéndolos.
  cheer: { flex: 2.8, abduct: -0.5, bend: 0.3, turn: 0, ...still, grip: 1, wave: 0.45, lean: 0 },
  // Un puño arriba que bombea; el otro brazo descansa algo abierto.
  fist: { flex: 2.5, abduct: -0.2, bend: 0.9, turn: 0, ...still, grip: 1, wave: 0.7, lean: 0, mainSide: -1, free: { flex: 0.1, abduct: 0.25, bend: 0.3, turn: 0, ...still } },
  // Saluda al público con una mano en alto.
  hello: { flex: 2.6, abduct: -0.45, bend: 0.5, turn: 0, ...still, wave: 0.6, lean: 0, mainSide: 1, free: { flex: 0.1, abduct: 0.2, bend: 0.25, turn: 0, ...still } },
  naruto: { flex: -1, abduct: 0.1, bend: 0.1, turn: 0, ...still, runFlex: -0.45, lean: 0.55 },
};

/** Número fijo a partir del id (FNV-1a): el mismo id siempre da la misma pose, y los ids de los bots se reparten parejo. */
export function armPoseFor(id: string): (typeof armPoses)[number] {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) { hash ^= id.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
  // Sin este último revoltijo, ids que solo cambian en el último dígito (bot-1, bot-2…) caerían en poses seguidas.
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x2c1b3c6d) >>> 0; hash = (hash ^ (hash >>> 12)) >>> 0;
  return armPoses[hash % armPoses.length]!;
}
