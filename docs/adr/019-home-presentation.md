# ADR-019 · Portada de oficina

Fecha: 2026-12-09. Estado: aceptada por la solicitud de rediseño.

La portada presenta el personaje elegido a la izquierda y el logo y las acciones a la derecha, siguiendo la ubicación indicada por el usuario y los colores de su referencia. En pantallas estrechas las acciones quedan arriba y el personaje debajo. No se añaden niveles, temporadas, cuentas ni modos sin implementar.

El fondo sigue siendo el escenario real del mapa seleccionado. Una cámara de presentación toma al azar uno de sus puntos de aparición y mira hacia el interior. Se elige una vez al cargar cada escena; no mueve al jugador, no envía intenciones y no cambia las reglas de aparición. La visibilidad de pisos utiliza la altura de esta cámara mientras está abierto el menú. Al entrar o abrir una sala se devuelve la cámara normal. La pausa de una partida conserva su propia vista.

El personaje de portada reutiliza el modelo y la receta guardada del creador, mediante una variante transparente de la vista de personajes de la sala. No carga otro escenario completo. Esta vista se libera al entrar en la sala o jugar; al cerrar el creador se vuelve a leer la receta y el nombre. El máximo normal es el escenario, la vista del godín y el creador abierto. La animación de espera del godín y las entradas de panel respetan movimiento reducido.

«Iniciar partida» sustituye los tres botones por los modos disponibles. Elegir un modo abre la preparación mediante las rutas existentes: FFA y Prop Hunt en grupo, práctica a solas. Se conserva la navegación por URL al cambiar de modo, que reinicia la conexión local con el identificador adecuado; la conexión de una sala no cambia. Los enlaces directos siguen abriendo su preparación. Configuraciones usa un diálogo nativo para conservar el foco dentro y permitir cerrar con Esc.

El logo es un SVG original dentro del código, con una grapadora estilizada. Se reutilizan los recursos existentes con su procedencia registrada. No se importa ni redistribuye la imagen de referencia ni se añaden dependencias.

Consecuencias: la portada muestra la geometría y el acabado actuales del juego, que difieren de la ilustración de referencia. No hay controles táctiles nuevos para jugar. La selección al azar puede repetir una ubicación; no existe cámara cinematográfica ni recorrido automático. La autoridad de combate, protocolo y balance permanecen en sus capas actuales.
