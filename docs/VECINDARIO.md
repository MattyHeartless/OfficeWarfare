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
- Edificio de 7 pisos con escalera, elevador de 8 paradas, 88 cristales que se rompen con bala, golpe o taza, y helipuerto de 20 x 20 m sobre la azotea.
- El edificio es **el de oficinas** (30 x 20 m, seis pisos), adaptado con `art/scripts/torre_vecindario_build.py`: entrada desde la calle, escalera y elevador hasta la azotea, helipuerto y ventanas rompibles. Sale en `torre.glb` + `torre.json`; el importador junta sus datos con los del mapa. Reemplaza a la torre de siete pisos anterior.
- Llave del helicóptero (Vecindario): aparece tirada en un punto al azar, a 20 m o más del aparato; se recoge caminando encima y sin ella no enciende. Si quien la trae muere o sale, se cae ahí (pilotando, a un lado). Tirada 60 s, cambia de lugar. Cambia cada partida. Protocolo 41 (reiniciar el servidor).
- Mi-24 piloteable (`assets/optimized/vehicles/mi24/`): E para subir, W/S y A/D, Espacio sube, C baja, el ratón gira, inclina y apunta, clic dispara. E baja en cualquier momento: en el aire saltas, el aparato se apaga, cae y explota (daña a quien esté cerca, menos a quien saltó) y reaparece en el helipuerto a los 15 s. Tiene 2500 de blindaje (`heliConfig.health`): todas las armas, el teclado y la taza le hacen daño; a la mitad echa humo y en cero cae y explota. Si nadie lo toca 45 s, se repara. La bazooka queda pendiente de modelar: bastará con llamar `environment.vehicle(...).damage(...)`. En este mapa las caídas de más de 4 m hacen daño (`fallConfig`).

## Cuidado al cambiar muebles

- `strip()` devuelve `(x0, y0, x1, y1)`: úsalo con `hs(material, rect, z0, z1)`, no con `hb` (hb pide `x0, y0, z0, x1, y1, z1`).
- Exporta con `root.children_recursive`; si no, la cabina y el helicóptero salen vacíos.
- `tests/unit/vecindario.test.ts` camina desde la planta baja hasta el helipuerto: si un mueble tapa la escalera, falla.

## Falta

- Helicóptero: no tiene vida propia (a quien pilota sí se le puede disparar), los bots no lo usan y no se ha probado con dos personas en línea.
- Prop Hunt (versión sin muebles).
- Medir el rendimiento en un navegador normal.
