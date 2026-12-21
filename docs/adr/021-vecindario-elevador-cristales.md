# 021 · Elevador y cristales por mapa

Fecha: 2026-12-21. Estado: aplicado.

## Contexto
El elevador solo existía en el edificio de oficinas (6 pisos de 3.6 m) y no había nada rompible.

## Decisión
- Cada mapa describe su elevador en `liftSpec(id)` (interior, botones, paradas y altura entre pisos).
- Los cristales rotos viven en `mapState.broken` (posiciones de `mapPanes(id)`). Solo el servidor los rompe: bala, golpe o taza. La bala se queda en el cristal que rompe.
- Protocolo 37: hasta 8 paradas, hasta 96 puertas (el límite de 24 no alcanzaba para las 65 del Vecindario) y la lista `broken`. Las luces son seis que se reparten entre lámparas y farolas cercanas.

## Consecuencias
Cliente y servidor deben actualizarse juntos. Las luces son solo del cliente.
