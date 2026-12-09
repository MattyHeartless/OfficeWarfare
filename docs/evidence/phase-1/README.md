# Evidencia de fase 1

Capturas y resumen obtenidos de Playwright sobre el árbol de trabajo, sin commit inicial. No son renders conceptuales.

- verification.json: seis pruebas de desarrollo y una de producción, tiempos, entorno y medidas reales. Regenerado únicamente si los reportes no contienen fallos u omisiones.
- menu.png: menú con ajustes modificados por la prueba (FOV 105°, sensibilidad 1.8, render 60%, sombras desactivadas y balanceo activado).
- office.png: escena en desarrollo con esos ajustes.
- production-office.png: build estático con ajustes predeterminados, sin diagnóstico interno.

El comando de archivo original fue `node tools/record-phase-evidence.mjs`; la herramienta actual conserva esta carpeta histórica y escribe la evidencia de fase 2. Los reportes completos de trabajo se guardan fuera de Git. La captura con zoom de vista/varios ajustes no sustituye medición de rendimiento en hardware objetivo. WebGPU no se acredita; ver TESTING y ENVIRONMENT para el fallo de dxcompiler.dll y fallback real.
