// Importa el mapa Vecindario (paquete nuevosModelosOW/vecindario): copia los .glb y escribe packages/game-config/src/vecindario-data.ts.
// Uso: node tools/asset-pipeline/import_vecindario.mjs <carpeta vecindario>. No ejecuta visor.html ni los scripts del paquete. No edites el .ts generado a mano.
import fs from 'node:fs';
const source = process.argv[2];
if (!source) { console.error('Falta la carpeta del paquete vecindario.'); process.exit(1); }
const out = 'assets/optimized/environments/vecindario';
fs.mkdirSync(out, { recursive: true });
for (const [from, to] of [['OWVecindario.glb', 'vecindario.glb'], ['OWVecindarioCielo.glb', 'cielo.glb'], ['OWTorre.glb', 'torre.glb']]) {
  const b = fs.readFileSync(`${source}/${from}`);
  if (b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2) throw new Error(`${from}: no es GLB 2.0`);
  fs.writeFileSync(`${out}/${to}`, b);
}
const j = JSON.parse(fs.readFileSync(`${source}/vecindario.json`, 'utf8'));
// El edificio (torre_vecindario_build.py) viene aparte, ya colocado en el mapa: aquí se suman sus datos.
const tower = JSON.parse(fs.readFileSync(`${source}/torre.json`, 'utf8'));
// Apariciones de la calle que ahora quedarían dentro del edificio.
const lows = [0, 2].map(i => Math.min(...tower.colisiones.map(b => b[i]))), highs = [3, 5].map(i => Math.max(...tower.colisiones.map(b => b[i])));
j.apariciones = [...j.apariciones.filter(a => !(a.pos[0] > lows[0] - 1 && a.pos[0] < highs[0] + 1 && a.pos[2] > lows[1] - 1 && a.pos[2] < highs[1] + 1)), ...tower.apariciones.filter((_, i) => i % 4 === 0)];
for (const key of ['colisiones', 'puertas', 'cristales', 'luces']) j[key] = [...(j[key] ?? []), ...tower[key]];
for (const key of ['ascensor', 'helicoptero']) j[key] = tower[key];
j.casas = [...j.casas, { tipo: 'Torre', centro: [tower.helicoptero.x + 3, tower.helicoptero.z], giro: 0, pisos: 6 }];
for (const key of ['colisiones', 'apariciones', 'puertas', 'cristales', 'ascensor', 'luces', 'huecos', 'casas', 'helicoptero']) if (!j[key]) throw new Error(`Falta ${key} en vecindario.json`);
// Las apariciones del paquete quedan a veces en la puerta o dentro de un mueble, o 12 cm bajo el piso de una casa: se sube cada una a lo que pisa
// y se descartan las que siguen chocando con algo (cuerpo de 0.35 m de radio y 1.8 m de alto, como en el juego).
const radius = 0.35, height = 1.8, tolerance = 0.03, boxes = [...j.colisiones, ...j.cristales.map(c => c.caja)];
const overlaps = (x, y, z, b) => x + radius > b[0] + tolerance && x - radius < b[3] - tolerance && y + height > b[1] + tolerance && y < b[4] - tolerance && z + radius > b[2] + tolerance && z - radius < b[5] - tolerance;
const spawns = [];
const groundAt = (x, y, z) => { let ground = y; for (const b of boxes) if (x + radius > b[0] && x - radius < b[3] && z + radius > b[2] && z - radius < b[5] && b[4] <= y + 0.5 && b[4] > ground) ground = b[4]; return ground; };
const offsets = [[0, 0]]; for (const r of [0.8, 1.6, 2.4]) for (let k = 0; k < 8; k++) offsets.push([Math.cos(k * Math.PI / 4) * r, Math.sin(k * Math.PI / 4) * r]);
for (const a of j.apariciones) {
  for (const [dx, dz] of offsets) {
    const x = a.pos[0] + dx, z = a.pos[2] + dz, ground = groundAt(x, a.pos[1], z);
    if (boxes.some(b => overlaps(x, ground, z, b))) continue;
    spawns.push({ ...a, pos: [Math.round(x * 100) / 100, Math.round(ground * 1000) / 1000, Math.round(z * 100) / 100] }); break;
  }
}
console.log('Apariciones útiles:', spawns.length, 'de', j.apariciones.length);
const data = { tamano: j.tamano, colisiones: j.colisiones, apariciones: spawns, puertas: j.puertas, cristales: j.cristales, ascensor: j.ascensor, luces: j.luces, huecos: j.huecos, casas: j.casas, helicoptero: j.helicoptero };
fs.writeFileSync('packages/game-config/src/vecindario-data.ts', `// Generado por tools/asset-pipeline/import_vecindario.mjs. No editar a mano.
export interface VecindarioPuerta { readonly nombre: string; readonly piso: number; readonly tipo: string; readonly caja: readonly number[]; readonly centro: readonly number[] }
export interface VecindarioData {
  readonly tamano: readonly number[];
  /** Cajas [minX, minY, minZ, maxX, maxY, maxZ] con la z del modelo (invertida en el juego). */
  readonly colisiones: readonly (readonly number[])[];
  readonly apariciones: readonly { readonly piso: number; readonly pos: readonly number[] }[];
  readonly puertas: readonly VecindarioPuerta[];
  readonly cristales: readonly { readonly id: string; readonly caja: readonly number[] }[];
  readonly ascensor: Readonly<Record<string, unknown>>;
  readonly luces: readonly { readonly pos: readonly number[]; readonly tipo: string }[];
  readonly huecos: readonly (readonly number[])[];
  readonly helicoptero: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number };
  readonly casas: readonly { readonly tipo: string; readonly centro: readonly number[]; readonly giro: number; readonly [extra: string]: unknown }[];
}
export const vecindarioData: VecindarioData = ${JSON.stringify(data)};
`);
console.log('Vecindario:', data.colisiones.length, 'cajas,', data.puertas.length, 'puertas,', data.cristales.length, 'cristales,', data.apariciones.length, 'apariciones');
