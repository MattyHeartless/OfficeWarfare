/** «Corre por tu nómina»: reglas y tiempos. Todo lo decide el servidor; el cliente solo muestra. */
export const payrollConfig = Object.freeze({
  /** En grupo hacen falta dos; en una sala de «Solo» basta una persona. */
  minPlayers: 2,
  /** Tiempo total por defecto, en segundos; si se acaba, a quien no cruzó le dispara Omino-Pal. */
  defaultSeconds: 180,
  /** La primera canción dura lo que el archivo (cancion.wav: 3.39 s) y cada vuelta se acorta (canta más rápido), sin bajar del mínimo (1.7 veces más rápido). */
  songSeconds: 3.39, songAudioSeconds: 3.3883, songSpeedUp: 0.975, songMinSeconds: 2.0,
  /** Cuando Omino-Pal se voltea, los francotiradores de las bardas vigilan. Omino-Pal no dispara: lo hacen los cañones. */
  /** Omino-Pal mira a los jugadores entre estos dos tiempos, al azar en cada vuelta (a veces poco, a veces mucho), contado desde que termina la canción. */
  watchMinSeconds: 3, watchMaxSeconds: 7,
  /** Al acabar la canción Omino-Pal tarda un rato al azar (de 0 a esto) en voltearse: nadie sabe cuándo viene el giro. */
  turnDelayMaxSeconds: 1.5,
  /** Margen para frenar tras la canción: reacción, conexión y que el personaje se detenga. Hasta aquí nadie es castigado. */
  graceSeconds: 0.6,
  /** Omino-Pal vuelve a darles la espalda. Ya se puede mover. */
  returnSeconds: 0.7,
  /** Más que esto, en metros por segundo, cuenta como moverse. */
  stillMetersPerSecond: 0.3,
  /** Mover la cámara también cuenta: si giras más de estos grados (de lado o arriba y abajo) desde que se acabó el margen, cuenta como moverse. Una temblorina mínima del mouse no. */
  lookDegrees: 2,
  /** Pausa tras el último disparo antes de mostrar los resultados o de pasar a la siguiente ronda. */
  closeSeconds: 2.5,
  /** Antes del conteo de 3 s se muestran las instrucciones sencillas del juego durante este tiempo. */
  briefingSeconds: 10,
  /** Entre rondas: se muestran quiénes siguen y los sobrevivientes vuelven a la salida. */
  intermissionSeconds: 6,
  /** Cada ronda da menos tiempo que la anterior, sin bajar de un mínimo, para que no se alargue si todos llegan. */
  roundStepSeconds: 20, minRoundSeconds: 60
});
/**
 * Stamina de «Corre por tu nómina» (la lleva el servidor; el cliente la predice igual): correr con Shift la gasta, quedarte quieto la
 * recupera más rápido que caminar, y si se acaba quedas agotado: solo caminas, más lento, hasta recuperar un poco.
 */
export const staminaConfig = Object.freeze({
  /** Segundos corriendo para vaciar la barra completa. */
  sprintSeconds: 4,
  /** Segundos para llenarla completa quieto o caminando (recargar siempre es más lento que gastar). */
  stillRegenSeconds: 25, walkRegenSeconds: 80,
  /** Agotado: hasta llegar a esta fracción de la barra solo se camina, y a esta fracción de la velocidad normal. */
  recoverAt: 0.4, tiredSpeed: 0.6
});
export const payrollChoices = Object.freeze({ timeSeconds: [120, 180, 240, 300] as readonly number[] });
/** Cuánto dura la canción de la vuelta `cycle` (empieza en 1). */
/** Tiempo para llegar a la meta en la ronda `round` (empieza en 1), dado el tiempo elegido para la primera. */
export const roundSecondsFor = (first: number, round: number) => Math.max(Math.min(first, payrollConfig.minRoundSeconds), first - payrollConfig.roundStepSeconds * (round - 1));
export const songSecondsFor = (cycle: number) => Math.max(payrollConfig.songMinSeconds, payrollConfig.songSeconds * payrollConfig.songSpeedUp ** (cycle - 1));
