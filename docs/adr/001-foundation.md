# ADR-001 · Base modular del proyecto

Fecha: 2026-12-08. Estado: adoptada para fase 0.

## Contexto
Cliente y servidor necesitan compartir reglas y contratos sin usar el render como simulación oficial. La carpeta inicial no contenía código ni Git. La primera entrega debe permitir compilar y probar la base, sin adelantar todo el juego.

## Decisión
pnpm 10.18.2 workspaces, TypeScript estricto, React/Vite para presentación, Babylon para render futuro y Colyseus 0.18 para transporte. Separar shared, protocol, game-config y simulation. Paquetes internos exportan TS para desarrollo; el servidor compilado de fase 0 solo importa Colyseus. Añadir build JS de paquetes o bundling antes de que el runtime servidor los consuma. No añadir cuentas, persistencia, bots o servicios distribuidos anticipadamente.

## Alternativas
Un único cliente con autoridad local aceleraría una maqueta, pero no permitiría validar competición. Un paquete único de juego mezclaría dependencias de navegador y servidor. Un gestor monorepo adicional agrega complejidad sin necesidad actual.

## Consecuencias
Reglas puras son probables sin GPU o sockets. Los contratos aún no implementan gameplay. Server start debe probarse sobre JS compilado. La versión de red exige negociación y migraciones cuando cambie su forma. Build de paquetes fuente queda como requisito explícito previo a fase 2.

## Verificación
Tipos estrictos, parseo de entradas maliciosas y límites numéricos, importación Babylon NullEngine, arranque/cierre real de transporte y builds separados. Los resultados de ejecución se mantienen en TESTING y PROGRESS.
