// Importa los obstáculos móviles de «Corre por tu nómina» (nuevosModelosOW/obstaculos-nomina).
// Uso: node tools/asset-pipeline/import_obstaculos_nomina.mjs <carpeta obstaculos-nomina>
// Copia los .glb (no ejecuta visor.html ni scripts del paquete) y escribe packages/game-config/src/nomina-obstaculos-data.ts
// con, por cuadro de la animación, dónde está cada zona peligrosa. No edites ese archivo a mano.
import fs from 'node:fs';
import path from 'node:path';

const source = process.argv[2];
if (!source) { console.error('Falta la carpeta de origen.'); process.exit(1); }
const out = 'assets/optimized/environments/nomina/obstaculos';
const FPS = 30;

// Qué clip usa cada obstáculo y qué parte hace daño (medidas del LEEME y de las cajas de cada modelo, en metros).
const plan = {
  BolaDemoledora: { clip: 'Balanceo', node: 'Colision_Bola', forma: { tipo: 'esfera', radio: 1.4 } },
  Torniquete: { clip: 'Giro', node: 'TorniqueteBrazos', forma: { tipo: 'barras', brazos: 3, largo: 8, grosor: 0.5, y: [0.58, 1.14] } },
  Engrapadora: { clip: 'Golpe', node: 'EngrapadoraCabeza', forma: { tipo: 'caja', min: [-3.6, -0.45, -2.4], max: [3.6, 1.8, 2.4] } },
  ArchiveroEmbolo: { clip: 'Embolo', node: 'ArchiveroCajon', forma: { tipo: 'caja', min: [-12, 0.25, -2.05], max: [0.95, 3.35, 2.05] },
    solidos: [[-12.2, 0, -2.3, 0.2, 3.8, 2.3]] },
  SillaRodante: { clip: 'Rodar', node: 'SillaMover', forma: { tipo: 'cilindro', radio: 2.0, y: [0, 5.3] } },
  RolloDePapel: { clip: 'Rodar', node: 'RolloMover', forma: { tipo: 'caja', min: [-2.7, 0, -1.7], max: [2.7, 3.4, 1.7] } },
  // La bola gigante rueda con el centro en el origen de BolaGiganteGiro (el nodo Colision_BolaGigante del paquete está 7 m más arriba).
  BolaGiganteRodante: { clip: 'Ida', node: 'BolaGiganteGiro', forma: { tipo: 'esfera', radio: 7 } },
  GruaDemoledora: { clip: 'Balanceo', node: 'Colision_GruaBola', forma: { tipo: 'esfera', radio: 4.2 } }
};

const readGlb = (file) => {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2) throw new Error(`${file}: no es GLB 2.0`);
  const jsonLength = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLength).toString());
  const binStart = 20 + jsonLength + 8;
  return { json, bin: b.subarray(binStart) };
};
const reader = ({ json, bin }) => (index) => {
  const a = json.accessors[index], view = json.bufferViews[a.bufferView], comps = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  const base = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), values = [];
  for (let i = 0; i < a.count * comps; i++) values.push(bin.readFloatLE(base + i * 4));
  return { values, comps, count: a.count };
};
// Cuaterniones y matrices 4x4 (columna mayor) mínimas.
const qmul = (a, b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const qrot = (q, v) => { const p = qmul(qmul(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]); return [p[0], p[1], p[2]]; };
const slerp = (a, b, t) => { let d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]; if (d < 0) { b = b.map(x => -x); d = -d; } if (d > 0.9995) { const r = a.map((x, i) => x + (b[i]-x)*t); const n = Math.hypot(...r); return r.map(x => x/n); } const th = Math.acos(d), s = Math.sin(th); return a.map((x, i) => (Math.sin((1-t)*th)*x + Math.sin(t*th)*b[i])/s); };

for (const [name, spec] of Object.entries(plan)) {
  const file = path.join(source, `${name}.glb`);
  const glb = readGlb(file), { json } = glb, read = reader(glb);
  const parent = new Map(); json.nodes.forEach((n, i) => (n.children ?? []).forEach(c => parent.set(c, i)));
  const index = json.nodes.findIndex(n => n.name === spec.node);
  if (index < 0) throw new Error(`${name}: no existe el nodo ${spec.node}`);
  const clip = json.animations.find(a => a.name === spec.clip);
  if (!clip) throw new Error(`${name}: no existe el clip ${spec.clip}`);
  const tracks = new Map(); let duration = 0;
  for (const ch of clip.channels) {
    const s = clip.samplers[ch.sampler], t = read(s.input), v = read(s.output);
    duration = Math.max(duration, t.values[t.count - 1]);
    tracks.set(`${ch.target.node}.${ch.target.path}`, { times: t.values, values: v.values, comps: v.comps });
  }
  const sample = (node, path, time, rest) => {
    const tr = tracks.get(`${node}.${path}`); if (!tr) return rest;
    const { times, values, comps } = tr, last = times.length - 1;
    if (time <= times[0]) return values.slice(0, comps);
    if (time >= times[last]) return values.slice(last * comps, last * comps + comps);
    let k = 0; while (times[k + 1] < time) k++;
    const f = (time - times[k]) / (times[k + 1] - times[k]), a = values.slice(k * comps, k * comps + comps), b = values.slice((k + 1) * comps, (k + 2) * comps);
    return path === 'rotation' ? slerp(a, b, f) : a.map((x, i) => x + (b[i] - x) * f);
  };
  // Posición y giro del nodo en el espacio del modelo, subiendo por sus padres (sin el nodo raíz del obstáculo, que no se anima).
  const world = (i, time) => {
    const chain = []; for (let n = i; n !== undefined; n = parent.get(n)) chain.unshift(n);
    let pos = [0, 0, 0], rot = [0, 0, 0, 1];
    for (const n of chain) {
      const node = json.nodes[n], t = sample(n, 'translation', time, node.translation ?? [0, 0, 0]), r = sample(n, 'rotation', time, node.rotation ?? [0, 0, 0, 1]);
      const moved = qrot(rot, t); pos = [pos[0]+moved[0], pos[1]+moved[1], pos[2]+moved[2]]; rot = qmul(rot, r);
    }
    return { pos, rot };
  };
  const frames = Math.round(duration * FPS) + 1, round = (x) => Math.round(x * 100) / 100;
  const centros = [], angulos = [];
  for (let f = 0; f < frames; f++) {
    const { pos, rot } = world(index, f / FPS);
    // glTF -> mundo del juego: Babylon voltea la x al cargar (ver docs/RELEVO.md).
    centros.push(round(-pos[0]), round(pos[1]), round(pos[2]));
    if (spec.forma.tipo === 'barras') { const d = qrot(rot, [1, 0, 0]); angulos.push(Math.round(Math.atan2(d[2], -d[0]) * 1000) / 1000); }
  }
  const forma = spec.forma.tipo === 'caja' ? { ...spec.forma, min: [-spec.forma.max[0], spec.forma.min[1], spec.forma.min[2]], max: [-spec.forma.min[0], spec.forma.max[1], spec.forma.max[2]] } : spec.forma;
  const solidos = (spec.solidos ?? []).map(b => [-b[3], b[1], b[2], -b[0], b[4], b[5]]);
  plan[name] = { archivo: `${name}.glb`, clip: spec.clip, cuadros: frames, forma, centros, ...(angulos.length ? { angulos } : {}), solidos };
  fs.copyFileSync(file, path.join(out, `${name}.glb`));
}
const body = JSON.stringify(plan);
fs.writeFileSync('packages/game-config/src/nomina-obstaculos-data.ts', `// Generado por tools/asset-pipeline/import_obstaculos_nomina.mjs. No lo edites a mano.
export type ObstaculoForma =
  | { readonly tipo: 'esfera'; readonly radio: number }
  | { readonly tipo: 'barras'; readonly brazos: number; readonly largo: number; readonly grosor: number; readonly y: readonly [number, number] }
  | { readonly tipo: 'cilindro'; readonly radio: number; readonly y: readonly [number, number] }
  | { readonly tipo: 'caja'; readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] };
export interface ObstaculoDatos {
  readonly archivo: string; readonly clip: string; readonly cuadros: number; readonly forma: ObstaculoForma;
  /** x, y, z del centro de la zona peligrosa en cada cuadro (en el espacio del obstáculo, ya con la x del juego). */
  readonly centros: readonly number[];
  /** Solo barras: el rumbo de la primera barra en cada cuadro (radianes, en el plano x-z). */
  readonly angulos?: readonly number[];
  /** Cajas fijas que sí bloquean el paso: [minX, minY, minZ, maxX, maxY, maxZ]. */
  readonly solidos: readonly (readonly number[])[];
}
export const nominaObstaculosData: Readonly<Record<string, ObstaculoDatos>> = ${body};
`);
console.log('Listo:', Object.keys(plan).map(k => `${k} ${plan[k].cuadros}`).join(', '));
