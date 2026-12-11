# Relevo: dónde está Office Warfare

Actualizado el 10 de diciembre de 2026 · protocolo 29 · rama `main`.

Léelo antes de seguir. Resume todo lo hecho desde el inicio de sesión con Google, lo que falta y lo que hay que corregir. Los detalles técnicos cortos están en `AGENTS.md`.

## Lo último (10 de diciembre): red, sonido y disparos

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
