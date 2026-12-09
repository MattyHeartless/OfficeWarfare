# Evidencia de fase 2

Capturas reales y resumen de suites aprobadas sobre el árbol de trabajo, sin commit inicial. No se usaron bots ni imágenes conceptuales.

- verification.json: 61 pruebas de unidad/integración, 6 de navegador local, 2 de producción y 3 escenarios multijugador; datos de dos/ocho clientes y perfiles de latencia. No contiene tokens de reconexión.
- two-players.png: dos clientes conectados al mismo servidor; contexto de Bruno y avatar de Ana tras movimiento confirmado.
- eight-players.png: sala con ocho contextos gráficos independientes en dos procesos Chromium; cada uno posee siete representaciones remotas, verificadas en JSON.
- production-shared.png: cliente y servidor compilados conectados.
- shared-preview.png: captura adicional del recorrido con el menú cerrado y otro avatar visible. Se obtuvo con `pnpm dev` y `node tools/capture-shared-preview.mjs`; no incrementa el número de pruebas de la suite.
- menu.png, office.png, production-office.png: recorrido y ajustes, desarrollo/producción.

Reproducir con `pnpm check:all`, cerrar cualquier Vite previo del mismo proyecto y ejecutar `node tools/record-phase-evidence.mjs` después de aprobar suites. La herramienta comprueba reportes sin fallos/omisiones y copia capturas existentes, sin regenerar evidencia histórica de fase 1.

La gráfica usa SwiftShader por software, resolución reducida y fondo de menú limitado a 15 FPS. Las muestras no certifican 60 FPS en gama media, carga de muchas salas o una partida humana prolongada. Ver TESTING, NETWORK_ARCHITECTURE y PERFORMANCE para alcance y límites.
