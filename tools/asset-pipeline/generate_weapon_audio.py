"""Efecto original de videojuego: PCM mono, sin grabaciones externas."""
from pathlib import Path
import hashlib
import json
import math
import random
import struct
import wave

root = Path(__file__).resolve().parents[2]
rate, duration, seed = 44100, 0.32, 2000
rng = random.Random(seed)
samples = []
low, previous_noise = 0.0, 0.0
for i in range(round(rate * duration)):
    t = i / rate
    noise = rng.uniform(-1, 1)
    low += 0.12 * (noise - low)
    crack = (noise - previous_noise * 0.65) * math.exp(-t / 0.009)
    body = math.sin(2 * math.pi * (125 * t + 4 * (1 - math.exp(-t * 50)))) * math.exp(-t / 0.027)
    tail = low * math.exp(-t / 0.055)
    attack = min(1.0, t / 0.0004)
    samples.append((crack * 0.9 + body * 0.45 + tail * 0.55) * attack)
    previous_noise = noise
# Reflexiones cortas estilizadas, mezcladas desde una copia para no realimentar.
dry = samples[:]
for delay, gain in [(0.026, 0.17), (0.049, 0.08)]:
    offset = round(delay * rate)
    for i in range(offset, len(samples)):
        samples[i] += dry[i - offset] * gain
mean = sum(samples) / len(samples)
samples = [s - mean for s in samples]
peak = max(abs(s) for s in samples)
samples = [s / peak * 0.9 * min(1.0, (duration - i / rate) / 0.02) for i, s in enumerate(samples)]
target = root / 'assets/optimized/weapons/ow-2000/fire.wav'
with wave.open(str(target), 'wb') as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(rate)
    output.writeframes(b''.join(struct.pack('<h', round(max(-1, min(1, s)) * 32767)) for s in samples))
metadata = {'id': 'ow-2000-fire', 'source': 'tools/asset-pipeline/generate_weapon_audio.py',
            'provenance': 'Original procedural game sound; no external recordings',
            'sampleRate': rate, 'channels': 1, 'bits': 16, 'durationSeconds': duration, 'seed': seed,
            'peak': max(abs(s) for s in samples), 'rms': math.sqrt(sum(s*s for s in samples)/len(samples)),
            'sha256': hashlib.sha256(target.read_bytes()).hexdigest()}
(root / 'assets/source/weapons/ow-2000/audio.json').write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')
print(json.dumps(metadata))
