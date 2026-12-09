# ADR-018 · Recarga automática al vaciar el cargador

Fecha: 2026-12-09. Estado: implementado; comprobaciones en TESTING.

## Decisión

El servidor inicia la recarga cuando el arma activa tiene cero balas y queda reserva. Espera a que termine el intervalo del último disparo, conservando la animación final; después usa la duración de recarga vacía de esa arma en game-config. Funciona sin otra intención del cliente, incluso al soltar el gatillo.

Ambas armas usan la misma transición que la recarga manual, con un único incremento del contador oficial y una única duración. La presentación existente reproduce ReloadEmpty y su sonido al recibir ese contador. R conserva la recarga parcial. Un cargador vacío sin reserva permanece vacío; no inicia una recarga sin utilidad ni crea munición.

No inicia recarga si el jugador está muerto o desconectado. Prop Hunt conserva la restricción a cazadores durante la cacería y su política existente de reserva. Tras recargar, el rifle sigue si se mantiene el gatillo; la pistola requiere soltar y volver a pulsar, como antes.

Al cambiar a un arma guardada vacía se espera primero a completar su equipamiento y después se inicia la recarga. Durante una recarga sigue bloqueado el cambio de arma. No se cambian duraciones, daño, tamaño de cargadores o reserva. El HUD distingue recarga automática de falta de reserva.

Sin cambios del formato de protocolo 12 ni dependencias. La regla pertenece a la simulación compartida, por lo que también funciona en práctica local. Se conservan los límites anteriores de la recarga parcial manual recibida durante el intervalo entre disparos.
