"""Arma la recarga de la bazooka con las tres piezas, a tiempo con la animación (3.5 s).

Uso: python3 tools/asset-pipeline/preparar_sonidos_bazooka.py <carpeta con bazooka_recarga_1..3.wav>
"""
import array, sys, wave

origen = sys.argv[1]
SR = 48000


def carga(n):
    w = wave.open(f"{origen}/bazooka_recarga_{n}.wav")
    assert w.getnchannels() == 1 and w.getframerate() == SR and w.getsampwidth() == 2
    a = array.array("h")
    a.frombytes(w.readframes(w.getnframes()))
    return a


mezcla = [0.0] * int(3.5 * SR)
# (pieza, segundo, volumen, tono): abre el seguro, entra el cohete, asienta (más grave) y cierra.
for n, inicio, volumen, tono in ((1, 0.05, 1.0, 1.0), (2, 1.1, 1.0, 1.0), (3, 2.27, 0.6, 0.6), (3, 2.72, 1.0, 1.0)):
    s, i0 = carga(n), int(inicio * SR)
    for i in range(int(len(s) / tono)):
        if i0 + i >= len(mezcla):
            break
        p = i * tono
        k = int(p)
        b = s[k + 1] if k + 1 < len(s) else 0
        mezcla[i0 + i] += (s[k] + (b - s[k]) * (p - k)) * volumen
g = min(1.0, 29000 / max(abs(x) for x in mezcla))
out = wave.open("assets/optimized/weapons/ow-bazooka/reload.wav", "wb")
out.setnchannels(1)
out.setsampwidth(2)
out.setframerate(SR)
out.writeframes(array.array("h", (int(x * g) for x in mezcla)).tobytes())
out.close()
