# ADR-009 · Apariencia en salas

## Decisión

El catálogo y la representación de la receta se comparten desde game-config. El protocolo 4 valida la receta al conectar y la publica en el estado de cada jugador. Las solicitudes que omiten la receta reciben el aspecto predeterminado. El servidor conserva la selección durante la reserva de reconexión.

Babylon carga una biblioteca de personajes por escena y crea esqueletos, grupos de animación y materiales propios por jugador. Los nodos vinculados a huesos y los nodos gráficos que comparten nombre deben recibir la misma selección de visibilidad. Las animaciones siguen el movimiento del estado oficial interpolado. El modelo lleva un giro adicional de PI para que su frente coincida con el rumbo del mundo izquierdo.

## Consecuencias

Cambiar el aspecto requiere salir de la sala y conectar otra vez. La receta es cosmética. La simulación conserva las cajas de cuerpo existentes. Clientes con protocolo anterior requieren recargar y el servidor debe reiniciarse con la versión nueva.
