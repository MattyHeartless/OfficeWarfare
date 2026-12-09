# ADR-007 · Audio de disparo OW-2000

Fecha: 2026-12-08. Estado: adoptada por solicitud del usuario. No cambia simulación, protocolo o balance de combate.

El ZIP del arma no aporta audio. Se sustituye el tono de disparo por un efecto original de videojuego generado mediante Python estándar: ruido, cuerpo y cola corta, sin grabaciones externas ni pretender reproducir un arma comercial. El script conserva receta/semilla, PCM mono de 44.1 kHz y 16 bits, 0.32 s, pico 0.9 y SHA-256 en audio.json. Se registra procedencia en LICENSES.json. La recarga mantiene su tono provisional.

La definición del arma referencia el recurso y configura volumen, distancias y un límite de doce voces. Vite publica un WAV local con hash; se carga una vez. `CombatAudio` crea/resume AudioContext con el gesto de entrar, decodifica un buffer y crea fuentes de una sola reproducción, liberadas al terminar. Al alcanzar el límite detiene/libera la voz más antigua. El último disparo confirmado activa audio y animación; no se reproducen los contadores históricos al conectar. No se concede autoridad al cliente.

Disparo propio centrado, remoto con atenuación por distancia tridimensional y balance izquierdo/derecho calculado desde la cámara actual. Se corta gradualmente hasta 40 m. Es una aproximación estéreo, sin HRTF, reverberación del mapa u oclusión por paredes. No incorpora todavía ajustes globales de volumen. No se declara verificación del volumen físico del equipo de la persona usuaria.

Verificación: archivo PCM con señal y sin clipping de origen, mezcla/distancia/altura, AudioContext real desbloqueado, buffer reproducido una vez por click confirmado, limpieza de voces y límite bajo veinte peticiones. Duelo entre dos procesos de navegador valida cuatro disparos tanto propios como remotos y dirección/atenuación. No se añadieron dependencias.
