# ADR-015 · Señales de daño en el HUD

Fecha: 2026-12-09. Estado: implementado; verificación en TESTING.

## Decisión

El estado de combate de la víctima incluye `lastDamage`: paso de simulación, cantidad de vida descontada y origen del impacto. Lo escribe el servidor únicamente cuando un disparo o una explosión causa daño real, también en Prop Hunt. Los disparos protegidos no lo escriben. La explosión indica el centro de la taza, no dónde está su dueño. No se aceptan estos campos desde el cliente.

La presentación usa ese dato para mostrar bordes rojos y un arco en torno a la mira orientado hacia el origen. La orientación se calcula respecto a la vista actual, con pasos de cinco grados. Si el origen está a menos de diez centímetros en horizontal, no se inventa una dirección y se muestra «Daño cercano».

El efecto dura 1.2 segundos, con ocho niveles de desvanecido y mayor intensidad cuanto mayor sea el daño. El tiempo visual se recibe del render y continúa aunque se detenga la simulación local; nunca altera salud ni movimiento. Las copias repetidas del mismo estado no reinician el efecto y se descartan impactos antiguos al reconectar. Reaparecer o iniciar otra ronda limpia el dato. El centro permanece despejado y las capas no capturan clicks. Con movimiento reducido se omiten los bordes rojos, conservando arco y texto.

Es una señal del último impacto, no un radar continuo: no sigue al atacante después del disparo ni muestra varias fuentes simultáneamente. No estima la altura del atacante. Un cambio de vida por transformación no genera un impacto ficticio.

Protocolo 12, cliente y servidor compatibles. Sin nuevas dependencias, recursos externos ni cambios de balance. Se conservan los avisos de eliminación de ADR-014.
