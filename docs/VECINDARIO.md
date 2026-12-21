# Vecindario Los Godines

Estado (21 de diciembre): conectado al juego, para Todos contra todos.

## Cómo se genera e importa

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/scripts/vecindario_build.py
```

```bash
node tools/asset-pipeline/import_vecindario.mjs art/export
```

Con `OW_SIN_VISTAS=1` delante del primer comando no se dibujan las vistas previas y tarda mucho menos. `vecindario-data.ts` lo escribe el segundo comando: no se edita a mano.

## Qué tiene

- Plano de 144 x 108 m: calles, farolas, autos, parque y cielo.
- 9 casas con puertas que abren, muebles, azotea con escalera y sótano.
- Edificio de 7 pisos con escalera, elevador de 8 paradas, 88 cristales que se rompen con bala, golpe o taza, y helipuerto de 20 x 20 m sobre la azotea con el Mi-24 posado.
- El Mi-24 (`art/models/OWMi24.glb`, nodo `Helicoptero`) todavía no vuela: es adorno con choque.

## Cuidado al cambiar muebles

- `strip()` devuelve `(x0, y0, x1, y1)`: úsalo con `hs(material, rect, z0, z1)`, no con `hb` (hb pide `x0, y0, z0, x1, y1, z1`).
- Exporta con `root.children_recursive`; si no, la cabina y el helicóptero salen vacíos.
- `tests/unit/vecindario.test.ts` camina desde la planta baja hasta el helipuerto: si un mueble tapa la escalera, falla.

## Falta

- Volar el helicóptero y sus ametralladoras.
- Prop Hunt (versión sin muebles).
- Sonido de cristal roto (`assets/optimized/environments/office-tower/sonidos/cristal_roto.wav`; el juego ya lo busca).
- Medir el rendimiento en un navegador normal.
