# Recursos

Edificio suministrado en `scenario/officewarfareScene.zip`: fuente en `source/environments/office-tower`, GLB/WAV de ejecución en `optimized/environments/office-tower`, datos compartidos generados por `tools/asset-pipeline/import_map.py`. Se conservan hash y procedencia, sin ejecutar el visor Three.js ni modificar el ZIP. No se suministró fuente .blend.

Fuentes suministradas en source/{characters,weapons,environments,animations}; exportaciones de ejecución en optimized. El primer modelo incorporado es OW-2000: fuente entregada en source/weapons/ow-2000 y copia GLB para el juego en optimized/weapons/ow-2000. No se entregó un .blend dentro del ZIP. Cada recurso conserva procedencia, metadatos y preview según docs/ASSET_PIPELINE.md.

LICENSES.json registra procedencia y autorización de uso de los recursos suministrados; no concede una licencia al código del proyecto. El ZIP original permanece en assets/weapons.
