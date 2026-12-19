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

/**
 * Bots de «Corre por tu nómina»: los maneja el servidor (corren cuando Omino-Pal canta y se congelan cuando mira). Se eligen en la sala de espera.
 * Con bots la partida no paga clips: sin ese freno, jugar contra los bots sería una forma fácil de juntarlos.
 */
export const botConfig = Object.freeze({
  max: 15,
  choices: [0, 1, 2, 3, 5, 7, 10, 15] as readonly number[],
  /** Cuánto tarda un bot en frenar tras terminar la canción (segundos, al azar por bot); Omino-Pal tarda aún más en voltearse. */
  reactionSeconds: [0.05, 0.45] as readonly [number, number],
  /** Una parte de los bots es torpe y frena más tarde: algunos caen en cada vuelta, como pasaría con gente. */
  sloppyShare: 0.1, sloppyReactionSeconds: [0.7, 1.4] as readonly [number, number],
  /** Los bots no ganan clips a nadie. */
  paysClips: false
});

/**
 * Empujar en «Corre por tu nómina» (tecla de usar, E): estorba a otro corredor. Lo decide el servidor.
 * Nunca adelanta a quien recibe el empujón (siempre sale hacia atrás o de lado), lo deja agotado un rato (camina lento, sin correr)
 * y, si Omino-Pal está vigilando, su movimiento forzado lo delata y cae.
 */
export const pushConfig = Object.freeze({
  /** Hasta dónde llega el brazo (m), qué tanto al frente tuyo (grados a cada lado) y diferencia de altura permitida (m). */
  rangeMeters: 1.8, coneDegrees: 60, heightMeters: 1.2,
  /** Velocidad con que sale despedido (m/s) y cuánto de lo que sale es hacia atrás como mínimo (0 a 1). */
  speed: 9, minBackward: 0.25,
  /** Al recibirlo la stamina baja a esto (agotado: camina lento hasta recuperarse). */
  staminaLeft: 0.25,
  /** Espera para volver a empujar (quien empuja) y protección de quien acaba de ser empujado (segundos). */
  cooldownSeconds: 3, shieldSeconds: 2.5,
  /** Cuánto tiempo se guarda el aviso de un empujón para mostrarlo (segundos). */
  memorySeconds: 3
});

/**
 * Objetos que explotan en «Corre por tu nómina»: al empezar cada ronda el servidor sortea cuáles (nadie lo sabe) y, si un corredor pasa
 * cerca de uno, explota y lo aturde: camina solo, sin control, tambaleándose. Si Omino-Pal vigila, ese movimiento lo delata.
 */
export const blastConfig = Object.freeze({
  /** Cuántos objetos quedan armados por ronda (hay 320 en el mapa). */
  count: 60,
  /** A qué distancia (m, en el suelo) explota y diferencia de altura permitida. */
  radiusMeters: 1.4, heightMeters: 2,
  /** Cuánto dura el aturdimiento, y cuánto tiempo después no se vuelve a aturdir (segundos). */
  stunSeconds: 3, shieldSeconds: 2,
  /** Fuerza con la que camina solo (0 a 1) y cada cuántos pasos cambia de rumbo. */
  walkStrength: 0.8, turnEveryTicks: 10,
  /** Cuánto se guarda el aviso de una explosión para dibujarla (segundos). */
  memorySeconds: 5,
  /** Objetos que no explotan: son estructuras, no cosas que se prendan. */
  excluded: ['escalera', 'poste', 'bandera', 'pizarron', 'tarima', 'casilleros', 'librero', 'rack']
});
