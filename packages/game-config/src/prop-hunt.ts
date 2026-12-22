/** Balance del modo Prop Hunt (ver assets/officewarfareCompleto/REGLAS.md). */
export const huntConfig = Object.freeze({
  minPlayers: 2, playersPerHunter: 5,
  startSeconds: 10, hideSeconds: 30, huntSeconds: 300, endSeconds: 10,
  foundSeconds: 5,
  maxChanges: 3, noiseSeconds: 10,
  // Separación entre un escondido y el siguiente (se acorta si no caben todos en `noiseSeconds`).
  noiseGapSeconds: 1, reach: 6,
  // Clones señuelo que cada escondido puede dejar por ronda.
  maxClones: 3,
  // Puntos: la presa gana hasta survivalPoints según cuánto aguante, y un extra si no la encuentran.
  survivalPoints: 100, survivorBonus: 50, findPoints: 50,
  // Disfrazado se corre más que quien caza (4.5 caminando, 7 corriendo); Shift acelera.
  propSpeed: 7, propSprintSpeed: 9, turnRadiansPerSecond: 2.2,
  cameraDistance: 2.6, cameraRise: 0.6, cameraMaxHeight: 2.2
});
/** Lo que puede cambiar quien crea la sala. */
export interface HuntSettings { huntSeconds: number; hideSeconds: number; rounds: number }
export const defaultHuntSettings: Readonly<HuntSettings> = Object.freeze({ huntSeconds: huntConfig.huntSeconds, hideSeconds: huntConfig.hideSeconds, rounds: 3 });
export const huntSettingLimits = Object.freeze({ huntSeconds: [60, 900], hideSeconds: [10, 120], rounds: [1, 20] } as const);
export const huntSettingChoices = Object.freeze({ huntSeconds: [120, 180, 300, 420, 600], hideSeconds: [15, 30, 45, 60, 90], rounds: [1, 3, 5, 7, 10] } as const);
