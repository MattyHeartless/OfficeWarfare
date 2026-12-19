# ADR 020: Bots en «Corre por tu nómina»

Fecha: 2026-12-18. Estado: aceptada.

## Contexto

Quien crea una sala pidió poder llenar «Corre por tu nómina» con hasta 15 bots. AGENTS.md pide no agregar bots sin necesidad comprobada: aquí la necesidad es que el modo se juega por rondas y con pocas personas casi no hay a quién ganarle.

## Decisión

- Un bot es un jugador más de la simulación (`ArenaPlayer.bot = true`, id `bot-N`). No tiene conexión ni cliente: `BotDriver` (`packages/simulation/src/bots.ts`) genera sus entradas de teclado en cada paso y las suma a las que llegan, así que se mueve, gasta stamina, choca y cae por las mismas reglas que cualquiera. Nada de combate, inventario ni premios del lado del bot.
- Se elige en la sala de espera (`ffa.settings.bots`, 0 a 15, solo en nómina; lo cambia quien creó la sala). El servidor valida el número y los agrega o quita.
- Los bots no cuentan para el cupo de personas (`lobby.maxPlayers`, tope 32), no necesitan cargar el mapa ni ponerse listos, no votan para expulsar y nunca son quien creó la sala. Un tope aparte, `networkConfig.maxParticipants` (47 = 32 + 15), limita personas más bots.
- Cada bot reacciona distinto al final de la canción (`botConfig`): unos frenan al instante y una parte, torpe, tarde; así caen algunos en cada vuelta.
- **Con bots no se pagan clips** (`botConfig.paysClips = false`): sin esto, jugar contra 50 bots sería una forma fácil de juntarlos.
- Protocolo 33: `bots` en los ajustes y `bot` en cada jugador.
- El cliente arma como máximo 3 personajes nuevos por cuadro (`avatarsPerFrame`): armar 50 de golpe congelaba la página más de 3 s y el cliente daba la conexión por perdida.

## Consecuencias

- Un paso de simulación con 51 jugadores cuesta unos 2.3 ms (mediana) y 4.8 ms (p99) de los 33 ms disponibles.
- El snapshot crece: unos 54 KB sin comprimir con 50 bots (el servidor lo comprime). Hay que medirlo en una partida real por internet; ver `docs/RELEVO.md`.
- Los bots no esquivan nada con inteligencia: corren recto, rodean lo que los frena y a veces saltan. Faltan bots para los otros modos.
