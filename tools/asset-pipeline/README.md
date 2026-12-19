# Importación y validación de recursos

`py tools/asset-pipeline/import_weapon.py` importa el ZIP OW-2000 predeterminado. Lee archivos concretos, excluye __MACOSX y no ejecuta HTML o scripts del paquete. Valida cabecera GLB 2.0, ausencia de buffers/imágenes externos y registra hash, geometría, materiales, clips y sockets en inspection.json. Copia el GLB sin diezmar/recomprimir.

Otro paquete: `py tools/asset-pipeline/import_weapon.py 'assets/weapons/nuevo.zip' --id nuevo-modelo --model NuevoModelo.glb`.

La prueba tests/integration/weapon-asset.test.ts importa el GLB real en Babylon NullEngine omitiendo materiales (Node no decodifica WebP). tests/e2e/weapon-model.spec.ts verifica texturas, cuatro clips, pose final y ausencia de peticiones externas en navegador. No se declara validación con Khronos Validator o exportación automatizada Blender todavía; el pipeline completo sigue en fase 5.

## Edificio aportado
Desde la raiz: `py tools/asset-pipeline/import_map.py`. Conserva el ZIP y valida GLB, cajas y clips antes de generar datos compartidos. No ejecuta nivel.js o visor.html ni necesita Three.js/Blender para correr el juego. Ver docs/adr/006-imported-building-map.md y docs/ASSET_PIPELINE.md.

Obstáculos móviles de «Corre por tu nómina»: `node tools/asset-pipeline/import_obstaculos_nomina.mjs <carpeta obstaculos-nomina>`. Copia los .glb a assets/optimized/environments/nomina/obstaculos y genera packages/game-config/src/nomina-obstaculos-data.ts (zonas de golpe por cuadro). No ejecuta scripts ni visores del paquete.
