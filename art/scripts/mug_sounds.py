"""Sonidos de la taza granada (solo libreria estandar)."""
import os

# reutiliza filtros y utilidades de los otros scripts
_dir = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(_dir, "ow2000_sounds.py")).read()
     .split("os.makedirs(OUT")[0])


def clink(rng, base, tau):
    """Ceramica: varios modos agudos no armonicos."""
    n = int(tau * 6 * SR)
    modes = [(base * r * rng.uniform(0.97, 1.03), g, tau * d)
             for r, g, d in ((1.0, 1.0, 1.0), (1.63, 0.7, 0.8),
                             (2.41, 0.5, 0.55), (3.37, 0.3, 0.4))]
    out = [sum(g * math.sin(math.tau * f * i / SR) * math.exp(-i / (t * SR))
               for f, g, t in modes) for i in range(n)]
    tick = decay(highpass(noise(n, rng), 3000), 0.0015)
    return peak_norm([a + b * 2.0 for a, b in zip(out, tick)])


def whoosh():
    rng = random.Random(61)
    n = int(0.5 * SR)
    src = noise(n, rng)
    y1 = y2 = 0.0
    out = []
    for i, v in enumerate(src):
        t = i / n
        env = math.sin(math.pi * min(1.0, t * 1.15)) ** 2
        hz = 350 + 2100 * math.sin(math.pi * t) ** 2
        a = 1 - math.exp(-math.tau * hz / SR)
        y1 += a * (v - y1)
        y2 += a * (y1 - y2)
        out.append(y2 * env)
    out = highpass(out, 250)
    return peak_norm(out, 0.6)


def bounce():
    rng = random.Random(62)
    mix = silence(0.35)
    add(mix, clink(rng, 1450, 0.045), 0.0, 0.9)
    low = lowpass(noise(int(0.08 * SR), rng), 500)
    add(mix, peak_norm(decay(low, 0.016, 0.001)), 0.0, 0.7)
    add(mix, clink(rng, 1700, 0.03), 0.11, 0.25)
    return peak_norm(mix, 0.7)


def explode():
    rng = random.Random(63)
    mix = silence(1.5)
    # estallido
    crack = decay(highpass(noise(int(0.03 * SR), rng), 1500), 0.004, 0.0001)
    add(mix, peak_norm(crack), 0.0, 0.9)
    boom = lowpass(lowpass(noise(int(0.8 * SR), rng), 420), 700)
    add(mix, peak_norm(decay(boom, 0.14, 0.003)), 0.002, 1.1)
    add(mix, thump(150, 38, 0.7, 0.13), 0.002, 1.0)
    mix = [math.tanh(s * 1.7) for s in mix]
    # loza rompiendose y pedazos cayendo
    for _ in range(14):
        add(mix, clink(rng, rng.uniform(1700, 4200), rng.uniform(.012, .04)),
            rng.uniform(0.0, 0.07), rng.uniform(0.15, 0.4))
    for _ in range(26):
        at = 0.22 + rng.random() ** 1.6 * 0.85
        add(mix, clink(rng, rng.uniform(1400, 4800), rng.uniform(.006, .025)),
            at, rng.uniform(0.05, 0.25) * (1.2 - at * 0.7))
    # salpicadura de cafe
    splash = lowpass(highpass(noise(int(0.5 * SR), rng), 500), 3200)
    splash = [s * (0.6 + 0.4 * math.sin(i / SR * math.tau * 31))
              for i, s in enumerate(splash)]
    add(mix, peak_norm(decay(splash, 0.12, 0.02)), 0.05, 0.4)
    for _ in range(18):
        drip = peak_norm(decay(lowpass(highpass(noise(int(0.05 * SR), rng),
                                                700), 2400), 0.006, 0.001))
        add(mix, drip, 0.25 + rng.random() * 0.6, rng.uniform(0.06, 0.18))
    fade = int(0.15 * SR)
    for i in range(fade):
        mix[-fade + i] *= 1 - (i + 1) / fade
    return peak_norm(mix, 0.9)


os.makedirs(OUT, exist_ok=True)
write("taza_lanzar.wav", whoosh())
write("taza_golpe.wav", bounce())
write("taza_explota.wav", explode())
