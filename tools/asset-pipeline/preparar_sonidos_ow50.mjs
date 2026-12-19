// Arma los sonidos del OW-50 a partir de los sueltos del paquete nuevosModelosOW/sniper-50/sonidos (mono, 48 kHz, 16 bits).
// Uso: node tools/asset-pipeline/preparar_sonidos_ow50.mjs <carpeta sonidos> -> assets/optimized/weapons/ow-50/{fire,reload}.wav
//  fire.wav   = disparo + el cerrojo que se oye justo después.
//  reload.wav = cargador fuera, cargador dentro y palanca del cerrojo (para la recarga con el arma vacía).
import fs from 'node:fs';
const dir = process.argv[2], out = 'assets/optimized/weapons/ow-50', sr = 48000;
const read = (name) => { const b = fs.readFileSync(`${dir}/${name}`); if (b.readUInt16LE(22) !== 1 || b.readUInt16LE(34) !== 16 || b.readUInt32LE(24) !== sr) throw new Error(`${name}: se esperaba mono 48 kHz 16 bits`); let o = 12; while (b.toString('ascii', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4); const n = b.readUInt32LE(o + 4) / 2, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(o + 8 + i * 2) / 32768; return a; };
/** Quita el silencio del principio y deja `seconds` como máximo, con un fundido al final. */
const clip = (a, seconds) => { let s = 0; while (s < a.length && Math.abs(a[s]) < 0.01) s++; s = Math.max(0, s - Math.floor(0.01 * sr)); const n = Math.min(a.length - s, Math.floor(seconds * sr)), o = a.slice(s, s + n), f = Math.floor(0.05 * sr); for (let i = 0; i < f && i < n; i++) o[n - 1 - i] *= i / f; return o; };
const place = (target, a, at, gain) => { const s = Math.floor(at * sr); for (let i = 0; i < a.length && s + i < target.length; i++) target[s + i] += a[i] * gain; };
const save = (name, a) => { let peak = 0; for (const x of a) peak = Math.max(peak, Math.abs(x)); const k = peak > 0.95 ? 0.95 / peak : 1, b = Buffer.alloc(44 + a.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
  for (let i = 0; i < a.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, a[i] * k)) * 32767), 44 + i * 2); fs.writeFileSync(`${out}/${name}`, b); };
const fire = new Float32Array(Math.floor(3 * sr)); place(fire, clip(read('sniper_disparo.wav'), 3), 0, 1); place(fire, clip(read('sniper_cerrojo.wav'), 1.2), 0.85, 0.6); save('fire.wav', fire);
const reload = new Float32Array(Math.floor(4.2 * sr)); place(reload, clip(read('sniper_cargador_fuera.wav'), 1.3), 0.4, 0.9); place(reload, clip(read('sniper_cargador_dentro.wav'), 1.3), 1.8, 0.9); place(reload, clip(read('sniper_palanca_cerrojo.wav'), 1.1), 3.1, 0.9); save('reload.wav', reload);
console.log('Listo: fire.wav (3.0 s) y reload.wav (4.2 s)');
