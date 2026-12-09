"""Sonidos de prop hunt (solo libreria estandar). Uso: python3 x.py carpeta"""
import os

_dir = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(_dir, "ow2000_sounds.py")).read()
     .split("os.makedirs(OUT")[0])


def tone(hz0, hz1, sec, shape=0.12):
    out, ph = [], 0.0
    n = int(sec * SR)
    for i in range(n):
        ph += math.tau * (hz0 + (hz1 - hz0) * i / n) / SR
        out.append(math.sin(ph) + 0.3 * math.sin(2 * ph))
    return peak_norm(decay(out, shape, 0.004))


def transformar():
    rng = random.Random(81)
    mix = silence(0.6)
    add(mix, scrape(rng, 0.35, 300, 2400), 0.0, 0.6)
    add(mix, tone(300, 900, 0.3, 0.2), 0.05, 0.5)
    add(mix, knock(rng, (500, 900), 0.02, 200), 0.3, 0.7)
    return peak_norm(mix, 0.6)


def encontrado():
    mix = silence(0.9)
    for at, hz in ((0.0, 523.25), (0.12, 659.25), (0.24, 784.0),
                   (0.36, 1046.5)):
        add(mix, tone(hz, hz, 0.4, 0.14), at, 0.6)
    return peak_norm(mix, 0.55)


def grapadora():
    rng = random.Random(82)
    mix = silence(0.5)
    for at in (0.0, 0.22):
        add(mix, knock(rng, (1300, 2700, 4100), 0.007, 600), at, 1.0)
        add(mix, knock(rng, (350, 700), 0.012, 250), at + 0.045, 0.7)
    return peak_norm(mix, 0.6)


def telefono():
    mix = silence(1.1)
    for start in (0.0, 0.55):
        for k in range(10):
            add(mix, tone(1400 if k % 2 else 1100, 1400 if k % 2 else 1100,
                          0.045, 0.3), start + k * 0.035, 0.5)
    return peak_norm(mix, 0.45)


os.makedirs(OUT, exist_ok=True)
write("transformar.wav", transformar())
write("encontrado.wav", encontrado())
write("delator_grapadora.wav", grapadora())
write("delator_telefono.wav", telefono())
