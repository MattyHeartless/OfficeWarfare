"""Sintetiza el disparo del OW-M4 (solo libreria estandar).

Capas: chasquido supersonico, estallido de la boca, golpe grave, cerrojo y
reverberacion de oficina. Genera 3 variantes y una rafaga de muestra.
"""
import math
import os
import random
import struct
import sys
import wave

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else "."


def silence(sec):
    return [0.0] * int(SR * sec)


def noise(n, rng):
    return [rng.uniform(-1, 1) for _ in range(n)]


def lowpass(x, hz):
    a = 1 - math.exp(-math.tau * hz / SR)
    y, out = 0.0, []
    for v in x:
        y += a * (v - y)
        out.append(y)
    return out


def highpass(x, hz):
    return [v - low for v, low in zip(x, lowpass(x, hz))]


def decay(x, tau, attack=0.0002):
    return [v * min(1.0, i / (attack * SR)) * math.exp(-i / (tau * SR))
            for i, v in enumerate(x)]


def add(dst, src, at=0.0, gain=1.0):
    start = int(at * SR)
    for i, v in enumerate(src):
        if start + i >= len(dst):
            break
        dst[start + i] += v * gain


def peak_norm(x, peak=1.0):
    m = max(abs(v) for v in x) or 1.0
    return [v * peak / m for v in x]


def thump(f0, f1, sec, tau):
    phase, out = 0.0, []
    for i in range(int(sec * SR)):
        t = i / SR
        phase += math.tau * (f1 + (f0 - f1) * math.exp(-t / 0.025)) / SR
        out.append(math.sin(phase))
    return decay(out, tau, 0.001)


def ping(freqs, tau, rng):
    n = int(tau * 6 * SR)
    tone = [sum(math.sin(math.tau * f * i / SR) for f in freqs) / len(freqs)
            for i in range(n)]
    hit = highpass(noise(n, rng), 2500)
    return decay([t * 0.7 + h * 0.5 for t, h in zip(tone, hit)], tau)


def shot(seed):
    rng = random.Random(seed)
    v = lambda base: base * rng.uniform(0.93, 1.07)
    mix = silence(0.75)

    crack = decay(highpass(noise(int(0.03 * SR), rng), v(1800)), 0.0022,
                  0.00005)
    add(mix, peak_norm(crack), 0.0, 1.0)
    blast = lowpass(highpass(noise(int(0.30 * SR), rng), 160), v(2600))
    add(mix, peak_norm(decay(blast, v(0.032), 0.0004)), 0.0007, 1.25)
    body = lowpass(lowpass(noise(int(0.35 * SR), rng), v(520)), 900)
    add(mix, peak_norm(decay(body, v(0.065), 0.002)), 0.002, 0.9)
    add(mix, thump(v(190), v(52), 0.35, v(0.055)), 0.001, 0.85)
    # saturacion: da la compresion de un disparo grabado de cerca
    mix = [math.tanh(s * 2.1) for s in mix]

    # cerrojo: atras y adelante, igual que la animacion Fire
    add(mix, ping((v(2150), v(3380), v(5100)), 0.006, rng), v(0.033), 0.16)
    add(mix, ping((v(1620), v(2900), v(4300)), 0.008, rng), v(0.078), 0.20)

    # rebotes cortos en paredes y cola difusa (interior)
    dry = list(mix[:int(0.09 * SR)])
    for at, gain, hz in ((0.013, 0.30, 3500), (0.023, 0.24, 2800),
                         (0.037, 0.19, 2200), (0.058, 0.13, 1700)):
        add(mix, lowpass(dry, hz), v(at), gain)
    tail = lowpass(highpass(noise(int(0.72 * SR), rng), 120), 1500)
    add(mix, peak_norm(decay(tail, v(0.14), 0.02)), 0.02, 0.17)

    fade = int(0.06 * SR)
    for i in range(fade):
        mix[-fade + i] *= 1 - (i + 1) / fade
    return peak_norm(mix, 0.89)


def write(name, x):
    with wave.open(os.path.join(OUT, name), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(struct.pack("<%dh" % len(x),
                                  *(int(s * 32767) for s in x)))


os.makedirs(OUT, exist_ok=True)
shots = [shot(seed) for seed in (11, 23, 47)]
for i, s in enumerate(shots, 1):
    write(f"m4_disparo_{i}.wav", s)

burst = silence(1.6)
for i in range(7):
    add(burst, shots[i % 3], i * 0.1)
write("m4_rafaga_muestra.wav", peak_norm(burst, 0.89))
