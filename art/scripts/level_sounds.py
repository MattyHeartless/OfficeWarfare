"""Sonidos de puertas y ascensor (solo libreria estandar)."""
import os

_dir = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(_dir, "ow2000_sounds.py")).read()
     .split("os.makedirs(OUT")[0])


def creak(rng, sec, f0, f1):
    """Rechinido de bisagra: pulsos cuya frecuencia sube o baja."""
    n = int(sec * SR)
    out, phase = [], 0.0
    for i in range(n):
        t = i / n
        phase += (f0 + (f1 - f0) * t) * (1 + rng.uniform(-0.25, 0.25)) / SR
        pulse = 1.0 if phase % 1 < 0.12 else -0.14
        out.append(pulse * math.sin(math.pi * t))
    return peak_norm(lowpass(highpass(out, 350), 2600))


def door(opening):
    rng = random.Random(71 if opening else 72)
    mix = silence(0.75)
    if opening:
        add(mix, knock(rng, (1800, 3000), 0.004, 700), 0.0, 0.55)
        add(mix, creak(rng, 0.55, 55, 130), 0.07, 0.35)
    else:
        add(mix, creak(rng, 0.45, 120, 60), 0.0, 0.28)
        add(mix, knock(rng, (420, 910, 1650), 0.016, 260), 0.52, 1.0)
        add(mix, knock(rng, (2100, 3400), 0.004, 900), 0.55, 0.4)
    return peak_norm(mix, 0.6)


def elevator():
    """Puertas corredizas."""
    mix = silence(0.9)
    rng = random.Random(73)
    add(mix, scrape(rng, 0.8, 120, 700), 0.0, 0.5)
    add(mix, knock(rng, (300, 720), 0.012, 200), 0.78, 0.6)
    return peak_norm(mix, 0.5)


def ding():
    mix = silence(1.3)
    for at, hz in ((0.0, 1046.5), (0.28, 784.0)):
        n = int(0.9 * SR)
        tone = [math.sin(math.tau * hz * i / SR)
                + 0.35 * math.sin(math.tau * hz * 2.76 * i / SR)
                for i in range(n)]
        add(mix, peak_norm(decay(tone, 0.25, 0.004)), at, 0.6)
    return peak_norm(mix, 0.55)


def motor():
    """Zumbido en bucle: 2 s con frecuencias de ciclo entero."""
    rng = random.Random(74)
    n = 2 * SR
    hiss = lowpass([rng.uniform(-1, 1) for _ in range(n)], 260)
    hiss = peak_norm(hiss)
    return peak_norm([
        math.sin(math.tau * 55 * i / SR) * (0.8 + 0.2 * math.sin(math.tau * i / SR))
        + 0.3 * math.sin(math.tau * 110 * i / SR) + 0.25 * hiss[i]
        for i in range(n)], 0.3)


def button():
    mix = silence(0.2)
    rng = random.Random(75)
    add(mix, knock(rng, (1700, 2600), 0.006, 600), 0.0, 1.0)
    return peak_norm(mix, 0.45)


os.makedirs(OUT, exist_ok=True)
write("puerta_abrir.wav", door(True))
write("puerta_cerrar.wav", door(False))
write("ascensor.wav", elevator())
write("ascensor_llega.wav", ding())
write("ascensor_viaje.wav", motor())
write("boton.wav", button())
