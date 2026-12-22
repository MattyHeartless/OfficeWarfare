"""Cabina del ascensor (un solo objeto que viaja) y sus botones.

Se ejecuta dentro de level_build.py. Coordenadas de Blender; el hueco ocupa
x 12..15, y -2..2 en todos los pisos.
"""
BTN_W, BTN_H = 0.34, 0.2125
LIFT_FLOORS = 7 if globals().get("VEC") else 6   # en el Vecindario también llega a la azotea
CAB_BUTTONS = [(k, 1.45 + (-0.19 if k % 2 == 0 else 0.19), 1.02 + (k // 2) * 0.25)
               for k in range(LIFT_FLOORS)]          # (piso, y, z del centro)
CALL_Y, CALL_Z = 1.42, 1.18


def cabin():
    state["floor"], state["z"] = "cab", 0.0
    box("metal_oscuro", 13.45, 0, -0.1, 2.65, 3.78, 0.106)       # piso
    box("alfombra_roja", 13.45, 0, 0.006, 2.1, 2.6, 0.004)
    for y in (-1.88, 1.88):
        box("madera", 13.45, y, 0, 2.55, 0.02, 2.9)
        box("metal", 13.45, y * 0.975, 0.95, 2.3, 0.05, 0.06)    # pasamanos
    box("madera", 14.74, 0, 0, 0.03, 3.76, 2.9)
    box("vidrio", 14.715, 0, 1.05, 0.01, 2.4, 1.4)               # espejo
    box("metal", 14.68, 0, 0.95, 0.05, 3.4, 0.06)
    box("blanco", 13.45, 0, 2.9, 2.65, 3.78, 0.05)
    box("luz", 13.45, 0, 2.88, 1.2, 1.2, 0.02)
    for y in (-1.43, 1.43):                                      # frente
        box("metal", 12.19, y, 0, 0.02, 0.9, 2.9)
    box("metal", 12.19, 0, 2.4, 0.02, 2.0, 0.5)
    box("plastico_negro", 12.205, 1.45, 0.86, 0.01, 0.8, 0.82 if LIFT_FLOORS == 6 else 1.07)   # botonera
    for k, y, z in CAB_BUTTONS:
        sign("b%d" % (k + 1), 12.213, y, z, "+x", BTN_W)
    sign("capacidad", 12.205, -1.45, 1.6, "+x", 0.7)


def shaft_floor():
    """Lo que cada piso tiene alrededor de la cabina."""
    solid(14.7, -1.9, 0, 15.0, 1.9, 3.4)
    for y0, y1 in ((-1.9, -1.0), (1.0, 1.9)):
        solid(12.1, y0, 0, 12.21, y1, 3.4)
    box("plastico_negro", 11.885, 0, 2.48, 0.03, 0.6, 0.28)      # indicador
    box("metal", 11.875, CALL_Y, 0.98, 0.05, 0.44, 0.4)          # llamar
    sign("llamar", 11.845, CALL_Y, CALL_Z, "-x", BTN_W)


def elevator_data():
    """Datos para nivel.js, en coordenadas de three.js."""
    buttons = [{"tipo": "cabina", "piso": k, "pos": [12.213, z, -y],
                "normal": [1, 0, 0]} for k, y, z in CAB_BUTTONS]
    buttons += [{"tipo": "llamar", "piso": n,
                 "pos": [11.845, n * FH + CALL_Z, -CALL_Y],
                 "normal": [-1, 0, 0]} for n in range(LIFT_FLOORS)]
    return {
        "nodo": "Cabina",
        "interior": [12.21, -1.87, 14.7, 1.87],      # minX, minZ, maxX, maxZ
        "botones": buttons, "tamanoBoton": [BTN_W, BTN_H],
        "indicadorCabina": [12.205, 2.64, 0],
        "indicadores": [[11.865, n * FH + 2.62, 0] for n in range(LIFT_FLOORS)],
    }
