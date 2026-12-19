// Genera por código los sonidos de los obstáculos móviles de «Corre por tu nómina» (obra propia, sin grabaciones de terceros).
// Uso: node tools/asset-pipeline/generar_sonidos_obstaculos.mjs  ->  assets/optimized/effects/obstaculos/*.wav (mono, 44.1 kHz, 16 bits)
import fs from 'node:fs';
const sr = 44100, out = 'assets/optimized/effects/obstaculos';
fs.mkdirSync(out, { recursive: true });
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const make = (seconds, fn) => { const n = Math.floor(seconds * sr), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / sr, i / n); return a; };
const lowpass = (a, cutoff) => { const k = 1 - Math.exp(-2 * Math.PI * cutoff / sr); let y = 0; return a.map(x => (y += (x - y) * k)); };
const mix = (...tracks) => { const n = Math.max(...tracks.map(t => t.length)), o = new Float32Array(n); for (const t of tracks) for (let i = 0; i < t.length; i++) o[i] += t[i]; return o; };
const delay = (a, s) => { const o = new Float32Array(a.length + Math.floor(s * sr)); o.set(a, Math.floor(s * sr)); return o; };
const bell = p => Math.sin(Math.PI * Math.min(1, Math.max(0, p))) ** 2;
const noise = (s, f) => make(s, (t, p) => rnd() * f(t, p));
const clang = (base, s) => make(s, t => [1, 2.76, 5.4, 8.9].reduce((v, m, i) => v + Math.sin(2 * Math.PI * base * m * t) * Math.exp(-t * (5 + i * 7)) / (i + 1), 0) * 0.5);
const thud = (s, f0) => make(s, t => Math.sin(2 * Math.PI * (f0 * (0.5 + 0.5 * Math.exp(-t * 14))) * t) * Math.exp(-t * 9));
const whoosh = (s, c0, c1, peak) => { const n = noise(s, (t, p) => bell(p) * peak); const out = new Float32Array(n.length); let y = 0; for (let i = 0; i < n.length; i++) { const p = i / n.length, k = 1 - Math.exp(-2 * Math.PI * (c0 + (c1 - c0) * bell(p)) / sr); y += (n[i] - y) * k; out[i] = y * 3; } return out; };
const sounds = {
  obs_balanceo: whoosh(1.2, 200, 1600, 0.9),
  obs_giro: whoosh(0.8, 300, 2200, 0.8),
  obs_rodar: mix(lowpass(noise(1.8, (t, p) => bell(p) * 0.9), 220).map(x => x * 4), make(1.8, (t, p) => Math.sin(2 * Math.PI * 48 * t) * bell(p) * 0.35 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 7 * t)))),
  obs_rodar_grande: mix(lowpass(noise(3, (t, p) => bell(p) * 1), 140).map(x => x * 6), make(3, (t, p) => Math.sin(2 * Math.PI * 34 * t) * bell(p) * 0.5 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)))),
  obs_golpe: mix(thud(0.6, 85).map(x => x * 0.9), clang(1400, 0.5).map(x => x * 0.6), lowpass(noise(0.15, (t) => Math.exp(-t * 40)), 4000).map(x => x * 2)),
  obs_embolo: mix(lowpass(noise(0.9, (t, p) => bell(p) * 0.5), 1200).map(x => x * 2), delay(clang(520, 0.8), 0.7).map(x => x * 0.8), delay(thud(0.5, 70), 0.7)),
  obs_impacto: mix(thud(0.5, 110), clang(900, 0.45).map(x => x * 0.35), lowpass(noise(0.2, t => Math.exp(-t * 25)), 3000).map(x => x * 2.2))
};
for (const [name, data] of Object.entries(sounds)) {
  let peak = 0; for (const x of data) peak = Math.max(peak, Math.abs(x)); peak ||= 1; const fadeOut = Math.floor(0.03 * sr), buf = Buffer.alloc(44 + data.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + data.length * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(data.length * 2, 40);
  for (let i = 0; i < data.length; i++) { const f = i > data.length - fadeOut ? (data.length - i) / fadeOut : 1; buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, data[i] / peak * 0.8 * f)) * 32767), 44 + i * 2); }
  fs.writeFileSync(`${out}/${name}.wav`, buf);
}
console.log('Sonidos:', Object.keys(sounds).join(', '));
