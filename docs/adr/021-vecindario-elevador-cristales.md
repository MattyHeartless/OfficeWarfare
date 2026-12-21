# 021 · Elevador y cristales por mapa

Fecha: 2026-12-21. Estado: aplicado.

## Contexto
El elevador solo existía en el edificio de oficinas (6 pisos de 3.6 m) y no había nada rompible.

## Decisión
- Cada mapa describe su elevador en `mapLift(id)` (interior, botones y altura de cada parada). El estado guarda el destino en metros (`lift.toY`).
- Los cristales rotos viven en `mapState.broken` (posiciones de `mapPanes(id)`). Solo el servidor los rompe: bala, golpe o taza. La bala se queda en el cristal que rompe.
- Protocolo 37: hasta 8 paradas, hasta 96 puertas (el límite de 24 no alcanzaba para las 65 del Vecindario) y la lista `broken`.

## Consecuencias
Cliente y servidor deben actualizarse juntos. Las luces de farolas y lámparas son solo del cliente: seis luces que se mueven a las lámparas más cercanas.
