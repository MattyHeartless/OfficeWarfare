# Evidencia de audio OW-2000

`verification.json` registra 83 pruebas unitarias/integración, 10 E2E, 3 de producción y 1 duelo multijugador dirigido: 97 comprobaciones aprobadas, junto con metadatos del PCM y snapshots de audio reales. No representa una repetición completa de la suite multijugador de cinco escenarios.

La prueba de navegador activa AudioContext con un gesto, decodifica y reproduce el recurso, comprueba un sonido por disparo semiautomático y libera voces. Veinte peticiones de audio se limitan a doce fuentes simultáneas. El duelo verifica cuatro disparos en emisor y receptor, balance estéreo y atenuación.

Reproducir: `pnpm check`, `pnpm test:e2e`, `pnpm test:production`, `pnpm test:multiplayer --grep 'duelo real'` y `node tools/record-phase-evidence.mjs --audio=ow-2000`. Las pruebas son digitales; el equipo del usuario conserva sus propios permisos y volumen físico.
