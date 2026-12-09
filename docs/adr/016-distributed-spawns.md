# ADR-016 · Apariciones repartidas por el edificio

Fecha: 2026-12-09. Estado: implementado; comprobaciones en TESTING.

## Contexto

El mapa ya contiene 24 apariciones aportadas, cuatro por piso. Al iniciar se elegía por índice de jugador y al reaparecer el primer punto libre. Con pocas personas, esto concentra la partida en los primeros pisos.

## Decisión

- Se usan los puntos del catálogo del edificio. Su procedencia y geometría no cambian. La selección es variable y reproducible con la semilla de la sala que ya elige el servidor.
- El selector puro comprueba espacio para un personaje de pie con los obstáculos actuales, puertas, objetos de Prop Hunt y cuerpos vivos. En un reparto de grupo reserva cada posición antes de asignar la siguiente, sin considerar las posiciones que todo el grupo va a abandonar.
- Se prefieren puntos a seis metros de otros jugadores vivos; el valor está en `game-config/maps.ts`. Si ninguno cumple esa preferencia, se eligen los puntos libres más lejanos. La distancia no autoriza atravesar un obstáculo.
- Entre los candidatos se prefieren pisos con menos jugadores vivos, luego pisos y puntos menos utilizados. Se evita el piso o punto anterior cuando hay alternativas con la misma prioridad de ocupación. Los empates se resuelven con azar de semilla, sin reloj de pared ni `Math.random` en simulación.
- FFA reparte al comenzar y al reaparecer. Prop Hunt usa el mismo selector al empezar cada ronda, al reaparecer y al entrar en una ronda activa, incluso durante el tiempo para esconderse. El reparto de objetos de la nueva ronda se aplica antes de comprobar las posiciones.
- El recorrido local conserva su aparición inicial para explorar el edificio. El piso de práctica conserva sus posiciones de prueba. El cambio solicitado se aplica a las partidas del edificio en ambos modos.
- Si no queda ningún punto válido para reaparecer, el jugador espera y se vuelve a intentar en el siguiente paso. Una partida cuyo catálogo no permita colocar a todos produce un error explícito, sin elegir una coordenada fuera del catálogo.
- El servidor conserva la autoridad sobre posición, salud y protección. El cliente recibe las posiciones oficiales existentes. Protocolo 12 sin cambios de formato ni dependencias nuevas.

## Límites

No garantiza estar fuera de la vista de todos los rivales ni un piso distinto en cada aparición si la ocupación obliga a repetir. La distancia preferida se mide en tres dimensiones; no sustituye un análisis de líneas de visión o de combate humano. Se conservan tiempos y protección de aparición. No se añade un editor visual de puntos.
