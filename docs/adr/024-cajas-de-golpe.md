# ADR 024: cajas de golpe ajustadas

## Decisión
- Las balas ya no usan un bloque por persona: cabeza, torso y piernas, medidas sobre el personaje y giradas según hacia dónde mira (`rayPlayer`). Agachado la cabeza se adelanta y queda más alta que la cápsula de movimiento.
- El helicóptero tiene un contorno de 12 cajas que gira e inclina igual que el modelo (`rayHeli`). Las cajas gruesas siguen sirviendo para chocar y para explosiones.
- Cercas, barandales de escaleras y sombrillas frenan a las personas pero no a las balas (`shootThrough`, elegidas por su forma en `maps.ts`).

## Límites
- Golpes, tazas y explosiones siguen usando una caja que envuelve a la persona.
- La cabeza es la del personaje común: sombreros y cabezas raras sobresalen. Las animaciones de caminar y correr no mueven la caja.
- El rotor, las hojas de los árboles y algunos aleros de techo no frenan balas.
- En línea no hay compensación de retraso: con cajas más finas hay que apuntar un poco por delante de quien se mueve.
