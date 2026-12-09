import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
const commands = [['node', ['--version']], ['git', ['--version']], ['docker', ['--version']], ['blender', ['--version']]];
console.log(`Plataforma: ${process.platform} ${process.arch}; Node ${process.version}`);
for (const [command, args] of commands) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 10000 });
  console.log(`${command}: ${result.error?.message ?? (result.stdout.trim() || result.stderr.trim())}`);
}
console.log(`Repositorio Git: ${existsSync('.git') ? 'sí' : 'no'}`);
console.log('Blender MCP: comprobar las herramientas de la sesión; este script no inspecciona credenciales.');
