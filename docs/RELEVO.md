# Relevo: dónde está Office Warfare

Actualizado el 23 de diciembre de 2026 · protocolo 43 · rama `main`.

Léelo antes de seguir. Resume todo lo hecho desde el inicio de sesión con Google, lo que falta y lo que hay que corregir. Los detalles técnicos cortos están en `AGENTS.md`.

## Lo último (23 de diciembre): helicóptero, bazooka y mapa de escritorios

Ya está en `main`. **Después de bajar los cambios, reinicia el servidor y recarga la pestaña** (protocolo 43).

### Helicóptero
- **Llave (Vecindario):** aparece en un punto al azar; sin ella no enciende. Se recoge caminando encima y se cae si quien la trae muere o sale. Si nadie la toca en 60 s, cambia de lugar.
- **Vuelo tipo Battlefield** (modelo propio): W o Espacio suben, S o C bajan, el ratón gira e inclina (mirar abajo avanza), A y D ladean, E sale. Números en `heliConfig.flight` y `heliConfig.tilt` (`packages/game-config/src/index.ts`).
- **Apuntar:** con clic derecho se mantienen inclinación y rumbo mientras mueves la mira; al soltar regresa la vista. Las balas salen de la boca del cañón y van rectas. Los cañones solo cubren el frente.

### Armas y mapa
- **Bazooka** y **francotirador** salen en un punto al azar del mapa. También se consiguen en la tienda (bazooka 1500 clips, francotirador 1200) o en la ruleta; invitados y práctica las tienen abiertas.
- **Cajas de golpe** ajustadas (personas, helicóptero, cercas, barandales y sombrillas).
- **Mapa Escritorios:** las mesas de la oficina a escala gigante, con nuestro dibujo en los pizarrones. Solo Todos contra todos.

### Qué está comprobado
- `tsc` y 380 pruebas pasan. El vuelo se probó en práctica y se siente bien.
- **Falta:** probar en línea con dos personas, medir rendimiento en Vecindario y Escritorios, ver en juego que la estela de las balas del helicóptero salga recta y correr `test:e2e`.

## Antes (10 de diciembre): red, sonido y disparos

### Red
- **Compresión de envíos:** el servidor comprime lo que manda (`perMessageDeflate`, `apps/game-server/src/server.ts`). De 11 a 14 veces menos datos y, con 16 jugadores automáticos por la dirección pública, muchas menos esperas. Tablas y forma de repetirlo en `docs/TESTING.md` (`tools/load-test.ts`; los datos por la dirección pública solo se cuentan en macOS).
- **Suavizado de los demás** (`network/snapshot-buffer.ts`): reloj parejo, colchón de 100 a 200 ms según lo irregular de la conexión y hasta 100 ms de seguir el camino si falta un envío.
- **Medidor de conexión** arriba al centro (`ui/ConnectionBadge.tsx`, límites en `connectionConfig`): verde hasta 99 ms, amarillo hasta 179, rojo desde 180; también baja si los envíos llegan a tirones.

### Sonido
- **Distancia y paredes** (`shapeSound` en `combat-audio.ts`, `occlusion` en `sound-occlusion.ts`): se pierden agudos de lejos y por la espalda, hay un poco de eco, el piso tapa más que una pared, los muebles poco y las personas nada, y el sonido se cuela por las esquinas.
- **Ráfagas parejas:** las armas automáticas ajenas se programan por el paso del servidor (`burstTime`).
- **M4:** disparo nuevo entregado por el dueño del proyecto. **No se anotó de dónde salió** (`assets/LICENSES.json`).

### Disparos
- **Tu disparo se muestra al instante** (`game/shot-predictor.ts`): sonido, animación, casquillo y estela; el servidor confirma marca, daño y mira roja. No aplica a armas de golpe ni bajo el agua.
- **Estelas:** las tuyas van hacia tu mira actual; las de otros salen de la punta de su arma, esperan el mismo colchón que su personaje y de muy cerca van paralelas a donde apuntan (`tracerEnd`).
- **Velocidades de la vida real:** pistola 360, M4 900, rayo 3000 m/s, con estela que se desvanece (engrapadora 160 e impresora 100). Es solo apariencia.
- **Inclinación de los demás:** se ve completa aunque no disparen (antes 40 %).

### Qué se confirmó jugando
- Visto por el dueño en partida: balas al girar, velocidades y estela, inclinación y balas de los demás, ping de unos 25 ms.
- **Falta confirmar:** cómo quedaron los sonidos tras el último ajuste, el disparo al instante (si algo suena doble o de más) y todo con más de dos personas.

## 1. Cómo arrancarlo

```bash
git pull
pnpm install
pnpm dev
```

Sin `pnpm`, en dos terminales:

```bash
cd apps/game-server && ../../node_modules/.bin/tsx src/main.ts
```

```bash
cd apps/client && ../../node_modules/.bin/vite --port 5173 --strictPort
```

- Se juega en `http://localhost:5173`. El servidor de salas usa el puerto 2567 y el de cuentas el 2575.
- Se necesita Node 24 o más nuevo (la base de datos usa `node:sqlite`).
- **Servidor y navegador deben tener la misma versión.** Después de bajar cambios, reinicia el servidor y recarga la página.
- **Google:** copia `.env.example` a `.env` y pon `GOOGLE_CLIENT_ID` (pídeselo en privado a quien creó el proyecto en Google; el repositorio es público y no debe llevar claves). Sin él se juega como invitado.
- **La base de datos no se sube.** Vive en `data/` de la computadora que corre el servidor. Cada servidor tiene sus propias cuentas y clips.
- Google solo deja entrar desde direcciones registradas (`localhost` y `https://officewarfare.foodiesmx.com`). Quien entre por la red local (por IP) juega como invitado.
- **Para que jueguen otros:** `pnpm host` más el túnel de Cloudflare (`docs/TUNEL.md`; el token no se sube, va en `data/tunel-token.txt`). Con `pnpm host --lan` además se entra desde la misma red. Sin `pnpm`: `node tools/host-public.mjs` (admite `--lan` y `--skip-build`).
- Acordado por ahora: la Mac es el servidor oficial; el otro equipo es para desarrollar.

Comprobar que todo sigue bien:

```bash
node_modules/.bin/tsc --noEmit
```

```bash
node_modules/.bin/vitest run
```

## 2. Lo que ya está hecho

### Cuentas, clips y tienda
- **Inicio de sesión** con Google o como invitado, con el mismo diseño de la pantalla principal. Base SQLite en el servidor.
- **Varios godines por cuenta**, con el botón "Cambiar godín".
- **Clips** (📎) son la moneda. En el código se llaman `coins`. Solo los calcula el servidor, al terminar partidas en sala: eliminación 10, terminar 20, ganar 50, objeto encontrado 15, ronda sobrevivida 40.
- **Tesorería** (la tienda): armas y piezas de ropa ("Lockers"), con imágenes de los modelos. Piezas: común 150, rara 300, legendaria 600. De inicio solo hay pistola y taza; con cuenta hay 2 o 3 piezas básicas por parte.
- **La Tanda** (la ruleta): 100 clips por tiro, el primero gratis, una repetida devuelve 50. Gira sola hasta que das clic, frena suave, suena la aguja y la música, muestra probabilidades por categoría, y al ganar sale una ventana con festejo según el premio. Reglas y probabilidades en `packages/game-config/src/shop.ts`.
- **Archivero** (en la sala de espera): eliges 2 armas de rango, 1 de golpe y la taza, entre lo que tienes. El garrafón se recoge en el mapa.

### Armas y combate
- **Garrafón** arrojable (moja la pantalla), **teclado** cuerpo a cuerpo y casquillos/expulsiones por arma.
- Teclado: las teclas saltan al pegar y al recargar regresan solo las que faltan.
- Los arrojables se ven en la mano (G taza, H garrafón) y se lanzan con clic, sin cortes en la animación.
- Cambiar de arma cancela la recarga; hay animación al cambiar.
- La explosión de la taza y del garrafón ya no se ve del otro lado de las paredes.
- **Mira en rojo** cuando le haces daño a alguien (bala, golpe o taza).

### Sonidos
- **Pisadas** propias y de los demás: bajan con la distancia y las paredes; piso duro y alfombra; los disfrazados no suenan.
- **Al recoger:** chaleco (2 variantes), taza, garrafón y botiquín.
- **Agua:** chapuzón, 8 brazadas, ambiente bajo el agua, bocanada y ahogo.

### Mapa nuevo: Balneario Los Godines
- Modelado con Blender por código: alberca baja y honda, río lento, chapoteadero, escenario, toboganes, palapas, asadores, fuente de sodas, voleibol, vestidores, entrada y autobús.
- Sirve para Todos contra todos y para Prop Hunt (51 tipos de objetos que se reparten al azar, también flotando).
- **Nado y buceo:** se nada donde no se hace pie; Espacio sube (y saca por la orilla), C hunde. 12 s de aire y luego 10 de daño por segundo. En Prop Hunt el agua no mata y los disfrazados flotan sin gastar aire.
- Bajo el agua: vista azul, sonido apagado y barra de aire.
- **Balas en el agua:** solo si disparas **sumergido** van a 25 m/s y se pueden esquivar. Desde fuera pegan al instante, aunque apuntes al agua.
- Los demás jugadores se ven nadando.

### Chat de la sala de espera
- Texto corto (140 letras) visible para todos en la sala, en un panel a la derecha. El servidor limpia el texto, pone el nombre y deja un mensaje cada 10 s. Solo funciona antes de la partida y no guarda historial: quien llega ve lo que se escribe desde ese momento. Código: `apps/game-server/src/chat.ts`, `apps/client/src/ui/LobbyChat.tsx`, límites en `chatConfig` (`packages/game-config/src/index.ts`). Falta: silenciar a alguien y filtro de groserías (ya se puede expulsar por votación).

### Lista de salas (versión chica)
- **En grupo** ya no entra solo: muestra las **salas abiertas** (nombre, modo y mapa, quién la creó, 3/8, si espera o juega) con **Unirse**, y un campo para **Crear sala** con nombre opcional (si no, se llama "Sala de <tu nombre>"). La lista se actualiza cada 3 s.
- Una sala llena o cerrada sale con el botón apagado. Se puede entrar con la partida en marcha en los dos modos.
- Código: `apps/game-server/src/rooms.ts` (lista), ruta `GET /api/rooms` en `accounts/api.ts`, `RoomBrowser.tsx` (pantalla) y `NetworkManager.join(nombre, destino)`. Cada sala publica su estado dos veces por segundo, solo si cambió.
- Falta (sección 6): código para compartir, contraseña, salas privadas, elegir modo/mapa/jugadores al crear, y mostrar el nombre de la sala dentro de la sala de espera (hoy se ve su código).

### Menú y salas
- La **música del menú viene apagada**; se enciende con su botón y se recuerda (también en la cuenta).
- En la sala de espera (en grupo y solo) hay un **engrane**; él o **Escape** abren el menú: seguir, opciones, expulsar (solo quien creó la sala) y salir. Probado en la sala de "Solo"; falta verlo en una sala con gente.
- **Diagnóstico** (prueba): botón abajo a la derecha o **F3**. Muestra FPS, latencia, tiempo de CPU y de gráfica por cuadro y la memoria del juego (`ui/DiagnosticsPanel.tsx`). El navegador no deja ver el uso total del equipo. En esta Mac la gráfica sale "no disponible" (WebGPU entrega ceros); falta ver otras computadoras y verlo jugando.
- El menú solo pregunta **Solo** o **En grupo** y entra directo a una sala.
- En la sala se elige **modo** (Todos contra todos o Prop Hunt) y **mapa**, además de tiempos y límites. Solo quien la creó puede cambiarlos.
- Ahora hay **varias salas a la vez**; se elige a cuál entrar desde la lista (ver arriba).
- "Solo" también tiene su sala, para recorrer mapas y probar disfraces.

## 3. Lo que falta probar

Las pruebas automáticas pasan (ver `docs/TESTING.md`), pero esto **falta jugarlo** con varias personas:

- [ ] Partida completa en el balneario, en los dos modos.
- [ ] Prop Hunt en el balneario: escondites flotando y disfraces en el agua.
- [ ] Cómo se ve el nado de otro jugador (solo se revisó con muñecos de prueba).
- [ ] Mira roja y balas lentas contra una persona real.
- [ ] Cambiar de modo y mapa con varias personas en la sala.
- [ ] Volumen de las pisadas y de los sonidos de agua.
- [ ] Sonidos por distancia, paredes y pisos, y las ráfagas de la M4.
- [ ] Disparo al instante con conexión mala.
- [ ] Entrar a media partida, salas de más de 8 y cámara libre de Prop Hunt.

## 4. Lo que falta corregir

- [ ] **Si las órdenes de alguien no llegan a tiempo, el servidor lo detiene un instante** (`packages/simulation/src/arena.ts`). Los demás lo ven; arreglarlo puede dar tirones a quien juega, hay que hacerlo con cuidado.
- [ ] **No hay "rebobinado" al disparar:** con ping alto hay que apuntar un poco adelantado.
- [ ] El fogonazo de otros no siempre coincide con el sonido de su ráfaga.
- [ ] Con 32 jugadores no se ha medido el rendimiento de las computadoras.
- [ ] **Pruebas de navegador (`tests/e2e`, `ffa`, `multiplayer`, `production`) desactualizadas y sin correr:** todavía buscan botones del menú anterior.
- [ ] **Garrafón demasiado frecuente:** se dejó en 3 a la vez cada 15 s para probar. El valor pensado es 1 cada 45 s (`pickupConfig.jug`).
- [ ] **Licencias de sonidos:** los hechos con IA no tienen herramienta ni licencia confirmadas (`assets/LICENSES.json`).
- [ ] **Música del menú:** es el tema de *The Office*, sin licencia. Cambiarla antes de publicar el juego (ver `docs/KNOWN_ISSUES.md`, AUD-01).
- [ ] Nadando en horizontal, la caja donde pegan las balas sigue siendo vertical: la cabeza y los pies pueden quedar un poco fuera.
- [ ] Una bala lenta que acierta a alguien dibuja su estela hasta la pared del fondo.
- [ ] Tamaño de las armas vistas en otros jugadores y balance de daño.
- [ ] Los objetos del piso usan los puntos de aparición de jugadores; conviene darles lugares propios.

## 5. Ideas y siguientes pasos

- **Fase 5 (en pausa, hay que planearlo):** subir el juego a un servidor fijo. Conviene un servidor de precio fijo con datos incluidos (un VPS de 6 a 12 USD al mes) antes que uno que cobra cada GB como Railway (unos 10 a 20 USD ya comprimiendo; estimación del 10-dic). Antes: límites por IP (`docs/KNOWN_ISSUES.md`, NET-01), respaldo de la base de datos, disco permanente y cambiar la música sin licencia.
- Más armas cuerpo a cuerpo y elegir una de inicio.
- Algo que recoger en el fondo de la alberca.
- Salas con código y contraseña (lo básico de lista y crear ya está; plan en la sección 6).

## 6. Salas: crear, buscar y unirse (pendiente, se hará poco a poco)

Ya hay **varias salas con lista** (ver "Lista de salas" arriba); modo y mapa se cambian dentro de cada una. Lo que sigue abajo es lo que falta: código, contraseña y salas privadas.

### Lo que se quiere

**Crear sala**, eligiendo desde el principio:
- Nombre de la sala.
- Modo de juego y mapa.
- Todos los ajustes del modo: duración y límite de eliminaciones, o tiempo de cacería, tiempo para esconderse y rondas.
- Cuántos jugadores caben (ya se elige dentro de la sala, de 2 a 32).
- **Pública** (sale en la lista) o **privada** (no sale; solo se entra con el código).
- **Con contraseña o sin contraseña.**

**Unirse**, de dos formas:
- Escribiendo el **código** de la sala.
- Desde una **lista de salas creadas**, que muestre nombre, modo, mapa, jugadores (por ejemplo 3/8), si está jugando o esperando, y un candado si pide contraseña.

### Pasos sugeridos

- [ ] 1. Varias salas a la vez: "Crear sala" y "Unirse" en vez de caer todos en la misma.
- [ ] 2. Código corto y fácil de dictar (por ejemplo 5 letras), visible en la sala con botón para copiar.
- [ ] 3. Unirse con código, con avisos claros: no existe, está llena o ya empezó.
- [ ] 4. Pantalla "Crear sala" con modo, mapa, ajustes y número de jugadores.
- [ ] 5. Sala pública o privada.
- [ ] 6. Contraseña opcional.
- [ ] 7. Lista de salas públicas que se actualice sola.

### Por decidir

- ¿Una sala privada necesita además contraseña, o basta el código?
- ¿Se puede entrar a una partida ya empezada?
- Si quien creó la sala se sale, ¿pasa el mando a otro jugador o se cierra?
- ¿Desde la lista se puede cambiar la contraseña o los ajustes ya creada la sala? (Hoy modo y mapa se cambian dentro.)
- ¿"Solo" sigue igual? (Lo natural es que sí.)

### Notas para programarlo

- Por dónde empezar: `apps/game-server/src/server.ts` (cómo se agrupan las salas), `arena-room.ts` (quién puede entrar), `apps/client/src/network/network-manager.ts` (hoy usa `joinOrCreate`) y `Lobby.tsx`.
- La contraseña la revisa **siempre el servidor**. No se manda nunca en la lista de salas ni se guarda en registros, y conviene limitar los intentos.
- Subir `protocolVersion` al cambiar mensajes.
- Para jugar desde casas distintas hace falta además el servidor fijo (fase 5).

## 7. Dónde está cada cosa

| Tema | Lugar |
|---|---|
| Cuentas y base de datos | `apps/game-server/src/accounts/` |
| Tienda, ruleta y piezas | `packages/game-config/src/shop.ts`, `apps/client/src/ui/Treasury.tsx`, `Tanda.tsx` |
| Reglas de juego (las decide el servidor) | `packages/simulation/src/` |
| Mensajes entre navegador y servidor | `packages/protocol/` (subir `protocolVersion` si cambian) |
| Sala de espera y menú | `apps/client/src/ui/Lobby.tsx`, `App.tsx`, `HomeMenu.tsx` |
| Agua | `water.ts` y `water-bullets.ts` (reglas); `water-sounds.ts` y `remote-avatars.ts` (presentación) |
| Balneario en Blender | `art/scripts/balneario_build.py` y `balneario_props.py` |

Para cambiar el balneario (no edites `balneario-data.ts` a mano):

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/scripts/balneario_build.py
```

```bash
python3 -I tools/asset-pipeline/import_balneario.py
```

Las migraciones de la base de datos ya publicadas no se editan: se agrega una nueva.

### Vista de lado al reaparecer (corregido)
Al morir, el cliente seguía mandando entradas con la dirección de la mira del momento de la muerte; al reaparecer, la primera se aplicaba antes de que la vista se alineara con el punto de aparición, y la cámara arrancaba torcida (cabeceo y giro de cuando moriste). Ahora el cliente no manda nada muerto (`network-manager.ts`, `step`) y, al revivir, ajusta la vista al servidor antes de armar la primera entrada (`game-session.ts`). Probado con un servidor de prueba local y mouse moviéndose durante la muerte; falta probarlo con gente real.

### Entrar por la red local (`pnpm host --lan`) y dos arreglos
- `pnpm host --lan` abre el 5173 a la red y agrega las IP de la máquina a los orígenes que acepta el servidor de juego. Sin túnel no entra Google (no acepta IP privadas): se juega como invitado.
- Arreglo: la versión compilada servida por `http` buscaba el servidor en `IP:2567` (cerrado a la red). Ahora el cliente siempre usa `/game` en el mismo puerto de la página (`network-manager.ts`). Por el túnel (https) ya funcionaba.
- Arreglo: si alguien abría la conexión y la cortaba antes de terminar de entrar, el servidor se caía (`allowReconnection` rechazada en `onDrop`, `arena-room.ts`). Ahora se atrapa y se saca al jugador.
- Ojo: no dejar un `pnpm dev` del servidor corriendo junto a `pnpm host`; el de desarrollo no trae los orígenes de red y rechaza la conexión.
- Sin WebGPU por `http://IP`: el navegador solo lo ofrece en páginas seguras (https o localhost), así que por IP se usa WebGL2. Al comparar rendimiento con el túnel (https, WebGPU) esto cuenta.

### Solo cuerpo a cuerpo (opción de la sala, protocolo 25)
Casilla "Solo cuerpo a cuerpo" en la configuración de Todos contra todos (`ffaSettings.meleeOnly`, solo quien creó la sala). Con ella el servidor deja a todos solo con las armas de golpe (`meleeWeapons`: hoy solo el teclado; un bate o cuchillo nuevo entra solo), hayan comprado o no, y el Archivero se oculta. Lo que cada quien había elegido se guarda y vuelve al apagarla (`lockLoadout` en `packages/simulation/src/arena.ts`). La taza arrojable no cambia. Pruebas: `tests/unit/melee-only.test.ts`. Falta jugarlo con varias personas.

### Teclado sin teclas al reaparecer (corregido)
El servidor siempre revivía con el cargador lleno (104), pero en el modelo en mano las teclas que saltan al pegar se apagan y solo volvían al recargar; además `weapon.reset()` solo reiniciaba el arma que estaba en mano. Ahora `reset` de `weapon-arsenal.ts` le pide a cada modelo `refillKeys()` (weapon-model.ts) y el teclado recupera todas sus teclas al reaparecer. Sin probar jugando: se revisó el código y los tipos, no una muerte real con el teclado vacío.

### Con qué te sacaron (protocolo 26)
`lastElimination` lleva ahora `weapon` (el arma en mano de quien eliminó, la pone el servidor en `strike`, `combat.ts`). Los mensajes dicen "NOXHI te sacó de la junta con el teclado" (y en el aviso de bajas "… sacó de la junta a Ana con el teclado"); con la granada dice "con una taza"; ahogarse y la taza propia no cambian. Texto en `apps/client/src/game/elimination-messages.ts`. Prueba nueva en `tests/unit/elimination-messages.test.ts`. La prueba de navegador `tests/ffa/match.spec.ts:118` se actualizó pero no se corrió.

### Menos tropiezos con los props (Todos contra todos)
Los estorbos bajos del piso (cajas, botes, bases de 0.3 a 0.5 m) frenaban porque el servidor solo dejaba subir 0.22 m. Ahora `arenaStepHeight = 0.5` (`packages/game-config/src/maps.ts`) en el edificio y el balneario; los escritorios (0.75 m) siguen siendo pared y Prop Hunt conserva 0.22. La cámara suaviza el escalón (`camera-controller.ts`, `stepLift`). Prueba: `tests/unit/step-height.test.ts`. Sin probar jugando; si aún se siente trabado, el siguiente paso es quitar el choque de los objetos más pequeños (hay que revisar cuáles con el equipo).

### Tope de 60 cuadros por segundo
`fpsConfig.maxRenderFps = 60` y `runCappedRenderLoop` (`apps/client/src/game/render-cap.ts`) en la partida, la vista de la sala de espera y el creador de personaje: en monitores de 120/144/240 Hz se saltan los cuadros sobrantes y la tarjeta gráfica trabaja menos. La simulación (30 Hz) y la red no cambian. Prueba con monitores simulados: `tests/unit/render-cap.test.ts`. No se midió en una pantalla real de 144 Hz ni el consumo de la GPU. Si quieren un tope distinto o que cada quien lo elija en Configuraciones, es cambiar ese número o agregar la opción.

### Expulsar por votación (protocolo 27)
- Quien creó la sala propone expulsar a alguien; los demás votan Sí o No (botones o teclas Y / N) durante 20 s. Pasa con mayoría de quienes pueden votar (conectados, sin contar al expulsado); quien propone ya cuenta como Sí. Si falla o se acaba el tiempo, hay 30 s de espera para otra propuesta. Una persona expulsada no puede volver a esa sala en 10 min (por cuenta si la tiene, y por nombre).
- Dónde: en la sala de espera, una ✕ en la tarjeta de cada persona (solo para quien creó la sala); en la partida, Pausa → "Expulsar a alguien". La tarjeta de votación sale arriba para todos, en sala de espera y en partida.
- Servidor: `apps/game-server/src/kick-vote.ts` (la cuenta) y `arena-room.ts` (`handleKick`, `checkKick`, `finishKick`, ban en `onAuth`). Mensajes nuevos: `kick` (cliente), `kick-poll`, `kick-result`, `kicked` (servidor). Ajustes en `kickConfig` (`packages/game-config/src/index.ts`).
- Cliente: `ui/KickVote.tsx`, `network-manager.ts` (`sendKick`, `kickPoll`, `kickNote`, `kickedOut`), `App.tsx` (si te expulsan vuelves al menú con el motivo).
- Pruebas: `tests/unit/kick-vote.test.ts` y `tests/integration/kick.test.ts`. En navegador se probó en la sala de espera con dos bots. Falta probar la lista de la pausa y votar con teclas dentro de una partida real.
- Límites: el nombre se puede cambiar para volver a entrar a una sala (solo se bloquea por cuenta si hay inicio de sesión); si todos los demás se van, quien creó la sala decide solo.

### Arma nueva: Te Sientas (protocolo 28)
- Cuerpo a cuerpo, 250 clips. Daño 40, alcance 1.7 m, 8 pilas (una por golpe; sin pilas pega a 20). Tajo 0.6 s, impacto a 0.25 s, recarga 1.8 s. Stats en `weaponStats` (`packages/game-config/src/index.ts`).
- Archivos en `assets/optimized/weapons/ow-te-sientas/` (modelo, `preview.webp`, tajos `fire*.wav`, golpes `golpe_*.wav`, `reload.wav`). Fuentes de Blender en el zip original (no se copiaron).
- Sale sola en Tesorería, Archivero (cajón de golpe; cupo 1 de golpe) y La Tanda (sale de `weaponPrices`). Texto de baja: "con el Te Sientas".
- Probado: tipos y 244 pruebas. NO probado en partida: el navegador del panel no permite capturar el ratón. Falta revisar a ojo el agarre en primera persona y en los demás jugadores (se usa el mismo agarre que el teclado).

### Ajustes de interfaz y combate (después del protocolo 28)
- **Entrar a una sala:** si la conexión ya está pero aún no llega el estado de la sala, no sale ningún menú: solo "Entrando a la sala…" (`joining` en `ui/App.tsx`). Antes salía un "Entrar a la sala" de más.
- **Falla al unirse (por ejemplo, expulsado hace menos de 10 min):** el estado "desconectado" ya no atrapa en la pantalla de En grupo; se vuelve a ver la lista de salas con el error y "Volver" funciona.
- **Carga en En grupo:** mientras la escena carga, en vez de botones bloqueados sale la tarjeta "Preparando la oficina…" (`room-loading`).
- **Ayuda de controles** en la preparación: ahora en una línea, con teclas dibujadas (`kbd`) y un icono de ratón (`setup-help`, `home-menu.css`).
- **Casquillos, tinta y chispas:** solo se ven los de tus propios disparos; los avatares de los demás no los sueltan (`game-session.ts`). Los sonidos de caída sí se oyen.
- **Aviso de baja:** un solo letrero, el de papel con clip. Si te sacaron a ti dice "X te sacó de la junta con …"; si no, "X sacó de la junta a Y". Se quitó el cuadro oscuro (`elimination-notice`); las pruebas e2e (`tests/e2e/elimination.spec.ts`, `tests/ffa/match.spec.ts`) ahora buscan `.combat-feed` y NO se corrieron.
- **Sin probar en navegador:** nada de este bloque se vio en pantalla (solo tipos y pruebas de unidad).
- **Pendiente:** pose de llamar por teléfono del personaje en la vista principal (propuesta en código, sin empezar).

## Optimización: las computadoras se calientan (pendiente)

**Medido el 10-dic-2026** en una Mac M1 Pro, torre de oficinas, con 6 bots, **antes del tope de 60**: 65–73 cuadros,
un núcleo del procesador al tope, gráfica ~70 %, imagen de 3600×2098 y 700–830 órdenes de dibujo por cuadro
(con el mapa casi vacío, unas 200).

- [x] **1. Teclado agrupado** (`apps/client/src/game/rigid-batch.ts`): de ~293 órdenes de dibujo a 10, en primera persona
  y en los demás. La pieza que se mueve se dibuja sola y la apagada desaparece del conjunto. Además se apaga el grupo
  `Impacto` del GLB, que no se usaba. Falta jugarlo: pegar, que salten teclas, recargar y ver el de otro jugador.
- [x] **Personaje: no hace falta.** Corrección a la medición anterior: las 62 piezas / 109 dibujos son todo el guardarropa;
  solo se dibuja lo puesto (unas 8–11). El gasto con 6 bots venía sobre todo del teclado (y su sombra).
- [x] **2. Calidad gráfica Alta / Media / Baja** en Opciones (`graphicsPresets`): ajusta resolución y sombras.
  El valor de inicio sigue siendo Alta.
- [x] **3. Limitar a 60 cuadros** (ver "Tope de 60 cuadros por segundo"). Falta, si se quiere, la opción de 30.
- [ ] Volver a medir con bots para ver cuánto bajó.

Después: crear los efectos ocultos solo cuando se usan (~4 500 mallas apagadas), aligerar las tazas del piso
(46 piezas cada una; sirve el mismo `rigid-batch.ts`), no dibujar la vista tapada en los menús y revisar los tirones al empezar la partida.

## Reportes al probar en varios navegadores (10-dic-2026)
- [x] **Teclado sin teclas al reaparecer (volvió a salir):** además del reinicio al revivir, ahora el modelo sigue al servidor: con el cargador lleno se ponen todas las teclas (`matchFullAmmo`). No se reprodujo ni se probó en partida.
- [ ] **En algunos navegadores no se puede disparar y el juego se porta raro:** sin causa encontrada. Falta saber navegador, computadora y cómo entraron; probar ahí con `?renderer=webgl2` al final de la dirección.
- [x] **Las letras cambiaban según el navegador:** ahora el juego trae sus tipografías, Fira Sans y Patrick Hand (pizarra), en `assets/optimized/fonts` con licencia OFL (`apps/client/src/fonts.css`). Visto en pantalla en la portada y el menú; falta mirar otras pantallas y otros navegadores. Los emojis y símbolos siguen siendo los de cada equipo.

## Salas grandes, entrar a media partida y cámara libre (protocolo 29)
- **Chat:** un mensaje cada 10 s por persona (`chatConfig`), con cuenta regresiva en el botón. Al cambiar de sala el chat empieza vacío (antes el navegador podía arrastrar mensajes de la sala anterior).
- **Entrar con la partida empezada** también en Todos contra todos. Quien entra tarde cobra el premio por terminar como los demás: decidir si debe ser así.
- **Cupo por sala:** quien la creó elige de 2 a 32 (`roomSizeChoices`; inicia en 8). Con más personas que puntos de aparición, se usan huecos junto a ellos. La sala de espera dibuja 8 personajes; la lista trae a todos.
- **Prop Hunt, cámara libre:** disfrazado, **V** suelta la cámara (WASD, Espacio sube, C baja, Mayús acelera); el objeto no se mueve. Código: `apps/client/src/game/free-camera.ts`.
- **Probado:** tipos y 249 pruebas (entrar tarde, cupo 32 en todos los mapas, chat separado por sala). **Sin ver en pantalla** ni jugar; con 32 no se midió el rendimiento ni la red.

## Teclas configurables
- **Opciones → Configurar teclas** (en la portada, la sala de espera y la pausa): movimiento, armas, arrojables, Prop Hunt, puntos y votos. Se puede usar el mouse. Si la tecla está ocupada, se intercambian. Hay botón para volver a las de fábrica.
- Se guardan **en cada navegador**, no en la cuenta. Escape, las teclas F y Ctrl/Alt/⌘ no se pueden asignar; la rueda del mouse sigue cambiando de arma.
- Código: `apps/client/src/game/key-bindings.ts`, `ui/KeySettings.tsx`.
- En partida, **Escape cierra la pausa** (y la vuelve a abrir). Para seguir jugando hace falta un clic: el navegador no deja capturar el mouse desde Escape. Sin probar dentro de una partida.

## Nuevo modo: «Corre por tu nómina» (11 de diciembre) — primera versión jugable, sin probar con gente

- **Qué es:** parecido a «luz verde, luz roja». Omino-Pal la campamocha (mantis religiosa con camisa y corbata) canta de espaldas (se corre); al terminar se voltea y vigila 3 s: vigila un tiempo **al azar en cada vuelta (3 a 7 s)**, y tras la canción tarda 0 a 1.5 s al azar en voltearse y a quien se mueva le dispara **un francotirador desde las bardas, de uno en uno** (Omino-Pal no dispara). Cada vuelta canta más rápido (la canción es `assets/optimized/effects/nomina/cancion.wav`, grabada por el equipo y procesada con voz de insecto; dura 3.39 s la primera vuelta y se reproduce un 2.5 % más rápido en cada vuelta, hasta 1.7×). Hay un tiempo total (120/180/240/300 s, por defecto 180); si se acaba, los francotiradores disparan a quien no cruzó. Ganan y cobran quienes llegan a la meta. Se elige en la sala de espera (Modo → «Corre por tu nómina»); mínimo 2 personas.
- **El mapa:** campo de pasto de 80 × 258 m, salida en z=3, meta (línea pintada de cuadros) en z=230; **detrás de la línea de salida nadie corre peligro, aunque se mueva**; solo vigilan a quien ya la cruzó, bardas de 16 m con huecos cuadrados arriba; 46 cañones (uno por hueco) asoman por ellos; 320 obstáculos que son los mismos objetos de oficina de `props.glb`, repartidos por `art/scripts/nomina_layout.py` (semilla fija).
- **Dónde está:** reglas en `packages/simulation/src/payroll.ts`; tiempos en `packages/game-config/src/payroll.ts` (margen para frenar 0.6 s; mover la cámara más de 2° también cuenta como moverse); datos del mapa generados con `python3 -I art/scripts/nomina_layout.py` (no edites `nomina-data.ts` a mano); escena en `apps/client/src/game/nomina-scene.ts`. Omino-Pal: `art/scripts/mino_build.py` (se corre en Blender) + `mino_export.py` → `assets/optimized/environments/nomina/mino.glb` (30 mil triángulos, en LICENSES.json). Protocolo 30. Pruebas: `tests/unit/payroll.test.ts` (10).
- **Rondas y stamina (11 de diciembre):** la partida es por **rondas**: quien no cruza la meta cae (queda en cámara libre, sin límite de distancia, `Shift` más rápido) y los que cruzan **repiten** otra ronda desde la salida, con 20 s menos de tiempo cada una (mínimo 60 s, `roundSecondsFor`). Pausa de 6 s entre rondas. **Gana la última persona viva**; si todos caen en la misma ronda nadie gana; a solas la partida termina en la primera ronda. Quien entra con la partida en marcha mira. Premios: «rondas sobrevividas» + ganar + terminar. **Stamina** (`staminaConfig`): 4 s de carrera, recarga 25 s quieto / 80 s caminando; agotado solo caminas a 60 % hasta el 40 %. Va dentro del movimiento (`stepMovement(..., tiring)`), el servidor la lleva y el cliente la predice igual; barra en pantalla. Protocolo 32. Ideas pendientes: más dificultad por ronda (obstáculos que se mueven, etc.).
- **Falta:** (1) **Nunca se ha visto en pantalla ni jugado con 2+ personas**; lo probado es la lógica y que compile. (2) El **escenario** se dibuja desde código con los datos; no hay un .blend/GLB del campo (si se quiere modelarlo a mano en Blender, hay que reemplazar la parte de bardas/cañones de `nomina-scene.ts`). (3) **Sonidos:** la canción y el disparo de francotirador ya están conectados (sin probar al oído); falta la voz de Omino-Pal al voltearse, si se quiere. (4) Omino-Pal no tiene animaciones (solo gira). (5) Los muertos no tienen cámara de espectador. (6) Con ping alto puede haber muertes injustas: si pasa, subir `graceSeconds`.

## Bots en «Corre por tu nómina» (18 de diciembre) — protocolo 33

- **Qué es:** en la sala, con el modo «Corre por tu nómina», el campo **Bots** (sin bots, 1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50) pone jugadores que maneja el servidor. Corren mientras Omino-Pal canta y se quedan quietos al final de la canción; algunos reaccionan tarde y caen. Decisiones en `docs/adr/020-payroll-bots.md`.
- **Dónde está:** `packages/simulation/src/bots.ts` (`BotDriver`), integración en `arena.ts` (`syncBots`, `setFfaSettings`, `addPlayer(..., bot)`), valores en `botConfig` (`packages/game-config/src/payroll.ts`), selector en `ui/Lobby.tsx`. Pruebas: `tests/unit/bots.test.ts` (9) y `tests/integration/bots.test.ts`.
- **Reglas:** solo quien creó la sala, solo en la sala de espera, solo en nómina; al cambiar de modo se quitan. No cuentan para el cupo de personas ni para estar listos, no votan para expulsar y nunca son el anfitrión. **Las partidas con bots no dan clips** (`botConfig.paysClips`).
- **Falta probar:** (1) una partida real con 50 bots **por el túnel con varias personas**: el snapshot pesa unos 54 KB sin comprimir y se manda 15 veces por segundo a cada persona; si el internet de quien aloja no alcanza, hay que recortar lo que se manda de los bots. (2) Los FPS del cliente con 50 personajes animados en una computadora normal; el panel de pruebas del editor no sirve para medirlo. Si bajan, animar menos a los que están lejos. (3) Cuántos bots llegan a la meta en cada ronda: la reacción está en `botConfig` y se ajusta a ojo.
- **Corregido de paso:** el cliente armaba todos los personajes de golpe, lo que congelaba la página y cortaba la conexión (`avatarsPerFrame` en `remote-avatars.ts`).
- **Lentitud con muchos bots (18-dic):** con más de 12 jugadores el cliente (`remote-avatars.ts`: `crowdSize`, `farMeters`, `labelMeters`) deja de dibujar y animar a quien está a más de 70 m de la cámara, solo pone el nombre a quien está a menos de 30 m y no les da sombra a los personajes; además ya no calcula el muro de los pasos de quien está a más de 20 m (no se oyen). Con 12 jugadores o menos nada cambia. **No se midió el efecto en FPS** (el panel de pruebas no tiene GPU real): si sigue lento, medir con F3 en una computadora normal y, de ser necesario, bajar `farMeters` o animar a menos cuadros a los de media distancia.
- **Tope final: 15 bots (18-dic).** Con 50 el navegador se ponía muy lento; con 5 iba bien. Opciones: sin bots, 1, 2, 3, 5, 7, 10, 15 (`botConfig`). Cupo total: 32 personas + 15 bots (`networkConfig.maxParticipants` = 47). Falta probar si 15 va fluido en una computadora normal.

## Empujar en «Corre por tu nómina» (18 de diciembre) — protocolo 34

- **Qué es:** con la tecla de usar (**E** por defecto, reasignable) empujas al corredor que tengas al frente (hasta 1.8 m, 60° a cada lado). Aparece el aviso «E Empujar a X» y, al empujar, el servidor lo manda hacia atrás o de lado (**nunca hacia delante**), lo deja agotado (stamina a 0.25: camina lento hasta recuperarse) y avisa en pantalla («X te empujó» / «Empujaste a X»).
- **Si Omino-Pal vigila:** el empujado se mueve a la fuerza y la regla de siempre lo elimina (pasado el margen de 0.6 s). Quien empuja no se mueve y no corre peligro.
- **Frenos:** quien empuja espera 3 s; quien recibe queda protegido 2.5 s. No se empuja a quien ya cruzó la meta, a quien sigue detrás de la salida ni a quien ya cayó; tampoco entre rondas ni con el tiempo agotado. **Los bots no empujan.** Todos los números están en `pushConfig` (`packages/game-config/src/payroll.ts`).
- **Dónde está:** regla en `packages/simulation/src/payroll.ts` (`findPushTarget`, `PayrollRun.push`), llamada desde `arena.ts`; aviso en `game-session.ts` (`onPush`) y `App.tsx`; mensajes en `FfaMatch.tsx`. Pruebas: `tests/unit/push.test.ts` (9).
- **Falta probar:** con dos personas reales: que el aviso aparezca y se sienta bien (distancia, ángulo), que el tirón del empujado no se vea brusco por la corrección de la red, y los números (cuántos metros sale, cuánto dura agotado). No tiene animación ni sonido propios.

### Animación del empujón (por código)
- `remote-avatars.ts` (`posePush`, `shove`): quien empuja estira los dos brazos al frente (0.5 s) con un impulso del torso; quien lo recibe se echa hacia atrás con los brazos arriba (0.9 s). Va sobre los huesos, igual que el nado, y se dispara con `payroll.pushes` desde `game-session.ts`.
- **Sin ver todavía:** el sentido de giro (`forward = -1`) es una suposición; si los brazos van hacia atrás en vez de al frente, se cambia ese signo. Tamaños en `shoveArms`, `shoveLean`, `staggerArms`, `staggerLean`.

## Objetos que explotan en «Corre por tu nómina» (18 de diciembre) — protocolo 35

- **Qué es:** al empezar cada ronda el servidor sortea 60 de los 320 objetos del mapa (menos estructuras: escalera, poste, bandera, pizarrón, tarima, casilleros, librero, rack). **Sin ninguna señal**. Quien pasa a menos de 1.4 m de uno armado lo hace explotar (una sola vez por ronda) y queda aturdido 3 s: camina solo, cambiando de rumbo cada 10 pasos, sin correr ni saltar, aunque apriete teclas. Después tiene 2 s de respiro. **Los bots también se aturden.**
- **Si Omino-Pal vigila:** ese movimiento solo lo delata y cae (misma regla de siempre).
- **Cómo se sincroniza:** el servidor guarda `player.stun = { from, to, seed }` por número de secuencia de entrada; entre `from` y `to` cambia la entrada por `stumbleInput(input, seed)` (`packages/simulation/src/stun.ts`). El cliente calcula lo mismo en su predicción (`predictor.stun`), así que no hay tirones fuertes. Números en `blastConfig` (`packages/game-config/src/payroll.ts`).
- **Cliente:** fogonazo + llama sobre el objeto (`nomina-scene.ts`, hasta 12 a la vez), sonido `jug_explode`, borde rojo y «¡Algo explotó! Estás aturdido» (`FfaMatch.tsx`), y los demás ven al aturdido tambalearse (`stagger`).
- **Falta probar jugando:** cuántos explosivos se sienten bien (60 puede ser mucho o poco), el radio, que el aturdimiento no dé tirones por la red, y cómo se ve el fuego (es una esfera naranja sencilla, no partículas). Pruebas: `tests/unit/blast.test.ts` (9).

### Animación de la explosión (partículas)
- `nomina-scene.ts` (`explodeAt`): por cada explosión sale una bola de fuego, humo que sube y chispas que caen (partículas de Babylon, 6 juegos reutilizados), además del fogonazo y la llama. La animación de explosión del garrafón es agua y la de la taza es café, así que no se reutilizaron.
- Temblor de cámara: **quitado** (18 dic): la vista se sentía tambaleante. `CameraController.shake` sigue ahí en 0 por si se quiere un golpe corto más adelante.
- **Sin ver todavía:** en el navegador de la herramienta corre a 3 FPS (sin GPU) y no se vio una explosión; solo se comprobó que no da errores en consola al jugar con 15 bots en WebGPU. Ajustar cantidades/tamaños en `blastParticles`.

### Ventana «Cómo se juega» de nómina (18 de diciembre)
- `FfaMatch.tsx`: pasó de 7 pasos a 4 líneas con tono de oficina («Memo urgente: la quincena está en la meta…»). Menciona objetos que explotan y el empujón con la tecla de usar reasignada del jugador. El texto largo de la sala de espera (`Lobby.tsx`) no se tocó.

### HUD de nómina (18 de diciembre)
- Sin la tarjeta «Corre por tu nómina · Arena de práctica» durante la partida (`App.tsx`). El contador (tiempo y «Ronda · siguen en pie · en la meta») ya no tiene tarjeta: va como texto debajo del medidor de conexión (`.payroll-clock`). El cartel grande cambió a tono de oficina: ¡A CORRER!, ¡FINGE QUE TRABAJAS!, ¡YA SE VOLTEÓ!, ¡CHECASTE TARJETA!, ¡DESPEDIDO!, ¡SE ACABÓ EL HORARIO! y «hora del café» entre rondas.
- Sin «Vuelta N» en el cartel ni «Ronda N» en el contador; entre rondas dice «¡HORA DEL CAFÉ!». Al caer, la ayuda de cámara libre ya no sale al centro: es una línea chica abajo («WASD: volar · Espacio / C: subir y bajar»).
- Sin el panel de vida y chaleco en nómina (`App.tsx`). Tab (la tecla «Ver puntos») muestra «La plantilla» (`FfaMatch.tsx`, `.payroll-roster`): todos con su estado (En la meta / En pie / Despedido), bots marcados; solo se ve mientras se mantiene Tab.

### Obstáculos móviles en «Corre por tu nómina» (18 de diciembre)
- **Qué hay:** 17 obstáculos del paquete nuevosModelosOW (torniquetes, bolas demoledoras, rollos de papel, sillas, engrapadoras, archiveros, bola gigante y grúas) repartidos por el recorrido. Se mueven con el reloj de la ronda; el que toca a alguien lo **avienta hacia atrás o de lado (nunca hacia delante) y lo aturde 2.5 s**, más 2 s de respiro (`obstaculoConfig`). Los bots también se aturden. Con Omino-Pal mirando, moverse solo cuenta como moverse.
- **Dónde:** colocación y números en `packages/game-config/src/nomina-obstaculos.ts` (a mano); zonas de golpe por cuadro en `nomina-obstaculos-data.ts` (**generado**, no se edita: `node tools/asset-pipeline/import_obstaculos_nomina.mjs <carpeta obstaculos-nomina>`). Golpe: `packages/simulation/src/obstaculos.ts` + `PayrollRun.hazards()`. Cliente: `nomina-scene.ts` (`updateObstacles`) y aviso/sonido en `game-session.ts`. Protocolo **36**: `payroll.startTick` y `payroll.hits`.
- **Ajustes al paquete:** la bola gigante usa el centro de su nodo giratorio (su colisión venía 7 m más arriba); la bola de la grúa baja a 2 m del suelo, así que solo golpea de pie (agachado se pasa); el archivero deja su gabinete como caja fija (`obstaculoSolidos`, suma sólidos al mapa). Torniquete: sus barras (0.58–1.14 m) se saltan.
- **Pendiente de ver:** en el navegador de la herramienta (3 FPS, sin ratón real) solo se comprobó que carga. Revisar a ojo que las zonas de golpe coincidan con lo dibujado (la conversión de ejes está calculada: Babylon invierte la x del .glb), que la grúa y la bola gigante queden bien posicionadas, y afinar `fase` y lugares. No hay sonidos propios del obstáculo (usa «golpe_1»); los bots no los esquivan; los postes del pórtico y de la engrapadora no bloquean.
- **Corrección (18 dic):** los obstáculos no se movían porque Babylon renombra los clips de cada copia (`Giro-mov-3`); ahora se buscan por prefijo. La grúa grandota quedó antes (z 100) y la bola gigante al final (z 208), para que se vean sin llegar a la meta.
- **Sonidos de obstáculos:** `assets/optimized/effects/obstaculos/*.wav`, generados por código (`tools/asset-pipeline/generar_sonidos_obstaculos.mjs`, sonidos sintéticos, no grabaciones: si hay mejores, basta reemplazar los .wav con el mismo nombre). Suenan desde el lugar del obstáculo una vez por ciclo (`obstaculoSonidos`), y `obs_impacto` al golpear a alguien.
- **Ritmo (18 dic):** los obstáculos van lentos (×0.6) y cada 20 s tienen una ráfaga de 5 s en que aceleran (×1.8), cada uno en su propio momento (`obstaculoConfig.ritmo`, `obstaculoReloj`). Servidor y cliente usan el mismo reloj, así que el golpe y el dibujo coinciden. Las grúas ahora se balancean de lado a lado (a lo ancho del campo), en x ±17, z 112, con el brazo hacia la salida.
- **Premio en la meta (18 dic):** contra la pared del fondo (`nomina-scene.ts`, bloque «El premio») hay pirámides de lingotes de oro, pilas de fajos de billetes, montones de monedas y dos letreros «AGUINALDO», todo hecho por código (instancias, sin modelos externos) y solo decorativo (no bloquea). Sin revisar a ojo todavía: ajustar tamaños y lugares si tapa a Omino-Pal (x≈0) o las ventanas de los cañones.

### Francotirador OW-50 (18 de diciembre)
- **Qué hay:** arma nueva `ow-50` (`weaponStats`, `weaponAssets`, `weaponEffects`): 10 tiros + 30 de reserva, 85 de daño, ~1 tiro por segundo, alcance 300 m, precio 1200 clips (Tesorería). Va al final de `weaponSlots` para no mover las teclas de las otras armas. Modelo, sonidos y bala en `assets/optimized/weapons/ow-50/` y `assets/optimized/effects/bala-50.glb`; sonidos armados con `tools/asset-pipeline/preparar_sonidos_ow50.mjs`.
- **Mira telescópica (nueva):** al apuntar con el OW-50 el campo de visión se cierra a 0.25 (`aimFovMultiplier` en `weapon-assets.ts`), el ratón va más lento, el arma se esconde y sale un círculo con retícula (`body.scope-on`, `style.css`). Es la primera arma con zoom: otras armas pueden usarlo con el mismo campo.
- **Sin conectar:** humo del disparo (`humo_disparo.glb`, no copiado), casquillo propio (`casquillo_50.glb`; se usa el sonido de casquillo de rifle), `sniper_sacar_arma` (no existe). El retrato de la tienda es el PNG de la vista lateral (1.3 MB; conviene pasarlo a webp reducido).
- **Sin ver a ojo:** posición del arma en primera persona (`firstPerson`), mira y retícula. Ajustar al probar.
- **Arreglo de paso:** `tests/unit/ffa.test.ts` esperaba ajustes sin `bots` (quedaron viejos al agregar los bots).

### Mapa Vecindario (18 de diciembre)
- **Qué hay:** mapa `vecindario` («Vecindario Los Godines», 144×108 m a cielo abierto: calles, 9 casas con puertas, edificio de 7 pisos, parque, cielo). Se elige en la sala de Todos contra todos como el edificio y el balneario (`ffaMaps`). Modelos en `assets/optimized/environments/vecindario/` y datos generados en `packages/game-config/src/vecindario-data.ts` (**no se edita a mano**: `node tools/asset-pipeline/import_vecindario.mjs <carpeta vecindario>`).
- **Servidor:** `maps.vecindario` (2233 cajas + 88 cristales como pared, escalón 0.5, 26 apariciones). Las puertas (65) usan el mismo código que el edificio (`mapDoors(id)` en `maps.ts`, `map-runtime.ts` ya no depende solo de `towerData`). El script de importación sube cada aparición al piso que pisa y la mueve si caía dentro de un mueble o puerta (todas quedaron libres).
- **Cliente:** `vecindario-scene.ts` (luz de sol, cielo del paquete, puertas con su animación y el espejo de giro del edificio).
- **Todavía NO está:** (1) ~~elevador~~ (hecho el 21 dic, ver abajo); (2) **cristales rompibles** (hoy son pared); (3) ~~luces~~ (hechas el 21 dic, ver abajo; faltan las 58 de calle); (4) **versión vacía para Prop Hunt** (no se ofrece Prop Hunt aquí); (5) sonidos de pasos en pasto, vidrios y elevador; (6) rendimiento sin medir (232 mil triángulos y 2233 cajas de choque; la búsqueda de choques recorre todas).
- **Sin ver a ojo:** que las puertas giren hacia el lado correcto, que las apariciones queden bien repartidas y la sombra de todo el mapa (mapa de sombra único).

### Pendiente al 18 de diciembre (resumen para quien continúe)
1. **Vecindario:** elevador (8 paradas, alturas en `ascensor.pisos`; hoy sus puertas son pared), cristales rompibles (hoy pared; el servidor necesita un estado nuevo y el cliente ocultar el nodo `Cristal_<id>`), luces de punto (157 en el json), versión vacía para Prop Hunt, sonidos (pasos en pasto, vidrio, elevador), medir rendimiento (232 mil triángulos, 2233 cajas de choque) y ver a ojo puertas y apariciones.
2. **Helicóptero Mi-24** (para Todos contra todos, en el Vecindario): no hay sistema de vehículos. Hace falta un ADR, asientos/control en el servidor, ametralladoras, y conectar sus sonidos (24 s de arranque contra un clip de 6 s: ajustar). Modelo y sonidos siguen en el paquete nuevosModelosOW, no copiados al repositorio.
3. **OW-50:** ajustar a ojo `firstPerson` y la retícula; humo del disparo (`humo_disparo.glb`), casquillo propio y sonido de sacar el arma; reducir el retrato PNG.
4. **Obstáculos de nómina:** ver a ojo que las zonas de golpe coincidan con lo dibujado; afinar lugares y ritmo; sonidos sintéticos que se pueden reemplazar; los bots no esquivan.
5. **Premio de la meta (nómina):** revisar a ojo tamaños y que no tape a Omino-Pal ni las ventanas de los cañones.
6. **Pruebas:** no se corrió `pnpm test:e2e` ni la suite completa de integración en esta tanda.

## Poses de brazos en «Corre por tu nómina» (21 de diciembre)
- **Qué es:** sin armas, los demás jugadores ya no van con las manos como si sostuvieran una pistola. A cada quien le toca al azar una de cuatro poses, siempre la misma para esa persona (se saca del id): **manos arriba** (rendición: los brazos se agitan a destiempo, se abren y cierran y doblan los codos), **hablando por teléfono** (la mano derecha agarra el celular pegado a la oreja, la cabeza se ladea y asiente, y la otra mano gesticula), **mirando el celular** (las dos manos lo sostienen frente al pecho y la cabeza mira hacia abajo) y **estilo Naruto** (brazos hacia atrás; al correr el torso se inclina y la cabeza se queda mirando al frente). Los brazos cruzados y las manos en los bolsillos se quitaron porque no convencían.
- **Dónde está:** elección y ángulos en `apps/client/src/game/arm-poses.ts` (brazo, muñeca, dedos y cabeza); se aplican sobre los huesos en `remote-avatars.ts` (`poseArms`, igual que el nado y el empujón). Solo se ven en los demás: tu propio personaje en primera persona no muestra brazos. Empujar y ser empujado van encima de la pose; nadar la quita. Prueba: `tests/unit/arm-poses.test.ts`.
- **El celular** es un modelo de Blender (`art/scripts/celular_build.py` → `assets/optimized/effects/celular/celular.glb`, 1178 caras, registrado en `assets/LICENSES.json`). Blender se corre por línea de comandos: `blender.exe -b --factory-startup -P art/scripts/celular_build.py`. Se coloca en `placePhone`: pegado a la oreja (`earOffset`) o entre las dos manos (`screenOffset`), y siempre con la misma orientación respecto al cuerpo.
- **Cómo se sacaron los ángulos:** con un programa que carga el mismo personaje sin pantalla, mueve brazo y muñeca con las mismas rotaciones del juego y busca los ángulos para que la mano llegue a la oreja o al pecho (el brazo del personaje es corto: la mano derecha casi toca el hombro, y por eso el codo queda al frente). No quedó guardado en el repositorio; si hace falta repetirlo, hay que reescribirlo con `NullEngine` de Babylon.
- **Visto a ojo (navegador con 10 bots):** manos arriba, hablando por teléfono y mirando el celular se ven bien (de frente y de lado). **No se vio** el estilo Naruto corriendo (los bots casi siempre están quietos). **Sin afinar:** el cierre de los dedos (`fingerCurl`, `thumbCurl`, `curlAxis`) se dejó por defecto y no se comprobó de cerca; el celular a veces se ve de canto desde el frente (es lo normal pegado a la oreja).
- **Falta:** que cada quien elija su pose (hoy es al azar); no se probó con `pnpm test:e2e`.

## Bola gigante que repite (21 de diciembre)
- **Qué cambió:** la bola gigante (`BolaGiganteRodante`, z=208) cruzaba el campo una vez cada 30 s y solo se la veía una vez por partida. Ahora cruza **una y otra vez, ida y vuelta** (los cruces impares son la misma animación al revés), con una **velocidad al azar en cada cruce** (de ×0.5 a ×1.5 de los 9 s del clip: de 18 s a 6 s) y una **pausa al azar de 1 a 4 s** entre uno y otro. Al terminar un cruce espera fuera del campo, en el lado donde llegó.
- **Al azar pero igual para todos:** la velocidad y la pausa de cada cruce salen de un número que depende del obstáculo y del número de cruce (`azar` en \`nomina-obstaculos.ts\`), no de un dado, así que servidor y clientes ven el mismo cruce a la misma hora. La bola ya no sigue las ráfagas lentas/rápidas de los demás obstáculos (usa \`obstaculoRelojCruce\`).
- **Dónde está:** reglas en \`obstaculoConfig.cruces\` (para otro obstáculo basta agregarlo ahí), cálculo en \`obstaculoCruce\` (\`packages/game-config/src/nomina-obstaculos.ts\`), cuadro y golpes en \`packages/simulation/src/obstaculos.ts\`; el sonido de rodar suena al arrancar cada cruce (\`game-session.ts\`). \`cicloLargo\` quedó vacío.
- **Pruebas:** \`tests/unit/obstaculos.test.ts\` (14; se reescribió la de la bola: repite, ida y vuelta, velocidades distintas dentro del rango, igual para todos y golpea solo cruzando) y \`payroll.test.ts\`.
- **Sin ver a ojo:** no se miró en el navegador; a 18 s por cruce puede ser muy lenta y a 6 s (≈ 13 m/s) muy veloz: ajustar \`velocidad\` y \`pausa\`.

## Vecindario: luces de interior y arreglo de puertas (21 de diciembre)
- **Luces:** `vecindario-scene.ts` crea un grupo de 4 luces de punto (`lightPool`) que se reparten entre las lámparas `interior` (99 del json) más cercanas a la cámara; cada 0.4 s se reasignan y se deslizan de una lámpara a otra, sin saltos. Un material admite pocas luces a la vez, por eso no se crean las 157. Los materiales del mapa suben a 6 luces (sol + ambiente + 4). Las 58 `calle` no se usan (es de día; los faroles se ven pero no alumbran).
- **Arreglo importante:** el protocolo limitaba a 24 puertas (`mapState.doors`) y el Vecindario tiene 65: la sala enviaba un estado «incompatible» y **el mapa no se podía jugar en línea**. Ahora el límite es 96 (`packages/protocol/src/index.ts`).
- **Visto:** en navegador sin GPU se ve el interior de una casa iluminado y el exterior sin cambios. **No medido:** costo en FPS en una computadora real (compilar los materiales con 6 luces puede notarse al cargar), ni cuánto se escapa la luz a través de las paredes (alcance 7 m, intensidad 1.2: sutil a propósito, porque los demás mapas no usan luces de punto).

## Vecindario: elevador (21 de diciembre)
- **Qué hay:** el elevador del edificio de 7 pisos funciona: 8 paradas (cada 3.4 m, planta baja a 0.12 m), puertas corredizas que abren y cierran, la cabina sube con quien va dentro, botones de llamar (pulsando E mirándolos) y de cabina (teclas 1 a 8 dentro de la cabina), luz naranja en los botones elegidos y sonidos (botón, puertas, viaje, motor, llegada).
- **Cómo quedó el código:** `liftSpec(mapId)` en `game-config/maps.ts` describe el elevador de cada mapa (cabina, botones, pisos, altura entre pisos, altura base y si necesita piso propio). `MapRuntime`, `rideMove`, `cabinShell`, el predictor y el cliente lo usan en vez de leer solo el edificio. El protocolo admite hasta 8 pisos (`floor`, `target`, `queue`, `liftFloor` hasta 7). El edificio se comporta igual que antes.
- **Piso de la cabina:** el Vecindario no tiene losa en el hueco, así que quien se queda en la cabina al llegar caería hasta la planta baja. `mapSolids` agrega una caja de piso a la altura de la cabina (`cabinFloor`). El edificio no la usa.
- **Pruebas:** `tests/unit/vecindario.test.ts` (prueba nueva: pide el piso 6, sube 17 m, queda en el piso y con la puerta abierta), más `lift-ride`, `building`, `network-core`, `prop-size`, `shot-predictor` y `protocol` (57 en total). En el navegador se comprobó que las puertas están en su lugar, que la cabina sube a la altura que manda el estado y que se encienden los botones.
- **No visto / pendiente:** el viaje completo con dos jugadores a ojo (la prueba en navegador no podía pulsar teclas con el ratón bloqueado); **no hay pantalla con el número de piso** (en el edificio sí); si una granada o un disparo debe tratar la cabina como pared; los sonidos de elevador usan los del edificio.

## Pantalla inicial nueva: escritorio y anaquel (21 de diciembre)
- **Qué cambió:** el menú ya no muestra un mapa al azar ni una tabla de botones. Es una escena fija (`apps/client/src/game/home-scene.ts`): tu godín **sentado al escritorio hablando por teléfono de cable** (a la izquierda) y, a la derecha, un **anaquel con 5 cajones** que son el menú: Iniciar partida, Crea tu godín, Tesorería, Configuraciones y Salir. Al señalar o enfocar un cajón se desliza hacia ti. Se quitaron el letrero «Hoy trabajamos en», el gafete y la nota del escritorio; del logo solo queda el nombre.
- **Modelo:** `art/scripts/inicio_build.py` (Blender por línea de comandos) genera `art/export/OWInicio.glb`; se copia a `assets/optimized/home/inicio.glb` y está registrado en `assets/LICENSES.json`. Nodos con nombre que usa el código: `Cajon_1…5`, `Auricular`, `Cuenta_Cable`. Con `INICIO_PREVIEW=ruta.png` el script también guarda una vista previa.
- **Postura sentada:** por código sobre los huesos (muslo al frente, rodilla doblada, cuerpo 0.37 m más abajo), igual que las poses de nómina. La llamada reutiliza la pose `phone` de `arm-poses.ts` con el brazo izquierdo como principal (queda del lado del teléfono). El auricular va en la mano y el cable en espiral se redibuja cada cuadro entre la base y el auricular.
- **Botones:** son botones HTML reales (teclado y lector de pantalla) colocados sobre la placa de cada cajón proyectando su posición 3D en cada cuadro (`HomeStage` en `HomeMenu.tsx`). «Cambiar godín» quedó como botón chico junto a tu nombre porque en la imagen de referencia no hay cajón para él. «Salir» llama a lo mismo que el botón de la cuenta: cierra sesión, o abre el inicio de sesión si juegas de invitado.
- **Pruebas:** `tests/e2e/home-menu.spec.ts` (2 pruebas, pasan; se actualizaron porque seguían buscando «Todos contra todos / Prop Hunt / Práctica» en el menú, que ya era solo Solo / En grupo).
- **Pendiente / sin ver:** la composición se comparó a ojo con la referencia en un navegador sin GPU; falta verla en una computadora real (FPS de una segunda escena 3D junto a la del juego, que sigue cargando atrás) y ajustar a gusto el tamaño del personaje, la pantalla en móvil y los letreros pequeños. `tests/e2e/building.spec.ts` y las pruebas de `tests/ffa` siguen usando botones viejos del menú; no se tocaron.

### Afinado de la pantalla inicial (21 de diciembre)
- La llamada ya no agita la otra mano: el brazo libre **teclea** (cinemática de dos huesos en `home-scene.ts`, `reach`) sobre el teclado, con pausas, y la cabeza y el torso **miran el monitor** (de vez en cuando voltea hacia quien mira). El monitor se giró 32° hacia la silla y teclado/silla se acercaron al personaje en `inicio_build.py`.
- El auricular es más grande y trae **su propia mano modelada en Blender** (palma, cuatro dedos y pulgar alrededor del mango, color de piel del godín). La mano del personaje en ese brazo se encoge para que no estorbe, y el auricular se orienta con el antebrazo (muñeca contra muñeca).
- El nombre «OfficeWarfare» quedó al centro arriba.
- Por ajustar a ojo: la mano que teclea queda en el borde izquierdo del teclado con el pulgar arriba; el giro de la cabeza es algo fuerte.
- Segundo afinado: la mano del auricular salía separada del brazo porque el modelo del auricular llega con los ejes de glTF (Y arriba) y el código usaba los de Blender; ahora se gira a los de Blender y la muñeca coincide con la manga. La silla se acercó 15 cm al escritorio y el torso se inclina más para que el brazo libre llegue al teclado; la mano teclea con la palma hacia abajo (`typingRoll`).
- Tercer afinado: el auricular estaba al revés (la bocina arriba, con el cable). En Blender se intercambiaron los extremos (oído en +X, bocina en -X) y ahora el cable sale de abajo. Su orientación sale de la cabeza (oído arriba y un poco al frente, cara hacia la cabeza) y el brazo del teléfono se lleva con cinemática de dos huesos hasta que la almohadilla toca la oreja (`earUp`, `earOut`, `earTilt` en `home-scene.ts`).
- Cuarto afinado (muñeca): la muñeca modelada en Blender quedaba rígida y apuntaba a otro lado que el antebrazo, por eso se veía un tubo de piel suelto. Ahora esa pieza se oculta y un cilindro de piel (\`home-wrist\`) une la palma con el antebrazo real, de modo que la mano se dobla en la muñeca. Además se corrigió un error del cálculo del brazo (\`normalize()\` cambiaba el vector en sitio y el brazo siempre se estiraba) y el giro del auricular alrededor de su cara se elige entre varios para que quede casi vertical y alineado con el antebrazo.
- Más detalle de fondo en la pantalla inicial (`inicio_build.py`): librero con carpetas de colores, reloj de pared, tres cuadros, calendario, letrero de salida, rejillas de aire en el techo, copiadora, percha con saco, papelera con papeles, dos alfombras y aviones y bolas de papel por el piso. El modelo pasó de 14 mil a 26 mil caras (1.6 MB); falta medir cómo se lleva en equipos modestos.
- Anaquel: las placas de los cajones pasaron de 0.78×0.14 m a 1.2×0.24 m y el texto de los botones crece con la placa (`HomeMenu.tsx`: el menor entre 58 % del alto y 1/13 del ancho), casi el doble que antes.
- Anaquel: se quitaron las placas blancas; los textos van directo sobre el color de cada cajón, en crema con borde café oscuro para que se lean en los cinco colores (`.home-drawer` en `home-menu.css`).
- Fondo de Tesorería, Crea tu godín y Cambiar godín: ya no se ve un rincón al azar del mapa detrás. Se queda la escena del escritorio, desenfocada (regla con \`body:has(dialog.character-creator[open])\` en \`character-creator.css\`); solo se esconden sus botones. En el creador además se oculta al godín sentado (\`HomeMenu\` → \`hideGodin\` → \`setGodinVisible\`) para que no se vea doble junto a la vista previa.

### Salas tras «Iniciar partida» (22 de diciembre)
- Ya no sale la ventana «Solo / En grupo». Al elegir «Iniciar partida» el godín avienta el auricular (queda colgando de su cable), se levanta, corre hacia la derecha y la cámara lo sigue hasta una segunda zona de la oficina (cubículos, cajas de archivo, garrafón, aviones de papel; modelada en `art/scripts/inicio_build.py`). Ahí se planta con la engrapadora y aparece a la derecha el tablero «Partidas multijugador»: crear sala, lista con «Unirse», buscar por nombre o anfitrión, «Recargar», «← Volver» y «Jugar solo».
- Todo ocurre sin recargar la página. Con «reducir movimiento» activado, o al entrar por enlace directo (`?entrada=grupo`), no hay carrera: aparece ya en las salas.
- La carrera y la pose son por código (`home-scene.ts`: `goToRooms`, `goHome`, `aimWeapon`), con las animaciones Correr/Idle y cinemática de brazos.
- **Pruebas:** `pnpm typecheck` y `tests/e2e/home-menu.spec.ts` (actualizada al flujo nuevo).
- **Pendiente / sin ver:** la carrera solo se ha visto en capturas de un navegador sin GPU; falta verla fluida en una computadora real y ajustar velocidad, pose y agarre del arma a gusto. La mano de apoyo queda abierta junto al cañón.

### Regreso triste desde las salas (22 de diciembre)
- La carrera de ida es más rápida (`standSeconds`, `runSpeed`, `panSeconds` en `home-scene.ts`).
- Con «← Volver» el godín suspira y niega con la cabeza, regresa caminando cabizbajo con la engrapadora colgando, se sienta, recoge el auricular y sigue su llamada (unos 3.5 segundos; el suspiro se deja completo y el trayecto va rápido). La cámara lo acompaña y los cajones se pueden usar desde el principio; si eliges «Iniciar partida» a medio camino, se anima y vuelve corriendo.
- La pose triste es por código (`slump` en `home-scene.ts`), no hay un clip nuevo en Blender. La cara no cambia: conserva la que tiene cada godín.
- Con «reducir movimiento» el regreso es inmediato.

### Tablero de salas como la referencia (22 de diciembre)
- El tablero de salas lleva título arriba (sin subtítulo; el nombre de la sala nueva se pide solo al pulsar «Crear sala», con «Aceptar»; el nombre es obligatorio), marco con esquinas y pinzas, placa amarilla «Crear sala» con engrapadora, hoja con «Salas disponibles» (cada sala: nombre, modo y mapa, jugadores y estado; «Unirse»), buscador, «Recargar» y «Volver» colgando de la esquina (`.rooms-board` en `home-menu.css`, `RoomBrowser.tsx`). Quién creó la sala se ve al pasar el cursor y se puede buscar.
- Los cajones del archivero usan los colores vivos del tablero de salas (`drawerColors` en `home-scene.ts`), sin el filtro de cámara de la escena para que no se apaguen.
- Los garrafones de las dos escenas se modelan con `garrafon()` en `inicio_build.py`: botellón translúcido con costillas, agua y burbujas, llaves con palanca, charola, gabinete y vasos.

### Carrera hasta el lugar en la sala de espera (22 de diciembre)
- Al entrar a una sala, tu godín llega corriendo por un lado y brinca a su podio; quien se une después hace lo mismo. Quienes ya estaban aparecen en su sitio (`arrival` y `run` en `lobby-preview.ts`). Con «reducir movimiento» no hay carrera. La llegada de una segunda persona no se ha visto en capturas.
- Corregido: si se elegía «Iniciar partida» mientras el escritorio se rehacía (tras guardar o cambiar de godín), el tablero de salas no aparecía.

### Ventanas de la sala de espera como la referencia (22 de diciembre)
- Letrero de la sala arriba a la izquierda; ajustes en una tabla con clip que se puede guardar (pestaña ◀); Archivero azul, engrane, señal y diagnóstico arriba a la derecha; chat en libreta; «Salir de la sala» rojo abajo a la izquierda; tarjetas de quién está al centro; aviso e «Iniciar partida» abajo a la derecha. Estilos en `apps/client/src/lobby.css` (pantallas de más de 900 px; en más angostas queda el acomodo anterior).
- En los dos siguientes podios libres sale un círculo punteado con «Esperando jugador…» (`lobby-preview.ts`). El fondo y los personajes no cambiaron.
- **Comprobado:** `pnpm typecheck` y capturas a 1366×768 y 1024×640 con una sala real de una persona (la sala llena se simuló en la página). No se han visto Prop Hunt, «Corre por tu nómina», la vista de quien se une ni una segunda persona. Las pruebas de `tests/ffa` siguen con botones viejos del menú.
- **Sala de espera simplificada (22 de diciembre):** arriba solo el letrero (chico) y el engrane; sin indicador de ms ni botón de diagnóstico en la sala (F3 lo sigue abriendo); tabla y chat más chicos; el Archivero va abajo al centro, junto a las tarjetas de jugadores. Esto sustituye el acomodo de la lista anterior.
- El aviso («Falta al menos otra persona» y los demás) ya no está fijo: aparece como globo al pasar el cursor por el botón de iniciar (pantallas de más de 900 px).

### Poses al azar en la sala de espera (22 de diciembre)
- Cada personaje toma al azar una de tres: hablar por teléfono, mirar el celular o carrera ninja en su lugar (de perfil). Cambia cada 8–14 s. Con «reducir movimiento» se quedan quietos. El azar es local: cada quien puede ver una pose distinta.
- El código que pone las poses pasó de `remote-avatars.ts` a `game/arm-rig.ts`, que usan la partida y la sala.
- **Comprobado:** `pnpm typecheck` y `tests/unit/arm-poses.test.ts`. **Sin comprobar a la vista** (lo revisa Lucho), ni la sala ni las poses en «Corre por tu nómina» tras mover el código.
- **Arreglo de poses en la sala:** la sala usa coordenadas de mano derecha y la partida de mano izquierda; `arm-rig.ts` ahora refleja los lados según la escena. La carrera ninja mueve solo las piernas y los brazos quedan en la pose. Sin comprobar a la vista.
- El letrero de la sala ahora dice «Corre por tu nómina» al elegir ese modo (antes seguía en «Todos contra todos»).
- La casilla «Solo cuerpo a cuerpo» ahora dice «Sin balazos: solo teclazos y tazazos».
- Al abrir el Archivero se esconden las ventanas de la sala y el fondo se difumina, para que no se encimen. Sin comprobar a la vista.

### El Archivero como cajón con carpetas (22 de diciembre)
- Según la imagen de referencia: mueble gris, expedientes colgantes, una carpeta por arma, nota pegada con cinta, «Volver» como carpeta azul y placa dorada de «Guardar equipo». Estilos en `apps/client/src/ui/cabinet.css`. Las imágenes de las armas son las de antes (no los dibujos de la referencia) y «Cuerpo a cuerpo» se conserva como tercer expediente. Sin comprobar a la vista.
- Las notas del Archivero tienen tono de oficina (gafete, Recursos Humanos, requisición en Tesorería).

### Sonido de oficina en el menú (22 de diciembre)
- Se quitó la canción de *The Office*. En su lugar suena un ambiente de oficina en bucle, ahora encendido de inicio.
- Falta la pista movida para después de «Iniciar partida»; mientras, el ambiente sigue en las salas. Sin comprobar de oído en el navegador.
- «Breach Protocol» suena desde «Iniciar partida» (salas y sala de espera) y se calla al empezar la partida; el menú de la sala de espera permite silenciarla. Sin comprobar de oído.
- Con todos listos, «Iniciar partida» ya no muestra globo; solo sale cuando falta algo.

- **Arreglo «Salir de la sala»:** a veces había que darle dos veces; un aviso de la sala que llegaba durante la salida te regresaba. Prueba: `tests/unit/network-leave.test.ts`.

- **Godín armado en las salas:** ya no se queda quieto: va apuntando a varios lados (frente, un costado, arriba y agachado), en un ciclo de 7 s. Con «reducir movimiento» no cambia. Sin comprobar a la vista.
- **Cajas de la pantalla inicial y las salas:** ahora tienen tapa, cantos, asa, etiqueta escrita, cinta, flechas y sello; una de cada grupo va abierta con expedientes. Vista comprobada en el render de Blender, no en el juego.
- **Cuadros, escritorios, cubículos, pizarrones y macetas** con más detalle. Lo fijo del fondo se une en una sola pieza (`Fondo_fijo`) al exportar, para que no cueste cuadros por segundo. Vista comprobada en Blender, no en el juego.
- Los aviones de papel tienen mejor forma y los tres que van en el aire planean en óvalos (quietos con «reducir movimiento»). Sin comprobar a la vista.
- Logo nuevo (imagen) en la pantalla inicial, las salas y el inicio de sesión: `assets/optimized/ui/logo-office-warfare.webp`. Sin comprobar a la vista.
- El botón de diagnóstico ya no se ve en la pantalla inicial ni en las salas (F3 lo abre).

### Jugadores atorados en «reconectando» (22 de diciembre)
- **Causa encontrada:** tras 3 s sin datos el cliente cerraba con código 1000, que la librería toma como salida voluntaria: no reintentaba. Ahora cierra con «reintentar» y recupera su lugar.
- Además, una traba del juego (cargando, equipo lento) ya no cuenta como corte.
- Pruebas: `tests/integration/reconexion.test.ts` y `tests/unit/network-leave.test.ts`. **Falta confirmar con las personas a las que les pasaba** (su red o el túnel pueden tener otras causas).

### Clones en Prop Hunt (22 de diciembre)
- **G** deja un clon del disfraz (máx. 3 por ronda); se deshace de un golpe. Protocolo 37: reiniciar cliente y servidor. **Falta probarlo jugando.**
- Prop Hunt: las teclas del disfraz salen en un recuadro abajo a la izquierda (antes en la barra del centro, que ahora solo dice en qué te puedes convertir). Sin comprobar a la vista.
- Prop Hunt: la pista sonora ahora es cada 10 s (antes 20) y se ubica de oído (izquierda/derecha, distancia y paredes). Antes solo cambiaba el volumen. **Falta probarlo con audífonos entre dos personas.**
- Prop Hunt: el aviso de arriba muestra la cuenta regresiva del siguiente silbido (amarillo en los últimos 3 s). Los escondidos suenan uno tras otro, con 1 s de separación.

### Firefox no disparaba (22 de diciembre)
- **Causa:** Babylon cancelaba el `pointerdown` del lienzo; Firefox entonces no manda `mousedown`, que es lo que lee el juego. Se desactiva en todas las escenas de la partida (`game-session.ts`).
- Comprobado en Firefox 162 y Chromium: las balas bajan al hacer clic (en Firefox la captura del mouse se simuló). Confirmado jugando por la persona usuaria.
- Prop Hunt: el sonido delator es ahora el silbido grabado (`delator_silbido.wav`), más fuerte y con volumen según la distancia. Se quitaron los de grapadora y teléfono.
- Prop Hunt: al sonar un silbido, quien caza ve un arco amarillo con 📣 hacia donde sonó (1.8 s; no sigue a la persona). Sin comprobar jugando.
- Silbido: de cerca estaba demasiado fuerte; ahora suena a menos de la mitad y se pierde más despacio con la distancia.
- Podio (Prop Hunt): escalones de oro, plata y bronce con número, quien gana brinca con los brazos en V y los demás festejan, rayos de fondo, confeti, medallas y sonido de premio. Visto en captura con jugadores de prueba; falta verlo al final de una partida real.

### Vecindario: elevador, cristales, luces, muebles y helipuerto (21 de diciembre)
- **Hecho:** elevador de 8 paradas (teclas 1 a 8), cristales rompibles, luces de farolas e interiores, escaleras del edificio y puertas tapadas corregidas, muebles reacomodados (además había un error que dibujaba respaldos y cabeceras como placas enormes), helipuerto con el Mi-24 posado. Protocolo 37. Detalle en `docs/VECINDARIO.md` y `docs/adr/021-vecindario-elevador-cristales.md`. Sustituye lo que arriba dice que faltaba del Vecindario (salvo Prop Hunt, sonidos y rendimiento).
- **Falta:** volar el helicóptero, medir rendimiento, probar con dos personas en línea.
- **Git:** sin commit ni subida, por petición de la persona usuaria (su amigo está haciendo otros cambios).

**Al juntar con los cambios de Jair:** se quedó su versión del elevador (`liftSpec`) y su reparto de luces; encima van los cristales rompibles, las farolas que alumbran, los focos encendidos, la pantalla de piso, el helipuerto, las escaleras y los muebles. Donde arriba dice que no hay pantalla de piso o que las farolas no alumbran, ya no aplica.

### Helicóptero, elevador y escaleras (21 de diciembre, tarde)
- Las escaleras se veían tapadas por la moldura de cada piso (placa completa sin choque); ahora solo rodea la orilla.
- El elevador del Vecindario copia el del edificio de oficinas.
- Mi-24 piloteable (ADR 022, protocolo 38). Falta: probar en línea con dos personas, escuchar los sonidos a ojo y afinar velocidades.
- Sin commit ni subida todavía.
- Se puede saltar en el aire (daño por caída, protocolo 38) y el morro se inclina siguiendo el ratón. Pendiente, pedido: animación de explosión del helicóptero al caer.
- Explosión al estrellarse hecha (fuego, humo, pedazos, sonidos de C4; `heliConfig.crash`). Falta verla y oírla jugando.
- A petición: la torre del Vecindario se cambió por el edificio de oficinas (protocolo 38: hasta 512 cristales y 128 puertas). Lo de arriba sobre la torre de 7 pisos ya no aplica. Falta medir rendimiento (185 cristales sueltos).
- El helicóptero tiene blindaje y se puede derribar. Pendiente: modelar la bazooka (pedida).

## Bazooka y armas en el piso (22 de diciembre)
- Bazooka OW-B1 en el juego (ADR 023, protocolo 39): cohete que vuela y explota, rompe cristales y con dos directos tumba el helicóptero.
- Francotirador y bazooka salen en un punto al azar; se recogen al pasar y se pierden al morir.
- En práctica ya tienes todas las armas: rueda del mouse hacia arriba desde la pistola llega a la bazooka.
- Falta: probar en línea con dos personas, afinar a oído y balance.

### Cajas de golpe (22 de diciembre)
- Ajustadas personas, helicóptero, cercas, barandales y sombrillas (ADR 024). Falta probarlo en línea. Pendiente de decidir: paredes destructibles.

### Mapa Escritorios (22 de diciembre)
- Las mesas de la oficina a escala gigante, solo Todos contra todos (protocolo 40). Se construye con `art/scripts/escritorios_build.py` y se importa con `tools/asset-pipeline/import_escritorios.mjs`. En revisión: falta probar en línea y medir rendimiento.

## Llave del helicóptero (2026-12-22)

Llave del helicóptero (Vecindario): aparece tirada en un punto al azar, a 20 m o más del aparato; se recoge caminando encima y sin ella no enciende. Si quien la trae muere o sale, se cae ahí (pilotando, a un lado). Tirada 60 s, cambia de lugar. Cambia cada partida. Protocolo 41 (reiniciar el servidor). Falta probarla en línea con dos personas.

## Unión con origin/main (2026-12-22)

Se juntó el trabajo de ambos (hasta f4c010b). El protocolo queda en 42 (reiniciar el servidor). Balas: el helicóptero y los clones de Prop Hunt paran el disparo, gana el más cercano. `tsc`, 377 pruebas y las construcciones de cliente y servidor pasan; sin `test:e2e` ni prueba en línea. Respaldo de antes de unir: rama local `respaldo-antes-de-juntar`.

## Vuelo tipo Battlefield (2026-12-23)

Modelo propio en `packages/simulation/src/helicopter.ts` (no se copió código externo). Protocolo 43: reiniciar servidor. Ya se pilotó en práctica; los números se ajustan en `heliConfig.flight`.

Apuntado del piloto (2026-12-23): clic derecho mantiene inclinación y rumbo y al soltar regresa la vista. Las balas salen de la boca real del cañón (con alabeo e inclinación) rectas al punto de la mira, y lo que esté detrás del aparato ya no las desvía. 380 pruebas y `tsc` pasan.
