# Office Warfare

## Lenguaje
Usa lenguaje claro, cotidiano y preciso en respuestas y textos visibles. Explica primero el efecto para la persona si necesitas un término técnico o jurídico.

## Alcance y trabajo
- La entrega inicial cubre únicamente fase 0. Consultar docs/PROGRESS.md y docs/ROADMAP.md antes de continuar.
- Trabajar por fases; no presentar contratos ni planes como funciones implementadas.
- Mantener el proyecto ejecutable, actualizar documentación y registrar límites comprobados.
- TypeScript estricto. Simulación sin Babylon, React, reloj de pared ni transporte. React nunca actualiza entidades por frame.
- Servidor autoritativo: recibe intenciones, decide movimiento, combate, inventario, salud y resultados.
- Balance en packages/game-config; protocolo validado y versionado en packages/protocol.
- Cuentas (fase 1, pedida): Google + SQLite en `apps/game-server/src/accounts`; la base vive en `data/` y no se sube. Monedas, compras y premios los decide solo el servidor. No añadir Redis ni bots sin necesidad comprobada.
- Antes de cambiar dependencias, consultar versiones y documentación oficial; fijar versiones y actualizar pnpm-lock.yaml.
- No copiar recursos de DEADSHOT.io. Registrar procedencia y licencia de recursos externos.
- No ignorar excepciones ni añadir botones sin funcionamiento.

## Verificación
Ejecutar pnpm typecheck, pnpm test, pnpm build y pnpm test:e2e cuando afecte al cliente. No marcar pruebas bloqueadas como aprobadas. Conservar resultados y pasos reproducibles en docs/TESTING.md.

## Entrega por fase
Actualizar objetivo, alcance, decisiones, archivos, implementación, pruebas, resultados, limitaciones, aceptación y roadmap en docs/PROGRESS.md. Cambios de arquitectura requieren un ADR en docs/adr.

## Clips, Tesorería, Archivero y La Tanda

- La moneda se llama **clips** (en el código, `coins`). El servidor calcula, paga, cobra y sortea; el cliente solo pide.
- Premios por partida en `packages/game-config/src/index.ts` (`rewardConfig`), precios de armas en `weaponPrices` y equipo por partida en `loadoutLimits` (2 de rango, 1 de golpe, más la taza).
- Piezas básicas, precios de piezas y probabilidades de la ruleta en `packages/game-config/src/shop.ts`.
- Los invitados juegan con todo abierto y no ganan clips. La práctica deja todas las armas.
- Las migraciones de `accounts/store.ts` no se editan una vez publicadas: se agrega otra.

## Mapas y salas

- Dos mapas: el edificio (`office-tower`) y el balneario (`balneario`), cada uno con su versión vacía `-props` para Prop Hunt. `isTower` es solo el edificio (puertas y ascensor); `isArena`, cualquier mapa que no sea la oficina de práctica.
- El balneario se genera con `art/scripts/balneario_build.py` (Blender por línea de comandos) y se importa con `tools/asset-pipeline/import_balneario.py`. No edites `balneario-data.ts` a mano.
- El menú solo pregunta Solo o En grupo. Modo y mapa se eligen en la sala; hay varias salas y se elige a cuál entrar desde la lista (`RoomBrowser`, `GET /api/rooms`); quien creó cada sala cambia el modo (`setMode`).
- Agua: `waterConfig` y `ArenaMap.water`. Se nada con más de 1.2 m; Espacio sube (y saca por la orilla), C hunde. 12 s de aire y luego daño; en Prop Hunt no llega a matar y los disfrazados no gastan aire y flotan.
- Sonidos en `assets/optimized/effects/agua/`; cuándo suena cada uno lo decide `water-sounds.ts`.
- Balas: solo si quien dispara tiene los ojos bajo el agua avanzan a `waterConfig.bulletSpeed` (`water-bullets.ts`) y se pueden esquivar; en seco son instantáneas.
- El nado de los demás es por código (`poseSwim` en `remote-avatars.ts`), el personaje no trae ese clip.
- Mira roja: la enciende `combat.hitTick`, que pone el servidor al hacer daño con bala, golpe o taza.

## Relevo

Antes de continuar, lee `docs/RELEVO.md`: qué está hecho, qué falta probar y qué corregir.
