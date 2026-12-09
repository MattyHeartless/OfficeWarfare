# Arte de Office Warfare

Fuentes de Blender de los modelos del juego (probado con Blender 5.3).

- `blender/`: archivos `.blend` editables.
- `scripts/`: generan modelos, animaciones y exportan los GLB. Suponen que el repo está en `~/Documents/codeprojects/OfficeWarfare`; si está en otro lado, cambia la ruta al inicio del script.
- `export/`: GLB exportados. El juego usa sus propias copias en `assets/optimized/`.
- `textures/`, `preview/`: texturas y visor de la explosión de café.

Personaje del juego (piezas nuevas, chaleco y muertes):

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/scripts/char_todo_export.py
