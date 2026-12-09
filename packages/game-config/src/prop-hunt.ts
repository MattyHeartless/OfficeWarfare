/** Balance del modo Prop Hunt (ver assets/officewarfareCompleto/REGLAS.md). */
export const huntConfig = Object.freeze({
  minPlayers: 2, playersPerHunter: 5,
  startSeconds: 10, hideSeconds: 30, huntSeconds: 240, endSeconds: 10,
  foundSeconds: 5, hunterRespawnSeconds: 15, wrongShotDamage: 5,
  maxChanges: 3, noiseSeconds: 20, reach: 6,
  propSpeed: 3, turnRadiansPerSecond: 2.2,
  cameraDistance: 2.6, cameraRise: 0.6, cameraMaxHeight: 2.2
});
