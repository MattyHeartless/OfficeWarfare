// Importa el mapa Escritorios (carpeta nuevosModelosOW/escritorios): copia el .glb y escribe packages/game-config/src/escritorios-data.ts.
// Uso: node tools/asset-pipeline/import_escritorios.mjs <carpeta escritorios>. No edites el .ts generado a mano.
import fs from 'node:fs';
const source = process.argv[2];
if (!source) { console.error('Falta la carpeta del mapa escritorios.'); process.exit(1); }
const out = 'assets/optimized/environments/escritorios';
fs.mkdirSync(out, { recursive: true });
const glb = fs.readFileSync(`${source}/OWEscritorios.glb`);
if (glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2) throw new Error('OWEscritorios.glb: no es GLB 2.0');
fs.writeFileSync(`${out}/escritorios.glb`, glb);
const j = JSON.parse(fs.readFileSync(`${source}/escritorios.json`, 'utf8'));
for (const key of ['colisiones', 'limites', 'apariciones']) if (!j[key]?.length) throw new Error(`Falta ${key} en escritorios.json`);
fs.writeFileSync('packages/game-config/src/escritorios-data.ts', `// Generado por tools/asset-pipeline/import_escritorios.mjs. No editar a mano.
/** Cajas [minX, minY, minZ, maxX, maxY, maxZ] con la z del modelo (invertida en el juego). \`limites\` son invisibles. */
export const escritoriosData: { readonly colisiones: readonly (readonly number[])[]; readonly limites: readonly (readonly number[])[]; readonly apariciones: readonly { readonly pos: readonly number[] }[] } = ${JSON.stringify({ colisiones: j.colisiones, limites: j.limites, apariciones: j.apariciones })};
`);
console.log('Escritorios:', j.colisiones.length, 'cajas,', j.apariciones.length, 'apariciones');
