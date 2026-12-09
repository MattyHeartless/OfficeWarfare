
## Sonidos
En `sonidos/` (mono 44.1 kHz):

| Archivo | Reproducir junto con |
|---|---|
| `pistola_disparo_1/2/3.wav` | `Fire` o `FireLast` (una variante al azar) |
| `pistola_recarga.wav` | `Reload` (ya va sincronizado, reproducir al empezar) |
| `pistola_recarga_vacia.wav` | `ReloadEmpty` (igual) |
| `pistola_sin_balas.wav` | al apretar el gatillo sin balas |

```js
const ctx = new AudioContext();
const load = async (name) => ctx.decodeAudioData(
  await (await fetch(`sonidos/${name}.wav`)).arrayBuffer());

const shots = await Promise.all([1, 2, 3].map(i => load(`pistola_disparo_${i}`)));
const reload = await load("pistola_recarga");
const reloadEmpty = await load("pistola_recarga_vacia");
const dry = await load("pistola_sin_balas");

function playSound(buffer, volume = 0.6) {
  ctx.resume();                       // el navegador exige un clic previo
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(ctx.destination);
  src.start();
}
// playSound(shots[Math.floor(Math.random() * 3)]) junto con play("Fire")
```
