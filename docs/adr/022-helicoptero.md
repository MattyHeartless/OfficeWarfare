# 022 · Helicóptero piloteable

Fecha: 2026-12-21. Estado: aplicado (protocolo 38).

## Decisión
- El estado vive en `mapState.heli`. El servidor decide quién sube, el vuelo, los choques y los disparos (`packages/simulation/src/helicopter.ts`); ajustes en `heliConfig`.
- El morro sigue al ratón con límites (`heliConfig.tilt`, con la inclinación exagerada 1.5 veces porque la cámara gira junto con él); muy inclinado, además se desliza.
- El daño por caída vale en todo el Vecindario, no solo al saltar del aparato; en el elevador no cuenta.
- El cliente no predice el vuelo: suaviza lo que manda el servidor y pone la cámara detrás con la misma fórmula que usa el servidor para apuntar.
- Quien pilota va en la cabina y puede recibir disparos; el aparato no tiene vida. Abandonado, regresa al helipuerto a los 45 s.

## Consecuencias
En línea, el control del helicóptero responde con el retraso de la conexión. Los choques usan cajas a lo largo del fuselaje y no cuentan las aspas.
