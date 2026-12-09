# ADR-008 · Creador local de personaje

## Contexto

El paquete de personajes trae una biblioteca GLB y un catálogo que describe sus piezas. Su demo usa Three.js y guarda la selección en el origen donde se ejecuta. El cliente del repositorio usa React y Babylon.js.

## Decisión

El menú abre un diálogo con controles React y una escena Babylon con cámara orbital. La escena y el GLB se cargan al abrir el diálogo. El modelo conserva una pieza visible por categoría y un material para cada categoría de tela. Babylon anima la vista y reutiliza las miniaturas generadas durante la edición. Al cerrar se libera la escena.

El aspecto se guarda bajo `ow.character-look.v1` con identificadores del catálogo y colores validados. El editor ofrece importar el aspecto copiado de la demo mediante texto. El nombre de invitado conserva su campo en el menú de conexión. La colección vive en el cliente durante esta entrega.

## Consecuencias

La vista del editor se puede abrir desde el mismo menú y se recupera en el mismo origen del navegador. El GLB se obtiene del servidor del juego y puede quedar en la caché del navegador. La parte multijugador requerirá trasladar el catálogo necesario para la validación a un paquete compartido e incorporar el aspecto al protocolo y a los avatares. La apariencia es cosmética y las reglas de impacto siguen definidas por la simulación.
