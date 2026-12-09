# ADR-017 · Controles sin Ctrl para jugar en el navegador

Fecha: 2026-12-09. Estado: implementado; comprobaciones en TESTING.

## Contexto

Agacharse con Ctrl y avanzar con W forma Ctrl+W, que puede cerrar la pestaña antes de que la página reciba la tecla. El controlador ya cancelaba los eventos W recibidos; repetir esa cancelación no garantiza interceptar un atajo reservado del navegador.

## Decisión

- Agacharse pasa a mantener C. Ctrl deja de ser un control de juego. Se actualizan HUD, instrucciones, README y pruebas del paso bajo.
- Mientras está capturado el mouse, se cancelan en fase de captura los eventos que la página recibe con Ctrl, Meta o Alt y las teclas de navegador F1/F3/F5/F6/F7/F10/F12 y menú contextual. Estos eventos limpian intenciones y no producen acciones como recargar, moverse o cambiar de arma.
- Esc conserva la salida a pausa. Tab sigue propagándose hasta el marcador. Fuera del juego capturado no se cancelan atajos ni la edición de campos.
- No se añade Keyboard Lock ni se obliga a pantalla completa: [Chrome](https://developer.chrome.com/docs/capabilities/web-apis/keyboard-lock) exige pantalla completa solicitada por JavaScript y [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Keyboard/lock) indica que la API requiere un contexto seguro y compatibilidad del navegador. La URL HTTP por IP de la red local no cumple ese contexto seguro.
- Las pruebas con eventos DOM solo acreditan que se cancelan eventos recibidos. La inyección de teclas por CDP no acredita que un atajo reservado real del navegador o del sistema operativo esté bloqueado.
- Sin cambios de protocolo, servidor, simulación, velocidad agachada o dependencias. Se conservan protocolo 12 y el estado de los modos.

## Límite

Se elimina la combinación peligrosa de los controles de juego. No se promete desactivar Ctrl+W, Alt+F4 u otros atajos que el navegador o el sistema operativo no entreguen a la página. La salida a pausa y los atajos normales del menú se mantienen disponibles.
