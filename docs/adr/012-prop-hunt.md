# ADR-012 · Modo Prop Hunt

Fecha: 2026-12-08. Estado: en la rama `prophuntbranch`, pendiente de revisión antes de pasar a `main`. No sustituye la fase 4.

## Qué hace

Unas personas se disfrazan de objetos de la oficina y otras las buscan. Al encontrado le toca cazar. Los objetos se reparten de forma distinta en cada ronda. Reglas de partida: `assets/officewarfareCompleto/REGLAS.md`; números en `packages/game-config/src/prop-hunt.ts`.

## Decisiones

- Es un mapa más (`office-tower-props`): reutiliza salas, filtro por mapa, puertas, ascensor y apariciones. Usa el edificio sin muebles sueltos.
- El servidor elige la semilla. El reparto (`packages/simulation/src/prop-layout.ts`) es puro y repetible: solo viaja un número, no los ~300 objetos.
- El servidor decide disfraces, vida, rondas y quién caza. El cliente envía intenciones (`transform`, `revert`, `freeze`, `turn`).
- Movimiento disfrazado: caja del tamaño del objeto y 3 m/s. La predicción del cliente usa la misma función que el servidor (`movePlayer`).
- Los disfraces y los objetos reales son copias de la misma malla.
- Protocolo v6. Cliente y servidor se actualizan juntos.
- Sala de espera en el servidor para todos los mapas: quien la crea inicia cuando los demás están listos (Prop Hunt pide dos personas). Si se va, pasa el mando a la siguiente. Al terminar una ronda de Prop Hunt se regresa a la sala. Quien llega con la partida empezada entra directo (en Prop Hunt, cazando).
- Marcador de Prop Hunt: nombres, quién caza, quién sigue escondido y cuántos van encontrados. Nunca posiciones.
- Recursos: `tools/asset-pipeline/import_props.py` copia los GLB y sonidos y genera `prop-hunt-data.ts`.

## Diferencias con las reglas escritas

- Los cazadores no esperan dentro del ascensor: se quedan en su aparición, quietos y con la pantalla tapada.
- No hay taza granada (el juego aún no tiene granadas).
- La pistola conserva el daño del juego (25) y en este modo no se le acaba la reserva.

## Límites

- Los navegadores de los cazadores reciben la posición de los escondidos; alguien que sepa inspeccionar la red podría hacer trampa.
- Un disfraz grande usa un cuerpo de movimiento más angosto que su modelo y puede asomarse a través de un muro.
- No hay puntuación acumulada entre rondas ni modo espectador.
- El modo libre (disparos) todavía no termina ni regresa solo a la sala de espera.
