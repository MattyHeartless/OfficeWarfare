# ADR-010 · Equipamiento y capas de animación remota

## Decisión

La representación remota utiliza el punto Arma del personaje y una copia de la OW-2000. Al colocar el arma bajo este punto se retira la conversión de raíz del cargador, porque el agarre ya está dentro del espacio glTF convertido del personaje. El frente del personaje aportado permanece en +Z tras cargarlo. Se corrige la rotación adicional de PI registrada en ADR-009.

Los clips del personaje se dividen por los nombres de hueso del paquete en torso y piernas. Cada capa mezcla los pesos de sus clips activos durante una transición y libera los clips salientes. El torso mantiene Apuntar_Pistola, mientras las piernas siguen el movimiento oficial interpolado.

La inclinación de Spine y Chest se aplica después de evaluar las animaciones y se retira antes de la siguiente evaluación para evitar acumulación. El eje de giro se convierte desde el mundo al padre del hueso, teniendo en cuenta la reflexión de coordenadas glTF.

Cada copia del arma tiene sus animaciones. Los incrementos de los contadores oficiales activan Fire, FireLast, Reload o ReloadEmpty y el destello. Los valores iniciales sirven como base para evitar reproducir disparos históricos al crear el avatar.

## Consecuencias

La presentación usa el protocolo 4 existente. La pose y el mecanismo del arma tienen límites distintos, porque el recurso no incluye recarga de manos ni eliminación. Los datos oficiales de salud, inventario, disparo y movimiento conservan la autoridad de la simulación.
