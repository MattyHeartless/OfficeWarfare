// Aloja el juego para otras personas con la versión compilada (más rápida que `pnpm dev`).
// Uso: pnpm host           compila y sirve en 127.0.0.1:5173 (el túnel de Cloudflare apunta ahí)
//      pnpm host --skip-build   sirve lo último que se compiló, sin volver a compilar
//      pnpm host --lan          además abre el puerto 5173 a la red local (http://TU-IP:5173), para probar sin el túnel
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const skipBuild = process.argv.includes('--skip-build');
const lan = process.argv.includes('--lan');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

if (!skipBuild) {
  console.log('Compilando cliente y servidor…');
  const build = spawnSync(pnpm, ['build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (build.status !== 0) { console.error('La compilación falló: no se levanta nada.'); process.exit(build.status ?? 1); }
}

// En red local el navegador entra por la IP de esta máquina; el servidor de juego solo acepta orígenes conocidos, así que se agregan.
const lanIps = lan ? Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address) : [];
const env = { ...process.env };
if (lan) {
  let base = process.env.CLIENT_ORIGINS ?? '';
  if (!base) for (const file of ['.env', '.env.example']) { try { base = /^CLIENT_ORIGINS=(.*)$/m.exec(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))?.[1]?.trim() ?? ''; if (base) break; } catch { /* sin archivo */ } }
  env.CLIENT_ORIGINS = [base, ...lanIps.map((ip) => 'http://' + ip + ':5173')].filter(Boolean).join(',');
}

const children = [
  // Servidor de juego y API de cuentas (puertos 2567 y 2575, solo en esta máquina).
  spawn(process.execPath, ['apps/game-server/dist/main.js'], { cwd: root, env, stdio: 'inherit', windowsHide: true }),
  // Cliente compilado. Reenvía /game y /api igual que en desarrollo (config de apps/client/vite.config.ts).
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', 'apps/client', '--host', lan ? '0.0.0.0' : '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'inherit', windowsHide: true }),
];
console.log('Office Warfare listo en http://127.0.0.1:5173. Ctrl+C detiene todo.');
for (const ip of lanIps) console.log('En la red local: http://' + ip + ':5173');

let stopping = false;
function stop(code = 0) { if (stopping) return; stopping = true; for (const child of children) child.kill(); process.exitCode = code; }
for (const child of children) {
  child.on('error', (error) => { console.error(error); stop(1); });
  child.on('exit', (code) => { if (!stopping) { console.error('Un servicio se detuvo; se detiene todo.'); stop(code ?? 1); } });
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
