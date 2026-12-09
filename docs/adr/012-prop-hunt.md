# ADR-012 · Modo Prop Hunt

Fecha: 2026-12-08. Estado: en la rama `prophuntbranch`, pendiente de revisión antes de pasar a `main`. No sustituye la fase 4.

## Qué hace

Unas personas se disfrazan de objetos de la oficina y otras las buscan. Al encontrado le toca cazar. Los objetos se reparten de forma distinta en cada ronda. Reglas de partida: `assets/officewarfareCompleto/REGLAS.md`; números en `packages/game-config/src/prop-hunt.ts`.

## Decisiones

- Es un mapa más (`office-tower-props`): reutiliza salas, filtro por mapa, puertas, ascensor y apariciones. Usa el edificio sin muebles sueltos.
- El servidor elige la semilla. El reparto (`packages/simulation/src/prop-layout.ts`) es puro y repetible: solo viaja un número, no los ~300 objetos.
- El servidor decide disfraces, vida, rondas y quién caza. El cliente envía intenciones (`transform`, `revert`, `freeze`, `turn`).
- Movimiento disfrazado: caja del tamaño del objeto, 7 m/s y 9 m/s con Shift. La predicción del cliente usa la misma función que el servidor (`movePlayer`).
- Los disfraces y los objetos reales son copias de la misma malla.
- Protocolo v7. Cliente y servidor se actualizan juntos.
- Sala de espera en el servidor para todos los mapas: quien la crea inicia cuando los demás están listos (Prop Hunt pide dos personas). Si se va, pasa el mando a la siguiente. Se juegan las rondas elegidas seguidas; después hay podio y quien creó la sala regresa a todos a la sala de espera. Quien llega con la partida empezada entra directo (en Prop Hunt, cazando).
- Puntos (los calcula el servidor): la presa gana hasta 100 repartidos según el tiempo de cacería que aguante y 50 más si sobrevive; quien caza gana 50 por hallazgo.
- Quien creó la sala elige cacería (2 a 10 min), tiempo para esconderse (15 a 90 s) y rondas (1 a 10). El cazador inicial es al azar entre quienes menos veces lo han sido.
- Ganan los cazadores si encuentran a todas; ganan las presas que sigan escondidas al acabarse el tiempo.
- Marcador de Prop Hunt: nombres, quién caza, quién sigue escondido y cuántos van encontrados. Nunca posiciones.
- Recursos: `tools/asset-pipeline/import_props.py` copia los GLB y sonidos y genera `prop-hunt-data.ts`.

## Diferencias con las reglas escritas

- Los cazadores no esperan dentro del ascensor: se quedan en su aparición, quietos y con la pantalla tapada.
- No hay taza granada (el juego aún no tiene granadas).
- La pistola conserva el daño del juego (25) y en este modo no se le acaba la reserva.

## Límites

- Los navegadores de los cazadores reciben la posición de los escondidos; alguien que sepa inspeccionar la red podría hacer trampa.
- Un disfraz grande usa un cuerpo de movimiento más angosto que su modelo y puede asomarse a través de un muro.
- No hay modo espectador. Los puntos se pierden al empezar otra partida.
- El modo libre (disparos) todavía no termina ni regresa solo a la sala de espera.
