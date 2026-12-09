import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
const root = fileURLToPath(new URL('../', import.meta.url));
const result = await build({
  absWorkingDir: root, entryPoints: ['apps/game-server/src/main.ts'],
  outfile: 'apps/game-server/dist/main.js', platform: 'node', target: 'node24',
  format: 'esm', bundle: true, sourcemap: true, metafile: true,
  external: ['@colyseus/core', '@colyseus/ws-transport'], logLevel: 'info'
});
if (Object.keys(result.metafile.inputs).some((path) => /babylon|react-dom/.test(path))) throw new Error('El servidor no debe incluir el motor gráfico.');
await writeFile(new URL('../apps/game-server/dist/metafile.json', import.meta.url), JSON.stringify(result.metafile, null, 2));
