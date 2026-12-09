# ADR-014 · Quién te sacó de la junta

Fecha: 2026-12-09. Estado: implementado; comprobaciones en TESTING.

## Decisión

Cada víctima conserva en su estado de combate la última eliminación confirmada: paso de simulación, identificador y nombre del atacante y origen (disparo o taza). La simulación lo escribe al aplicar el daño mortal en ambos modos. Nunca se acepta desde una intención del cliente. El nombre se copia en ese momento para poder mostrarlo aunque el atacante salga de la sala.

Se conserva al reaparecer para que el cliente pueda mostrar «NOXHI te sacó de la junta» durante seis segundos desde la eliminación, o mientras siga sin reaparecer. Una eliminación propia se presenta como «Tu propia taza te sacó de la junta». Al iniciar otra partida o ronda se limpia. La identidad del atacante no se deduce del último disparo visible: eso atribuiría mal explosiones o varios ataques seguidos.

El aviso personal aparece en Todos contra todos y Prop Hunt, incluso sin capturar el mouse y durante los resultados. El mensaje general también incluye atacante y víctima; al encontrar a alguien en Prop Hunt conserva la indicación de que ahora caza. React recibe texto del estado de presentación; no actualiza entidades por cuadro.

Protocolo 11. Cliente y servidor se reinician juntos; sin nuevas dependencias, recursos externos, cambios de puntuación o de daño. El modo local usa la misma simulación. No se añade cámara del atacante ni historial de eliminaciones: el mensaje general conserva su comportamiento de mostrar el último aviso.
