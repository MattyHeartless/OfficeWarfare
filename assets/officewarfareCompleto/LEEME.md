# Office Warfare · Paquete completo

Todos los modelos, animaciones, sonidos, módulos de ejemplo y reglas del juego (three.js).

## Verlo

Desde **esta carpeta**:

```bash
python3 -m http.server 8000
```

Abrir `http://localhost:8000/` (necesita internet: three.js se carga desde jsdelivr).

## Contenido

| Carpeta | Qué trae | Documentación |
|---|---|---|
| `REGLAS.md` | Reglas, modos y números del juego | |
| `escenario/` | Edificio de 6 pisos, puertas, ascensor, colisiones (`nivel.js`) | `escenario/LEEME.md` |
| `prophunt/` | Edificio vacío, 45 objetos, reparto al azar y disfraces (`prophunt.js`) | `prophunt/LEEME.md` |
| `personaje/` | Godín con esqueleto y animaciones, piezas del cuerpo, Crear personaje | `personaje/LEEME.md` |
| `armas/pistola`, `armas/m4`, `armas/taza` | Modelos animados y sonidos | cada una tiene su `LEEME.md` |

`prophunt/` usa `escenario/nivel.js` y `personaje/`: conservar la estructura de carpetas.

## Orden sugerido para integrarlo

1. Escenario: cargar, caminar, puertas y ascensor.
2. Personaje y Crear personaje.
3. Armas: disparo, recarga, daño.
4. Multijugador (ver la tabla de sincronización en `REGLAS.md`).
5. Modo Shooter (rondas y marcador).
6. Modo Prop Hunt.

## Lo que falta

- Todo el multijugador, el servidor, los menús, el marcador y la lógica de rondas.
- Animación de caer eliminado, recarga con las manos y caminar de lado.
- Modelo de la caja de munición.
