"""Recargas, clic sin balas y manija de carga del OW-M4.

Los golpes caen en los mismos cuadros (60 fps) que las animaciones del GLB.
"""
import os

# reutiliza filtros, knock, scrape y write de los otros scripts
_dir = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(_dir, "ow2000_sounds.py")).read()
     .split("os.makedirs(OUT")[0])


def reload(empty):
    rng = random.Random(15 if empty else 13)
    mix = silence(150 / 60 if empty else 132 / 60)
    # boton y salida del cargador (cuadros 5 a 34)
    add(mix, knock(rng, (2300, 3600), 0.004, 800), frame(8), 0.45)
    add(mix, scrape(rng, 0.26, 500, 2800), frame(12), 0.24)
    # cargador nuevo: roza el pozo, asienta y se le da la palmada
    add(mix, knock(rng, (1500, 2700), 0.005, 600), frame(76), 0.30)
    add(mix, scrape(rng, 0.20, 600, 3200), frame(82), 0.26)
    add(mix, knock(rng, (620, 1180, 2100), 0.014, 420), frame(100), 0.9)
    add(mix, knock(rng, (900, 1700), 0.008, 350), frame(105), 0.35)
    if empty:   # reten del cerrojo y cerrojo al frente (cuadros 118 a 129)
        add(mix, knock(rng, (2100, 3300), 0.004, 900), frame(118), 0.40)
        add(mix, scrape(rng, 0.07, 1000, 4500), frame(123), 0.28)
        add(mix, knock(rng, (880, 1900, 3100, 4600), 0.022, 650),
            frame(128), 1.0)
    return peak_norm(mix, 0.75)


def charge():
    rng = random.Random(17)
    mix = silence(54 / 60)
    add(mix, knock(rng, (2000, 3100), 0.004, 800), frame(6), 0.35)
    add(mix, scrape(rng, 0.25, 900, 4200), frame(8), 0.40)
    add(mix, knock(rng, (1300, 2500, 3900), 0.008, 700), frame(22), 0.55)
    add(mix, scrape(rng, 0.09, 1200, 5000), frame(30), 0.30)
    add(mix, knock(rng, (950, 2050, 3250, 4800), 0.022, 700), frame(35), 1.0)
    return peak_norm(mix, 0.75)


def dry():
    rng = random.Random(19)
    mix = silence(0.2)
    add(mix, knock(rng, (2700, 4200), 0.003, 1200), frame(1), 1.0)
    return peak_norm(mix, 0.5)


os.makedirs(OUT, exist_ok=True)
write("m4_recarga.wav", reload(False))
write("m4_recarga_vacia.wav", reload(True))
write("m4_montar.wav", charge())
write("m4_sin_balas.wav", dry())
