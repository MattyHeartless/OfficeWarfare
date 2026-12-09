# Office Warfare

## Lenguaje
Usa lenguaje claro, cotidiano y preciso en respuestas y textos visibles. Explica primero el efecto para la persona si necesitas un término técnico o jurídico.

## Alcance y trabajo
- La entrega inicial cubre únicamente fase 0. Consultar docs/PROGRESS.md y docs/ROADMAP.md antes de continuar.
- Trabajar por fases; no presentar contratos ni planes como funciones implementadas.
- Mantener el proyecto ejecutable, actualizar documentación y registrar límites comprobados.
- TypeScript estricto. Simulación sin Babylon, React, reloj de pared ni transporte. React nunca actualiza entidades por frame.
- Servidor autoritativo: recibe intenciones, decide movimiento, combate, inventario, salud y resultados.
- Balance en packages/game-config; protocolo validado y versionado en packages/protocol.
- No añadir persistencia, Redis, bots ni cuentas hasta su fase y necesidad comprobada.
- Antes de cambiar dependencias, consultar versiones y documentación oficial; fijar versiones y actualizar pnpm-lock.yaml.
- No copiar recursos de DEADSHOT.io. Registrar procedencia y licencia de recursos externos.
- No ignorar excepciones ni añadir botones sin funcionamiento.

## Verificación
Ejecutar pnpm typecheck, pnpm test, pnpm build y pnpm test:e2e cuando afecte al cliente. No marcar pruebas bloqueadas como aprobadas. Conservar resultados y pasos reproducibles en docs/TESTING.md.

## Entrega por fase
Actualizar objetivo, alcance, decisiones, archivos, implementación, pruebas, resultados, limitaciones, aceptación y roadmap en docs/PROGRESS.md. Cambios de arquitectura requieren un ADR en docs/adr.
