# ADR-002 · FPS Core local reutilizable

Fecha: 2026-12-08. Estado: adoptada para fase 1. Evoluciona ADR-001 sin cambiar la autoridad futura del servidor.

## Contexto
El usuario autorizó continuar después de fase 0. El siguiente resultado es un recorrido en primera persona con colisión comprobable, sin adelantar multijugador o combate.

## Decisión
Movimiento puro a 30 Hz en simulation, con estado inmutable, aceleración, gravedad, salto por flanco y posturas. Caja AABB del jugador y barrido por eje Y/X/Z contra colliders de datos. Diagonal normalizada. La colisión cuadrada simplifica esquinas; no hay rampas ni autoescalón. CameraController interpola posición, mantiene mouse inmediato, usa FOV horizontal y limita el ojo bajo techos. Babylon no calcula movimiento oficial.

InputManager solo acumula intenciones mientras hay Pointer Lock. Al perder foco/bloqueo se limpian botones; la práctica se pausa. El loop limita acumulación tras pausa a 100 ms. React recibe cambios de menú y medidas a 4 Hz, sin estado de entidad por frame.

Preferir WebGPU y caer a WebGL2 incluso si falla initAsync. El adaptador posee canvas dentro de un contenedor React; crea uno nuevo al cambiar de tipo de contexto. Los errores se muestran en español y se conservan en consola con su causa. No se modifica el entorno del sistema para forzar WebGPU.

Escena provisional original con colisión separada y geometría visual estática fusionada por material. Sombras de la escena estática se calculan una vez; reconfigurar para cuerpos móviles después. Sin dependencias nuevas.

## Alternativas y consecuencias
Un motor físico externo añade dependencia y dificulta reproducibilidad inicial sin necesidad de cuerpos dinámicos. Colisiones de Babylon acoplan reglas al cliente. Un controlador con movimiento derivado de animación no sería reutilizable como autoridad. La caja elegida requiere revisar esquinas y escalones al ampliar mapas, con pruebas de regresión; no se presenta como cápsula.

## Verificación y límites
Unitarias de movimiento/colisión/loop/selección de motor; navegador con teclado y mouse reales, paso bajo, pausa/foco y ajustes; build de producción sin diagnóstico interno. WebGL2 probado. Prueba WebGPU específica: adapter disponible con flags de laboratorio, pero requestDevice falla cargando dxcompiler.dll (Windows error 87); fallback real funciona. Render WebGPU queda sin acreditar. No hay armas, red o animaciones de personajes.
