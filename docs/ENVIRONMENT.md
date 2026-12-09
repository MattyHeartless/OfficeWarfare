# Inspección del entorno · 2026-12-08

## Actualización durante fase 2
No se cambiaron versiones de Node/Babylon/React/Colyseus. Se declararon esbuild 0.28.2 como herramienta directa de build y @colyseus/sdk 0.18.10 en raíz para integración, reutilizando versiones ya resueltas; `pnpm install` no descargó paquetes nuevos. esbuild consultado en registro oficial (Node >=18) y documentación oficial de bundling Node; compatible con Node 24 instalado. Se agregaron dependencias workspace al servidor y se actualizó pnpm-lock.yaml.

Consultadas las páginas oficiales de [Rooms](https://docs.colyseus.io/room), [SDK](https://docs.colyseus.io/sdk), [Reconnection](https://docs.colyseus.io/room/reconnection) y [WebSocket transport](https://docs.colyseus.io/server/transport/ws), además de los tipos/fuentes de la versión instalada. Se detectó y corrigió una interacción entre patchRate y el reloj fijo; queda registrada en ADR-003 y cubierta por prueba de frecuencia real.

Chromium headless/WebGL2 sigue usando SwiftShader en estas pruebas. Ocho contextos independientes se ejecutaron en dos procesos reales de navegador. No se instalaron herramientas artísticas, DB o contenedores. Se detuvo el servidor Vite anterior del proyecto antes de ejecutar suites para respetar su bloqueo de instancia y evitar mezclar endpoints de prueba.

## Actualización durante fase 1
La sesión posterior permite procesos y red. Playwright descargó Chromium 159.0.8154.6, revisión 1255 (navegador y headless shell), desde su CDN oficial. E2E y build de producción ya se ejecutan. El fallo EPERM de fase 0 queda como historial. No se cambiaron versiones de dependencias del proyecto.

WebGPU automático no encontró adaptador en el perfil headless normal. Prueba adicional con `PW_WEBGPU=1` usa flags de laboratorio `--enable-unsafe-webgpu --use-angle=d3d11`: se obtuvo adaptador, pero requestDevice falló al cargar dxcompiler.dll con error de Windows 87. La aplicación pasó a WebGL2 con canvas nuevo. Esta prueba no acredita render WebGPU; las pruebas normales y el build de producción usan WebGL2 correctamente.

Los detalles del navegador y las medidas quedan en evidence/phase-1/verification.json. El resto de esta inspección conserva el estado observado al iniciar fase 0; no se instaló Blender ni se revalidó Docker Engine porque no intervienen en fase 1.

Carpeta: `C:\Users\Dev\My Web Sites\OfficeWarfare`. Windows x64, PowerShell. Al comenzar solo se encontró .elasticAssist; no existía repositorio Git. Se inicializó Git sin crear commit ni remoto y se excluyó esa carpeta auxiliar.

| Herramienta | Resultado observado | Consecuencia |
|---|---|---|
| Node.js | 24.13.0 | Compatible con engines resueltos; actualizar revisión de seguridad antes de producción |
| pnpm | 10.18.2 | Usado y fijado en packageManager |
| npm | 11.6.2 | Disponible; proyecto usa pnpm |
| Git | 2.54.0.windows.1 | Repositorio inicializado |
| Docker CLI | 29.8.2 | Disponible |
| Docker Compose | v5.6.0 | Disponible |
| Docker Engine | docker info: permission denied en pipe de Docker Desktop | Sin prueba de contenedores |
| Python | py 3.14.10 | Disponible mediante launcher; python es alias de Store y falla |
| Blender | Sin binario en PATH o rutas habituales verificadas | Revalidar ubicación/instalación en fase 5 |
| Blender MCP | Ninguna herramienta expuesta en inventario de sesión | No se presume instalado/configurado |
| Navegador automatizado | Playwright test: spawn EPERM; host de navegador integrado no disponible | E2E pendiente en entorno con acceso a procesos/navegador |

## Dependencias resueltas y fijadas

| Paquete | Versión |
|---|---|
| TypeScript | 7.0.2 |
| Vite | 8.4.2 |
| React / React DOM | 19.3.1 |
| Babylon core | 9.39.0 |
| Colyseus core / ws-transport / sdk | 0.18.30 / 0.18.5 / 0.18.10 |
| Zod | 4.6.7 |
| Vitest | 5.1.2 |
| Playwright test | 1.65.2 |
| tsx | 4.23.15 |

Proceso: consulta de documentación oficial → resolución de metadatos con `pnpm install --lockfile-only --offline=false --store-dir .cache/pnpm` sin instalar paquetes → inspección de versiones/engines/peers → fijación exacta en manifests → instalación. pnpm strictPeerDependencies no reportó conflictos; Node 24.13.0 cumple los engines resueltos. Lockfile conserva integridades y dependencias transitivas. No se actualizó pnpm global aunque el registro ofrece una versión mayor.

La consulta `npm view` inicial falló por modo offline/proxy restringido. La instalación autorizada con pnpm sí completó. msgpackr-extract es una optimización nativa opcional cuyo build no fue aprobado/ejecutado por pnpm; el transporte inicia sin ella. No se relajó la política global de scripts.

## Referencias consultadas
- [Node: calendario oficial de versiones](https://github.com/nodejs/Release)
- [Vite: requisitos de Node](https://vite.dev/guide/)
- [Colyseus: servidor](https://docs.colyseus.io/server) y [SDK TypeScript](https://docs.colyseus.io/getting-started/typescript)
- [Babylon: WebGPU](https://doc.babylonjs.com/setup/support/webGPU) y [WebGL2](https://doc.babylonjs.com/setup/support/webGL2/)
- [TypeScript: strict](https://www.typescriptlang.org/tsconfig/strict.html)
- [Vitest: inicio](https://vitest.dev/guide/) y [Playwright: instalación](https://playwright.dev/docs/intro)

Las versiones exactas provienen de la resolución real del registro en pnpm-lock.yaml. El compilador y las pruebas verifican compatibilidad de las APIs usadas; no prueban APIs de juego todavía sin implementar.
