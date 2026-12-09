# Evidencia de fase 3

- `verification.json`: resumen y mediciones de las 87 pruebas aprobadas; incluye estados de eliminación y duelo real, latencia y ocho clientes.
- `weapon-raised-wide.png` y `weapon-aim-wide.png`: encuadre y orientación en pantalla 1911×931.
- `combat-duel.png`: juego con resultados oficiales del servidor.
- `eight-players.png`: ocho contextos gráficos reales.
- `lan.json`: dos contextos accediendo por IP de Wi-Fi al cliente y servidor; no prueba otro dispositivo físico.

Reproducir con `pnpm check:all`, seguido de `node tools/record-phase-evidence.mjs --phase=3`. Para LAN, iniciar `pnpm dev:lan`, definir `LAN_URL` con la URL impresa y ejecutar `node tools/check-lan.mjs`. No sobrescribir evidencia de fases anteriores. Las capturas automatizadas usan WebGL2; el rendimiento observado no representa una GPU de gama media.
