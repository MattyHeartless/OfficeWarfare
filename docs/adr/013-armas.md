# 013 · Dos armas y cambio de arma

Estado: aceptada.

- Las armas viven en `weaponStats` (`packages/game-config/src/index.ts`). La ranura 1 es la pistola OW-2000 y la 2 el rifle OW-M4. El orden de `weaponSlots` fija qué tecla elige cada una.
- El servidor decide el arma en mano: el cliente solo pide una ranura con el campo `slot` de la entrada. No se puede cambiar mientras se recarga.
- `CombatState` lleva `weapon` y `stash` (munición guardada de cada arma); `ammo` y `reserve` son las del arma en mano. Cada arma conserva su cargador y reserva al cambiar. Reaparecer devuelve a la pistola.
- La pistola dispara por clic; el rifle es automático (`fireType: 'auto'`) a 10 disparos por segundo, 20 de daño y 30 balas por cargador.
- Cliente: `weapon-arsenal.ts` carga ambos modelos y solo anima y dibuja el de la mano. Teclas 1 y 2 y rueda del mouse. El M4 reproduce su clip `Charge` al sacarlo.
- Protocolo v8. Cliente y servidor se actualizan juntos.
- Pendiente: sonidos de recarga reales y dispersión del rifle. Las armas de otros jugadores no se ven en sus avatares.

## Balas visibles y huecos de impacto

- `assets/optimized/effects/bullet.glb` (y `casing.glb`, aún sin usar) se modelaron en Blender con `tools/asset-pipeline/bala_build.py`: bala de 5.56 mm con camisa de cobre y punta de plomo.
- `bullet-effects.ts` solo presenta: por cada disparo que llega en el snapshot (`lastShot`), vuela una bala del cañón al punto de impacto con una estela, y al llegar deja un hueco (plano con textura generada, hasta 48 a la vez; el más viejo se recicla). No hay huecos si la bala pegó en una persona.
- La normal del hueco sale de la caja de colisión más cercana al punto (`impact.ts`). Es visual: no cambia el daño ni la autoridad del servidor.
- Los huecos se borran al reiniciar la presentación de combate (por ejemplo, al volver a la sala de espera). Entre rondas de Prop Hunt no se borran.
- La bala propia sale del cañón tal como se ve en pantalla: el arma se dibuja con su propia cámara, así que se toma la posición del punto `Muzzle` en esa cámara y se proyecta sobre un rayo de la cámara del mundo, 0.45 m delante de los ojos (`muzzleInWorld` en `game-session.ts`). Las balas de otros jugadores siguen saliendo de un punto aproximado junto a sus ojos.

## Sonidos de puertas y ascensor
Puertas (abrir 0.78 s, cerrar 0.55 s), puertas del ascensor (un solo sonido para abrir y cerrar), arranque, llegada con "ding" y un motor en bucle (`ascensor_motor.wav`, sin costura) que suena mientras la cabina se mueve y se corta al llegar. Archivos en `assets/optimized/environments/office-tower/sonidos/`.

## Sonido espacial y ascensor fluido
- Todo sonido que viene de un punto (puertas, ascensor, taza, disparos y recargas de otros) pasa por `CombatAudio.spatial`: volumen por distancia, paneo izquierda/derecha y, si hay un muro en medio (`soundBlocked`), menos volumen y sin agudos. El motor del ascensor es un bucle que sigue a la cabina.
- La cabina se dibuja con `liftHeight(lift, tick)` y un tiempo fraccionario, la misma fórmula del servidor, en vez del valor del último snapshot (15 por segundo). Quien va dentro usa esa misma altura para la cámara, así los ojos y el piso suben juntos.
- El rebote de la taza solo cuenta si el golpe es fuerte (>1.2 m/s), para que no suene sin parar cuando descansa en el piso.

## Ascensor: cámara, botones y motor
- Brinco en cada piso: el hueco del ascensor tiene losas de piso (cada 3.6 m) y la cámara las tomaba como un techo, empujando los ojos hacia abajo al cruzarlas. Mientras se va dentro de la cabina la cámara ya no usa esos sólidos.
- Botón: suena `boton.wav` al pulsar uno (el más cercano a quien escucha) y se enciende la luz del botón, en la cabina y en el de llamar de ese piso, hasta que llega.
- Motor: el bucle no arrancaba porque se descartaba por volumen casi cero; ahora entra a los 1.2 s del arranque y se repite hasta llegar.
- `window.__officeDebug.local` (solo en desarrollo) da acceso a la simulación local para pruebas en el navegador.

## Puertas que se alejan de quien las empuja
- El servidor decide el lado al abrir (`swingSide` en `map-runtime.ts`): la puerta gira alejándose de quien la empuja. Si hay alguien parado donde giraría, prueba el lado contrario; si hay alguien en los dos, no abre. Se guarda en el estado de cada puerta (`side`: 1 = como su animación original, -1 = al revés).
- La animación original solo gira hacia un lado. El cliente envuelve cada hoja en un nodo espejo y, con `side = -1`, refleja la animación en el plano de la puerta (`door-swing.ts` da ese plano y el lado original de cada puerta), sin necesitar otra animación.
- La colisión no cambia: la puerta solo bloquea cerrada o mientras se mueve; abierta deja el paso libre.

## Moverse dentro del ascensor
Antes quien subía quedaba clavado. Ahora `rideMove` (`packages/simulation/src/ride.ts`) deja caminar dentro de la cabina mientras se mueve: sin saltar, sin salir de sus paredes (`towerData.ascensor.interior`) y con la altura mandada por la cabina. El servidor y la predicción del cliente usan la misma función, y ya no se reinicia la posición con cada snapshot.

Disfrazado de objeto (Prop Hunt): al ir en la cabina la cámara en tercera persona se limita con las paredes y el techo de la cabina (`cabinShell`), para que no se salga al hueco del ascensor, y el movimiento usa el radio real del objeto.

## Los objetos chocan con su tamaño real (Prop Hunt)
Antes todos los disfraces usaban un cuerpo cuadrado de hasta 0.42 m de radio, así que un banco o un sofá (2 m de largo) metían un extremo dentro de las paredes. Ahora el cuerpo es un rectángulo con el tamaño real del objeto según hacia dónde mira (`propHalf`): para moverse, para los choques con otros jugadores (`playerCollider`) y dentro de la cabina del ascensor. Al transformarte, si el objeto quedaría dentro de algo, te acomoda en el hueco libre más cercano (hasta 1.2 m); y no gira si al girar quedaría dentro de una pared. La altura sigue limitada a 1.9 m. Consecuencia de juego: los objetos largos ya no caben por puertas de 1.2 m de ancho si están atravesados.

## Sol, cielo y paisaje exterior (edificio)
- `apps/client/src/game/outdoors.ts` dibuja lo que se ve por las ventanas del edificio (Shooter y Prop Hunt): cielo azul con sol y nubes, pasto, plaza de concreto, una calle, árboles y una ciudad lejana con neblina y lomas. Es procedural (sin archivos) y sin colisión; la cámara del edificio ve hasta 1500 m.
- Luz de día soleado: sol cálido y más bajo (`building-sun`) y relleno azulado del cielo. El edificio proyecta sombra (fachada, losas, concreto y azotea), así que el sol solo entra por las ventanas y deja manchas de luz en el piso. Con las sombras apagadas en Opciones, el sol baja de intensidad para que el interior no se queme.

## Armas de oficina: OW-ENGRAPADORA, OW-RAYO y OW-IMPRESORA (protocolo 13)

- Teclas 3, 4 y 5; los slots viven en `weaponSlots` y cada arma tiene su cargador, reserva y sonidos (mono, 44.1 kHz).
- `weaponEffects` (en `weapon-assets.ts`) describe el proyectil visible (grapa, rayo, hoja) y la marca de impacto: grapa clavada, quemadura con aro rojo que se enfría, hoja pegada 30 s. Todo es presentación; el daño sigue siendo hitscan del servidor.
- La impresora puede atorarse (sonido `atorada.wav`); el rayo elige al azar entre 3 variantes de disparo sin repetir.
- Los avatares remotos cargan el modelo del arma que lleva cada jugador (`combat.weapon`) y lo cambian en vivo.
- La taza de café deja una mancha en el piso al explotar (`bullets.splat('coffee', ...)`).
- La posición en mano (`firstPerson`) se afinó a ojo con `window.__weaponTuning` (solo en desarrollo); falta revisar el tamaño en tercera persona. El balance es provisional.
