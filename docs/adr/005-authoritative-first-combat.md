# ADR-005 · Primer ciclo de combate autoritativo

Fecha: 2026-12-08. Estado: adoptada. El usuario autorizó fase 3 y pidió elevar y orientar correctamente el arma.

## Decisión

El combate vive en `packages/simulation/src/combat.ts`. Recibe intenciones validadas, geometría y ticks; no recibe reloj, render, sockets, daño ni objetivos del cliente. ArenaSimulation mueve primero a todos y resuelve después los disparos en orden estable de ID. Una eliminación se concede una vez; el segundo atacante no vuelve a eliminar un cuerpo ya eliminado. No hay intercambio simultáneo garantizado.

El balance de OW-2000 reside en game-config: 12 balas, 60 de reserva, 25 de daño virtual, cinco disparos/s, recarga de 1.667 s, equipamiento de 0.3 s, alcance de 60 m, vida de 100, reaparición a los 3 s y protección de 1 s. Los plazos usan `ceil(segundos * simulationHz)`. Disparar cancela la protección propia. El disparo es semiautomático: mantener pulsado no repite; los huecos de entrada no crean nuevos clicks. Las balas gastadas se conservan al reconectar.

El servidor traza desde los ojos oficiales con yaw/pitch validados. Compara cajas de jugadores y sólidos para elegir el impacto más cercano; las paredes bloquean. La protección de aparición bloquea daño, sin dejar pasar el rayo a otro jugador. No hay daño por zonas ni retroceso que altere la trayectoria en esta primera arma.

El protocolo pasa a v2: snapshots contienen salud, inventario, estados, plazos, contadores y último disparo oficial. Las entradas mantienen sus botones y rechazan claves de autoridad. Cliente y servidor deben actualizarse juntos. No se añade otro transporte ni persistencia.

La práctica individual usa una instancia local de la misma simulación, sin objetivos simulados. La sala usa exclusivamente resultados del servidor. React solo recibe cambios del HUD; animaciones, modelos y efectos permanecen fuera de React. Un grupo de doce impactos visuales se reutiliza. Audio sintético original se activa con el gesto de entrar; todavía no es audio espacial completo.

## Encuadre del recurso

La posición de primera persona sube de Y -0.135 a -0.065 m. El ancla gira π sobre Y: el recurso entregado apunta hacia -Z y la conversión del importador, por sí sola, no dejó su boca orientada hacia delante en esta escena. Una prueba de importación y una prueba de navegador verifican que Muzzle esté delante de Hammer. La posición ADS conserva Y -0.07 para alinear las miras. Las animaciones se aplican dentro del ancla.

## Límites

Impactos y animaciones de combate se presentan tras confirmación oficial. No se implementan todavía predicción de disparos, compensación histórica de latencia, armas remotas con rig, brazos, casquillos, arsenal, rondas o partida FFA. La interpolación de otros jugadores continúa retrasada 100 ms; acertar a jugadores rápidos con latencia requiere una entrega posterior de compensación y pruebas específicas. No se afirma rendimiento de 60 FPS ni validación nueva de WebGPU.

## Verificación

Pruebas puras de rayos, bloqueo, cadencia, estados, inventario, eliminación única y reaparición; WebSockets reales para daño inventado y reconexión; navegadores para entrada, ADS, clips, encuadre ancho y duelo. Resultados finales y pasos en TESTING y PROGRESS.
