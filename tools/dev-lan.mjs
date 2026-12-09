import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';

const addresses = Object.entries(networkInterfaces()).flatMap(([name, items]) =>
  /virtual|vethernet|wsl|loopback|docker|vpn/i.test(name) ? [] : (items ?? []).filter(item => item.family === 'IPv4' && !item.internal).map(item => item.address));
const host = process.env.LAN_HOST ?? addresses.find(ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
if (!host || isIP(host) !== 4) throw new Error('No hay una IP local disponible. Define LAN_HOST con la IP de tu red.');
const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env, HOST: '0.0.0.0', PORT: '2567',
  CLIENT_ORIGINS: [`http://${host}:5173`, 'http://localhost:5173', 'http://127.0.0.1:5173'].join(','),
  VITE_GAME_SERVER_URL: `ws://${host}:2567` };
const children = [
  spawn(process.execPath, ['apps/game-server/dist/main.js'], { cwd: root, env, stdio: 'inherit', windowsHide: true }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'apps/client', '--host', '0.0.0.0', '--port', '5173', '--strictPort'], { cwd: root, env, stdio: 'inherit', windowsHide: true })
];
console.log(`Office Warfare en red: http://${host}:5173`);
console.log('Entrar en grupo desde dos navegadores para probar combate. Ctrl+C detiene ambos servicios.');
let stopping = false;
function stop(code = 0) { if (stopping) return; stopping = true; for (const child of children) child.kill(); process.exitCode = code; }
for (const child of children) { child.on('error', error => { console.error(error); stop(1); }); child.on('exit', code => { if (!stopping) stop(code ?? 1); }); }
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop());
