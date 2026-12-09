# 013 · Dos armas y cambio de arma

Estado: aceptada.

- Las armas viven en `weaponStats` (`packages/game-config/src/index.ts`). La ranura 1 es la pistola OW-2000 y la 2 el rifle OW-M4. El orden de `weaponSlots` fija qué tecla elige cada una.
- El servidor decide el arma en mano: el cliente solo pide una ranura con el campo `slot` de la entrada. No se puede cambiar mientras se recarga.
- `CombatState` lleva `weapon` y `stash` (munición guardada de cada arma); `ammo` y `reserve` son las del arma en mano. Cada arma conserva su cargador y reserva al cambiar. Reaparecer devuelve a la pistola.
- La pistola dispara por clic; el rifle es automático (`fireType: 'auto'`) a 10 disparos por segundo, 20 de daño y 30 balas por cargador.
- Cliente: `weapon-arsenal.ts` carga ambos modelos y solo anima y dibuja el de la mano. Teclas 1 y 2 y rueda del mouse. El M4 reproduce su clip `Charge` al sacarlo.
- Protocolo v8. Cliente y servidor se actualizan juntos.
- Pendiente: sonidos de recarga reales y dispersión del rifle. Las armas de otros jugadores no se ven en sus avatares.
