"""Plano del mapa «Corre por tu nómina» (Python puro, sin Blender).

Lo usan dos cosas: `python3 -I art/scripts/nomina_layout.py` escribe los datos del juego
(`packages/game-config/src/nomina-data.ts`) y el script de Blender (`nomina_build.py`) dibuja el escenario con los mismos números.
Coordenadas del juego: x ancho, y arriba, z largo (la meta queda en z positivo). No edites nomina-data.ts a mano.
Los obstáculos son los objetos que ya existen (props.glb, catálogo de Prop Hunt): solo se reparten.
"""
import json
import math
import random
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
ANCHO = 80.0          # de barda a barda
SALIDA_Z = 3.0        # línea de salida
META_Z = 230.0        # línea de meta
FONDO_Z = 250.0       # barda del fondo
ATRAS_Z = -8.0        # barda de atrás
ALTO_BARDA = 16.0     # bardas muy altas
VENTANA = (12.0, 14.6)  # altura de los huecos cuadrados de los francotiradores
HUECO = 2.6           # lado de cada hueco
MINO = {"x": 0.0, "z": 242.0, "escala": 3.5}  # de espaldas a los jugadores al cantar


def catalogo():
    texto = (RAIZ / "packages/game-config/src/prop-hunt-data.ts").read_text()
    datos = json.loads(texto[texto.index("= ", texto.index("export const propData")) + 2:].rstrip().rstrip(";"))
    return {p["id"]: p for p in datos["props"] if not p["id"].startswith("b_")}


def aparicion(i):
    """32 lugares en dos filas detrás de la línea de salida."""
    columna, fila = i % 16, i // 16
    return [round(-18.75 + columna * 2.5, 2), 0.0, round(1.4 - fila * 2.2, 2)]


def obstaculos():
    """Reparte muchos objetos del catálogo, sin pisarse, dejando libres la salida y la meta."""
    cat = catalogo()
    ids = [i for i, p in cat.items() if p["lugar"] != "colgado" and p["tam"][1] >= 0.7 and i not in ("escoba", "trapeador", "cono_mojado")]
    grandes = [i for i in ids if max(cat[i]["tam"][0], cat[i]["tam"][2]) >= 1.3]
    azar = random.Random(20241211)
    puestos, intentos = [], 0
    while len(puestos) < 320 and intentos < 60000:
        intentos += 1
        i = azar.choice(grandes if azar.random() < 0.4 else ids)
        yaw = azar.choice([0.0, math.pi / 2, math.pi, -math.pi / 2])
        w, _, d = cat[i]["tam"]
        mx, mz = (w, d) if yaw in (0.0, math.pi) else (d, w)
        mx, mz = max(mx, 0.36), max(mz, 0.36)
        x = azar.uniform(-ANCHO / 2 + 2 + mx / 2, ANCHO / 2 - 2 - mx / 2); z = azar.uniform(SALIDA_Z + 8, META_Z - 8)
        if any(abs(x - o["x"]) < (mx + o["mx"]) / 2 + 2.2 and abs(z - o["z"]) < (mz + o["mz"]) / 2 + 2.2 for o in puestos): continue
        puestos.append({"id": i, "x": round(x, 2), "z": round(z, 2), "yaw": round(yaw, 4), "mx": mx, "mz": mz, "alto": cat[i]["tam"][1]})
    return puestos


def canones():
    """Un cañón por hueco: en las dos bardas largas cada 12 m, y en la del fondo. Apuntan hacia adentro."""
    c = []
    for z in range(8, int(META_Z) + 8, 12):
        c.append([-ANCHO / 2, 13.3, float(z), 1.0, 0.0]); c.append([ANCHO / 2, 13.3, float(z), -1.0, 0.0])
    for x in range(-30, 31, 12): c.append([float(x), 13.3, FONDO_Z, 0.0, -1.0])
    return c


def colisiones(props):
    mitad = ANCHO / 2
    cajas = [[-mitad, -0.2, ATRAS_Z, mitad, 0.0, FONDO_Z]]  # piso
    cajas += [[-mitad - 1.0, 0.0, ATRAS_Z, -mitad, ALTO_BARDA, FONDO_Z], [mitad, 0.0, ATRAS_Z, mitad + 1.0, ALTO_BARDA, FONDO_Z],
              [-mitad, 0.0, ATRAS_Z - 1.0, mitad, ALTO_BARDA, ATRAS_Z], [-mitad, 0.0, FONDO_Z, mitad, ALTO_BARDA, FONDO_Z + 1.0]]
    for o in props:
        cajas.append([o["x"] - o["mx"] / 2, 0.0, o["z"] - o["mz"] / 2, o["x"] + o["mx"] / 2, o["alto"], o["z"] + o["mz"] / 2])
    r = 1.6 * MINO["escala"] / 3.5
    cajas.append([MINO["x"] - r, 0.0, MINO["z"] - r, MINO["x"] + r, 9.0, MINO["z"] + r])  # Omino-Pal no se atraviesa
    return [[round(v, 3) for v in caja] for caja in cajas]


def datos():
    props = obstaculos()
    return {
        "ancho": ANCHO, "salidaZ": SALIDA_Z, "metaZ": META_Z, "fondoZ": FONDO_Z, "atrasZ": ATRAS_Z, "altoBarda": ALTO_BARDA,
        "ventana": list(VENTANA), "hueco": HUECO, "mino": MINO, "canones": canones(),
        "apariciones": [aparicion(i) for i in range(32)], "colisiones": colisiones(props),
        "obstaculos": [{k: o[k] for k in ("id", "x", "z", "yaw")} for o in props],
    }


if __name__ == "__main__":
    d = datos()
    destino = RAIZ / "packages/game-config/src/nomina-data.ts"
    destino.write_text("// Generado por art/scripts/nomina_layout.py. No lo edites a mano.\nexport const nominaData = " + json.dumps(d, separators=(",", ":")) + " as const;\n")
    print("Escrito", destino.name, len(d["colisiones"]), "colisiones,", len(d["obstaculos"]), "obstáculos,", len(d["canones"]), "cañones")
