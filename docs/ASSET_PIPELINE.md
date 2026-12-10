# Recursos 3D y Blender

## Creador de personaje aportado

El GLB de ejecución es una copia idéntica de `assets/officewarfareCompleto/personaje/OWPersonaje.glb` en `assets/optimized/characters/office-worker/office-worker.glb`. El catálogo se conserva en `assets/source/characters/office-worker/catalogo.json`. Ambos tienen su hash y procedencia en `assets/LICENSES.json`. El GLB lleva un esqueleto de 30 huesos, diez clips y materiales con nombres `fijo`, `tela` y `piel` para colorear por categoría. El editor reproduce `Idle`, que es la animación de reposo.

El cliente carga el modelo local al abrir Crear personaje. Babylon dibuja una miniatura por pieza de la categoría abierta y la reutiliza mientras el editor esté abierto. Para actualizar el recurso, comprobar que todos los identificadores del catálogo conservan sus nodos y materiales y que el editor recupera el aspecto guardado. Revisar la prueba del creador en `docs/TESTING.md`.

## Escenario aportado · edificio de seis pisos

`py tools/asset-pipeline/import_map.py` importa `assets/scenario/officewarfareScene.zip` sin ejecutar su visor o código Three.js. Conserva GLB, nivel.json, LEEME, preview y WAV en `assets/source/environments/office-tower`; publica GLB/WAV en optimized y genera `office-tower-data.ts` para la simulación. Valida rutas, finitud y orden de cajas, GLB autocontenido y dos clips por puerta. `inspection.json` registra hash, tamaño y conteos; LICENSES.json registra autorización de uso y ausencia de licencia separada.

El GLB conserva 150 684 triángulos y 259 meshes de origen; Babylon separa primitivas/materiales en 309 mallas con geometría. No se hizo decimación, compresión adicional, rig ni exportación Blender en esta entrega. El paquete no contiene .blend. Datos convertidos de `(x,y,z)` a `(x,y,-z)`; ancla Babylon Y=π. Colisiones independientes del render, no generadas a partir de muebles visibles en cada frame. ADR-006 describe puertas y ascensor autoritativos.

## Primer recurso incorporado · OW-2000
Solicitud directa del usuario después de fase 2. Se conserva `assets/weapons/Heckler & Koch P2000-officewarfareAsssets.zip` y se extraen únicamente OW2000.glb, LEEME.md y vista_previa.png a assets/source/weapons/ow-2000. Los archivos __MACOSX se omiten y el visor HTML con CDN no se ejecuta ni publica.

Copia de ejecución en assets/optimized/weapons/ow-2000/ow-2000.glb, idéntica byte a byte al archivo entregado; no se afirma una optimización adicional. 1 989 580 bytes, 11 770 triángulos, 8 meshes, un material y 3 imágenes WebP integradas. Requiere EXT_texture_webp. Manifest/inspection JSON conservan procedencia, hash, nodos y clips. La autorización de uso en el proyecto fue expresa; no se adjuntó documento separado de licencia o .blend.

| Clip importado | Duración medida |
|---|---|
| Fire | 0.1833 s |
| FireLast | 0.1833 s, conserva pose final |
| Reload | 1.6667 s |
| ReloadEmpty | 1.6667 s |

Puntos presentes: Muzzle y EjectPort. El recurso no incluye manos, sonido o efectos. Se importa con `LoadAssetContainerAsync` y loaders Babylon 9.39.0 a demanda, sin Three.js o visor externo. La escena de primera persona usa cámara/iluminación propias y limpia profundidad tras el mundo, evitando recortes con paredes o FOV del escenario. La iluminación ambiental se genera en memoria, sin HDR remoto. El modelo permanece en metros, con la conversión de coordenadas glTF predeterminada de Babylon.

Movimiento visual de equipamiento, apuntado y animaciones del modelo son presentación local. Los botones de vista previa solo existen en desarrollo; no conceden daño, munición ni acciones de combate. El arma inicial se selecciona en el catálogo de recursos y su URL local queda con hash en el build de Vite.

## Incorporar los siguientes modelos
1. Entregar ZIP con GLB autocontenido; conservar también .blend para futuras correcciones cuando esté disponible.
2. En glTF usar +Y arriba y avance -Z; Babylon convierte automáticamente al mundo izquierdo que avanza +Z. Evitar aplicar una segunda rotación de conversión en el juego.
3. Mantener escala en metros, pivote de agarre y nodos de efectos estables. Se recomiendan Muzzle/EjectPort; sus nombres se pueden mapear por recurso.
4. Exportar clips con nombres claros; el catálogo mapea acción visual a nombre real. No se usa root motion para mover jugadores.
5. Ejecutar import_weapon.py con archivo, ID y nombre GLB; agregar manifest/procedencia, entrada en packages/game-config/src/weapon-assets.ts y URL en apps/client/src/assets/weapon-resources.ts. El chequeo de tipos exige una URL por ID del catálogo.
6. Comprobar importación Babylon, texturas locales y reproducción real en navegador antes de utilizarlo en combate.

Esta incorporación usa el GLB entregado. No completa la fase 5 de modelado, rig, brazos, LOD o exportación Blender headless.

## Inspección de fase 0
No se encontró blender.exe en PATH, Program Files/Blender Foundation ni LocalAppData/Programs/Blender Foundation. No hay herramientas Blender MCP expuestas en esta sesión. Esto no prueba que Blender no exista en otra ubicación. Python disponible mediante `py --version`: 3.14.10; `python` apunta al acceso de Microsoft Store y falla. Blender aporta su propio Python al ejecutar scripts internos.

No se instala Blender ni se generan recursos en fase 0. Fase 5 verificará binario, versión, API y exportador antes de modelar. El build y la ejecución del juego no dependerán de MCP.

## Convenciones adoptadas
- Escala: un metro por unidad. Mundo y exportación glTF Y arriba. Blender trabaja Z arriba; dejar la conversión al exportador y comprobarla en Babylon, sin añadir una segunda rotación manual.
- Avance local +Z, pivote del personaje a nivel de suelo. Muebles en base central; puertas en bisagra. Aplicar escala antes de exportar.
- Prefijos: CHR_, WPN_, ENV_, COL_, LOD0_, LOD1_. IDs estables en minúsculas con guiones; no renombrar un ID publicado sin migración.
- Esqueleto propuesto: root, pelvis, spine_01, spine_02, neck, head; upperarm/forearm/hand y thigh/calf/foot con sufijos _L y _R. Sockets: socket_primary, socket_secondary, socket_throw. Confirmar con el primer rig antes de fijarlo para todo el contenido.
- Animaciones in-place, clips independientes y nombres según GAMEPLAY_SYSTEMS. Primera persona y cuerpo remoto comparten referencias de equipamiento, con mallas separadas.

## Flujo previsto para fase 5
Fuente .blend → generación/modificación por Blender Python → materiales/UV → rig y clips → colliders y LOD → exportación GLB → validación estructural glTF → importación con Babylon NullEngine y navegador → preview → registro de licencia y tamaños. Los scripts de tools/blender serán reutilizables y fallarán con salida distinta de cero si falta un objeto o referencia.

Comando objetivo, aún sin script de exportación: `blender --background fuente.blend --python tools/blender/export.py -- --output assets/optimized/`. No ejecutar hasta implementar export.py; no existe en esta fase.

## Entrega por recurso
Conservar .blend, GLB, texturas, preview y manifiesto JSON con id, versión, autor, procedencia, licencia, fecha, unidad, orientación, pivote, materiales, sockets, clips, colliders, LOD, vértices, triángulos y bytes. Incluir permiso de redistribución; no usar un recurso por tener una URL pública.

## Presupuestos provisionales
Personaje remoto: 12 000 triángulos LOD0; mobiliario común: 2 000; atlas de 1024–2048; evitar texturas únicas grandes por objeto. Son presupuestos de partida, no resultados. Instanciar muebles repetidos y compartir materiales. Medir antes de añadir compresión geométrica o KTX2: comparar ahorro, coste de decodificación y compatibilidad.

## Criterio de aceptación
Exportación repetible, rig compartido, colliders separados, clip reproducible, ninguna textura ausente, importación sin errores y preview en Babylon. Conservar fuente y licencia de cada recurso. Fase 0 no acredita ninguno de estos resultados artísticos.

## Encuadre corregido en fase 3
El recurso fuente conserva -Z hacia delante. En la escena de primera persona actual el ancla aplica giro Y de PI y altura Y -0.065 m; ADS Y -0.07 m. Una prueba Babylon verifica Muzzle delante de Hammer tras importar. El ZIP y GLB no cambian. Ver ADR-005 y capturas de evidencia/phase-3.

## Música del menú de inicio
- Archivo: `assets/optimized/audio/home-theme.mp3` (≈ 815 KB, sin recortar). Se reproduce en bucle desde `apps/client/src/game/home-music.ts` mientras el menú principal está en pantalla, al 35 % de volumen, con fundido de 0.4 s al salir.
- Procedencia: tema de apertura de la serie *The Office* (EE. UU.), tomado de la grabación subida al canal de YouTube "The LogoFan2022". **No es un recurso propio ni tiene licencia de uso.** Se puso a petición del equipo para el uso interno entre compañeros de oficina.
- Límite: si el juego llega a publicarse (tienda, sitio abierto o video público), hay que quitarlo o reemplazarlo por una pista propia o con licencia. Ver `KNOWN_ISSUES.md`.
- El navegador no deja sonar audio antes del primer toque o tecla, así que la música empieza con la primera interacción.
- Botón de silencio arriba a la izquierda del menú (`MuteButton` en `HomeMenu.tsx`): apaga y enciende solo la música, no los sonidos de los botones. Al silenciar la canción se pausa y al reactivarla empieza desde el principio. La elección se guarda en `localStorage` (`ow.music-muted.v1`) y se respeta al volver a abrir el juego.

## Sonidos de los botones
- Archivos: `assets/optimized/audio/ui-click.wav` (botón normal) y `ui-start.wav` (botones principales). Los dos son estéreo a 48 kHz, con el silencio inicial recortado y el volumen emparejado (pico 0.70 y 0.85). No hay sonido al pasar el mouse. `ui-page-1.wav` y `ui-page-2.wav` (hoja que pasa, recortados a su parte audible y con pico 0.70) suenan al cambiar de pestaña en el creador de personaje.
- Los reproduce `apps/client/src/game/ui-sounds.ts` con Web Audio. `installUiSounds()` (llamado en `main.tsx`) escucha toda la interfaz: botones, pestañas, desplegables y casillas suenan sin tocar su componente.
- Procedencia: generados con un generador de audio por IA a partir de prompts propios del equipo (sin material de terceros). Verificado en el navegador con clics reales; no se oyeron aquí.
- Límite: dentro de la partida (con el mouse capturado) no suenan.
