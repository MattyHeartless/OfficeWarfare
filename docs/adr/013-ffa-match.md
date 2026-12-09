# ADR-013 · Partida de Todos contra todos

Fecha: 2026-12-09. Estado: implementado; aceptación de fase 4 sujeta a las comprobaciones registradas en PROGRESS y TESTING.

## Contexto

El combate libre ya tenía daño, inventario, reapariciones y contadores oficiales, pero no final de partida. La sala de espera y los resultados existentes estaban orientados a Prop Hunt. El mapa se fijaba al conectar y el cliente rechazaba cualquier cambio.

## Decisiones

- Se distinguen el modo de la sala (`ffa` o `prop-hunt`) y su mapa. Las salas de juego se buscan por modo. El recorrido sin lobby de las pruebas anteriores conserva el filtro por mapa.
- El administrador de Todos contra todos elige mapa (edificio o piso de prueba), duración (3, 5, 10 o 15 minutos) y eliminaciones (10, 25, 50 o 100). Inicio: 5 minutos y 25 eliminaciones. Los números y opciones pertenecen a `game-config/ffa.ts`.
- Cambiar un ajuste quita los listos. Se envía solo el campo cambiado para que dos cambios rápidos no sustituyan valores con una copia anterior. El protocolo valida cada cambio y el servidor comprueba quién administra la sala y su estado.
- Estados: sala → carga → cuenta de tres segundos → partida → resultados → sala. Se necesitan dos personas conectadas para iniciar y el estado de listo de todas salvo el administrador.
- Al iniciar, el servidor selecciona el mapa, reinicia su estado y coloca a los mismos jugadores. No crea otra sala ni cambia sus identidades. Una revisión de carga creciente evita reutilizar confirmaciones de otra partida.
- El cliente mantiene una única conexión fuera de la escena. Recrea la presentación y confirma el mapa y revisión cuando termina de preparar escena, armas y avatares. Las creaciones de escena se encadenan para evitar carreras al restaurar una conexión que usa otro mapa. React interviene en estos cambios de estado, nunca actualiza entidades por cuadro.
- La cuenta comienza cuando todos los participantes reservados están conectados y han confirmado la carga. Carga máxima: 60 segundos; si vence, resultados sin ganador. Si hay una desconexión durante la cuenta, se vuelve a esperar la carga.
- La simulación decide el reloj con pasos fijos, sin reloj de pared. Al vencer el tiempo, no procesa movimiento ni ataques de ese paso. En disparos comprueba el límite después de cada atacante, en el orden determinista existente; en explosiones, después del paso del sistema de granadas. Los resultados se guardan una sola vez y detienen movimiento, ataques y reapariciones.
- Cada eliminación de un rival cuenta uno. Se conserva el combate y la protección de aparición existentes. Si vence el tiempo gana la mayor cantidad de eliminaciones, compartiendo victoria en caso de empate. Las muertes ordenan visualmente filas empatadas pero no desempatan la victoria.
- La sala se cierra a nuevas entradas desde el inicio de la carga hasta volver a la espera. La reconexión mantiene identidad y marcador. Se conserva la plaza durante el plazo existente de 15 segundos. Al quedar menos de dos plazas se termina sin ganador por falta de participantes.
- Si se va el administrador, el mando pasa preferentemente a una persona conectada después de retirar su plaza. Los resultados conservan también las cifras de quienes abandonaron; estas personas no pueden recibir la victoria. No hay cuentas ni resultados persistidos.
- El administrador devuelve al grupo a la espera. El siguiente inicio reinicia mapa, salud, armas, puntuaciones y proyectiles. Los ajustes se conservan hasta cambiarlos.
- Protocolo 10: cliente y servidor se actualizan juntos. Sin dependencias nuevas ni cambios de balance de armas.

## Límites

No incluye lista pública, invitaciones por código, espectadores, bots, clasificación persistente ni tiempo extra. Prop Hunt conserva sus reglas y presentación. Las pruebas con dos contextos locales no sustituyen una sesión humana ni una prueba de ocho clientes para este ciclo.
