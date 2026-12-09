"""Sonidos de la pistola OW-2000 (solo libreria estandar).

Disparo (3 variantes), clic sin balas y las dos recargas, con los golpes en
los mismos instantes que las animaciones del GLB (60 cuadros por segundo).
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
# reutiliza filtros y utilidades del M4 (todo lo anterior a su disparo)
exec(open(os.path.join(HERE, "m4_sounds.py")).read().split("def shot(")[0])
exec("def write" + open(os.path.join(HERE, "m4_sounds.py")).read()
     .split("def write")[1].split("os.makedirs")[0])


def shot(seed):
    rng = random.Random(seed)
    v = lambda base: base * rng.uniform(0.94, 1.06)
    mix = silence(0.55)
    crack = decay(highpass(noise(int(0.025 * SR), rng), v(1200)), 0.0028,
                  0.00008)
    add(mix, peak_norm(crack), 0.0, 0.85)
    blast = lowpass(highpass(noise(int(0.22 * SR), rng), 220), v(2000))
    add(mix, peak_norm(decay(blast, v(0.024), 0.0004)), 0.0006, 1.2)
    body = lowpass(lowpass(noise(int(0.25 * SR), rng), v(700)), 1100)
    add(mix, peak_norm(decay(body, v(0.040), 0.0015)), 0.0015, 0.75)
    add(mix, thump(v(210), v(75), 0.22, v(0.034)), 0.001, 0.75)
    mix = [math.tanh(s * 1.9) for s in mix]
    # corredera atras y adelante, como en la animacion Fire
    add(mix, ping((v(1850), v(3100), v(4700)), 0.007, rng), v(0.067), 0.17)
    add(mix, ping((v(1400), v(2600), v(3900)), 0.009, rng), v(0.145), 0.22)
    dry = list(mix[:int(0.07 * SR)])
    for at, gain, hz in ((0.012, 0.26, 3500), (0.021, 0.20, 2600),
                         (0.034, 0.14, 2000)):
        add(mix, lowpass(dry, hz), v(at), gain)
    tail = lowpass(highpass(noise(int(0.52 * SR), rng), 150), 1700)
    add(mix, peak_norm(decay(tail, v(0.095), 0.015)), 0.018, 0.12)
    fade = int(0.05 * SR)
    for i in range(fade):
        mix[-fade + i] *= 1 - (i + 1) / fade
    return peak_norm(mix, 0.89)


def knock(rng, freqs, tau, body_hz):
    """Golpe mecanico: timbre metalico mas un cuerpo sordo."""
    out = silence(0.12)
    add(out, ping(freqs, tau, rng), 0.0, 0.8)
    low = lowpass(noise(int(0.08 * SR), rng), body_hz)
    add(out, peak_norm(decay(low, tau * 2.2, 0.0006)), 0.0, 0.7)
    return out


def scrape(rng, sec, lo, hi):
    """Roce del cargador dentro de la empunadura."""
    x = lowpass(highpass(noise(int(sec * SR), rng), lo), hi)
    n = len(x)
    return peak_norm([s * math.sin(math.pi * i / n) *
                      (0.7 + 0.3 * math.sin(i / SR * math.tau * 55))
                      for i, s in enumerate(x)])


def frame(f):
    return f / 60


def reload(empty):
    rng = random.Random(5 if empty else 3)
    mix = silence(1.67)
    # boton y salida del cargador (cuadros 8 a 22)
    add(mix, knock(rng, (2600, 4100), 0.004, 900), frame(7), 0.45)
    add(mix, scrape(rng, 0.20, 600, 3200), frame(9), 0.22)
    # cargador nuevo entrando (cuadros 55 a 73)
    add(mix, knock(rng, (1900, 3300), 0.004, 700), frame(55), 0.30)
    add(mix, scrape(rng, 0.17, 700, 3600), frame(60), 0.24)
    add(mix, knock(rng, (780, 1450, 2500), 0.012, 520), frame(73), 0.85)
    if empty:   # reten y corredera al frente (cuadros 82 a 91)
        add(mix, knock(rng, (2400, 3800), 0.004, 1000), frame(83), 0.35)
        add(mix, scrape(rng, 0.08, 1200, 5000), frame(85), 0.25)
        add(mix, knock(rng, (1150, 2350, 3700, 5200), 0.016, 800),
            frame(90), 0.9)
    return peak_norm(mix, 0.75)


def dry_fire():
    rng = random.Random(9)
    mix = silence(0.2)
    add(mix, knock(rng, (3100, 4600), 0.003, 1400), frame(1), 1.0)
    return peak_norm(mix, 0.5)


os.makedirs(OUT, exist_ok=True)
for i, seed in enumerate((101, 202, 303), 1):
    write(f"pistola_disparo_{i}.wav", shot(seed))
write("pistola_sin_balas.wav", dry_fire())
write("pistola_recarga.wav", reload(False))
write("pistola_recarga_vacia.wav", reload(True))
