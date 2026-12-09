# ADR-004 · Primer GLB de equipamiento

Fecha: 2026-12-08. Estado: adoptada por solicitud expresa del usuario.

## Contexto
El usuario entregó un ZIP de modelo generado con Blender para usar como arma inicial. Incluye OW2000.glb, texturas WebP, cuatro clips, un preview y documentación de un visor Three.js. El proyecto usa Babylon y todavía no implementa combate.

## Decisión
Conservar ZIP y fuente exportada, copiar GLB byte a byte a optimized y registrar hash/metadatos/procedencia. Mantener OW-2000 como nombre del recurso, tal como aparece en su documentación. Añadir @babylonjs/loaders 9.39.0, verificado compatible con core 9.39.0; cargar GLB mediante API modular LoadAssetContainerAsync y registro dinámico de loaders. No ejecutar el visor ni incorporar Three.js.

Catálogo de datos por ID en game-config y mapa de URLs de Vite en cliente. WeaponModel posee escena/cámara/iluminación locales, añade el AssetContainer antes de parentarlo al ancla y libera todo al salir. Un segundo pase con profundidad propia evita que la geometría del mundo recorte el modelo. La orientación usa conversión glTF nativa de Babylon y encuadre configurable.

Las animaciones se muestrean por tiempo real de render, incluidas vistas de menú a 15 FPS, conservando pose final y permitiendo reset. El inspector solo existe en desarrollo; el pase visual se dibuja al jugar o abrirlo. El modelo no decide inventario, disparos, impactos o daño. No se añade lógica de armas o autoridad de combate como efecto secundario de importar el recurso.

## Consecuencias y validación
Fuente .blend y manos no incluidas, pendientes de recursos futuros. No se afirma optimización geométrica extra o validación oficial glTF. La importación NullEngine valida estructura sin materiales; un navegador real verifica WebP, clips, pose final, reset y ausencia de solicitudes externas. Build y regresiones verifican integración. Preservar evidencia previa de fase 2 y guardar esta entrega separadamente.
