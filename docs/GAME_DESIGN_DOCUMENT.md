# Diseño de juego · revisión 0

## Experiencia
Office Warfare convierte la oficina en una arena caricaturesca: avatares compiten con equipamiento ficticio, impactos de luz y reapariciones. Partidas cortas para navegador de escritorio, acceso de invitado y respuesta rápida al control. DEADSHOT.io es una referencia de ritmo y accesibilidad, sin copiar contenido o interfaz.

Prioridades, en orden operativo: sensación del movimiento y disparo, estabilidad multijugador, legibilidad de rivales, rendimiento, riqueza visual y expansión. No sacrificar control por balanceo de cámara o animaciones vistosas.

## Primera partida completa (fase 4)
Entrar como invitado → elegir Todos contra todos → conectar a sala → esperar al segundo participante → calentamiento → cuenta atrás → competir cinco minutos o hasta 25 puntos → resultados → revancha o lobby. Parámetros iniciales sujetos a pruebas, en game-config. Dos a ocho personas reales; no usar bots para acreditar multijugador.

El servidor determina el resultado de cada impacto. Un punto por eliminación; empate al tiempo comparte clasificación provisionalmente (decisión D-04, revisar con pruebas). Caída o salida del mapa cuenta como eliminación propia sin sumar puntos y permite reaparecer. Evitar aparecer en línea de tiro mediante selección de puntos seguros; protección y tiempo exacto de reaparición pendientes de fase 3.

## Movimiento y controles

| Acción | Control inicial |
|---|---|
| Avanzar, retroceder, lateral | W A S D |
| Mirar | Mouse, Pointer Lock |
| Correr / agacharse / saltar | Shift / Ctrl / Space |
| Disparar / apuntar | Click izquierdo / derecho |
| Recargar / lanzar granada | R / G |
| Principal / secundaria / alternar | 1 / 2 / rueda |
| Marcador / pausa | Tab / Esc |

Normalizar diagonales; acelerar y frenar con parámetros comunes. Colisiones con cápsula o aproximación documentada; probar esquinas, techos y escalones. No permitir levantarse bajo un techo. ADS reduce FOV y modifica dispersión. Sensibilidad, FOV y head bob configurables; bob desactivable. Pausa libera el mouse pero no detiene la partida en red. Pérdida de foco limpia entradas pulsadas.

## Equipamiento
Definiciones de datos para rifle, subfusil, escopeta, precisión, arma corta y granada. Nombres originales sin marcas. Primero una sola arma, después arsenal. Rayos para disparos instantáneos, múltiples rayos para dispersión y cuerpos simulados para lanzables. El servidor consume munición y resuelve cadencia, recarga, alcance y daño; efectos locales predictivos no conceden impactos.

Granadas de efecto virtual, humo y destello: cantidad limitada, rebote, mecha y efecto definidos por datos. Limitar intensidad de destello y ofrecer una alternativa visual cómoda. Humo debe tener duración coherente entre clientes; decoración sin autoridad de combate.

## Modos posteriores

| Modo | Participantes | Duración inicial | Victoria | Reaparición |
|---|---|---|---|---|
| Todos contra todos | 2–8 | 300 s | 25 puntos o tiempo | Sí |
| 3 contra 3 | 6 | Rondas de 120 s, provisional | 5 rondas | Inicio de ronda |
| Por equipos | Hasta 4 por equipo | 480 s | 60 puntos o tiempo | Sí |

El 3 contra 3 usa espectador al quedar eliminado; empate de ronda sin ganador, a validar en fase 7. Todos los tiempos, límites y políticas se volverán datos completos antes de implementar el modo.

## Contenido e identidad
Corporate Floor primero: recepción orientable, cubículos como cobertura baja, salas de juntas, cafetería y área de descanso. Tres rutas comunicadas, flanqueos legibles y líneas de tiro interrumpidas. No reproducir instalaciones reales. IT Department y Executive Tower llegan después del primer mapa completo.

Avatares: ejecutivo, programador, Recursos Humanos, gerente, becario, contador, soporte y administrador. Un esqueleto compartido con variantes modulares de ropa, cara y accesorios. Brazos/equipamiento de primera persona separados del cuerpo remoto. Silueta y equipo deben distinguirse sin depender solo del color.

## Interfaz y audio
Menú, invitado, equipo, personajes, salas, ajustes, pausa y resultados se incorporan cuando su función exista. HUD: mira, salud, munición, granadas, tiempo, puntos, equipo, impactos, eliminaciones, marcador, FPS, latencia y conexión. El usuario ve mensajes sencillos: «Conectando», «Se perdió la conexión», «Volver a intentar».

Audio original o compatible: pasos, disparos ficticios, recarga, impactos, anuncios y ambiente espacial, con límites de voces y volumen separado. Evitar música que tape señales de juego.

## Fuera del primer alcance
Clasificatorias, progresión, skins, logros, historial, amigos, clanes, eventos, editor visual y repeticiones. Cuentas, PostgreSQL y Redis no bloquean la prueba inicial. Bots solo después de validar participantes reales.

## Validación de diversión
En fase 4 registrar sesiones con 2, 4 y 8 participantes: facilidad de orientación, tiempos hasta contacto, puntos de aparición inseguros, comodidad de control y percepción de impactos. Balance y métricas no se declaran logrados antes de estas sesiones.
