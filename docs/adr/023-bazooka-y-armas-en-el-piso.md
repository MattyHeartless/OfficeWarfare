# ADR 023: bazooka y armas que salen en el piso

## Decisión
- El cohete es un objeto del servidor (`packages/simulation/src/rocket.ts`): vuela a 45 m/s, explota al tocar algo y viaja en el snapshot (`rockets`). El cliente solo lo dibuja.
- Francotirador y bazooka aparecen además en un punto al azar del mapa (recogibles `sniper` y `bazooka`). Se suman al equipo y se pierden al morir.
- No salen en Prop Hunt, «Corre por tu nómina» ni «Solo cuerpo a cuerpo». Siguen a la venta (bazooka 1500 clips).
- Protocolo 39.

## Balance (`packages/game-config`)
Un cohete por carga y 5 de reserva. Impacto directo 150; cerca, de 130 a 25 en 5.5 m; a quien dispara, la mitad. Helicóptero (2500): 1300 por impacto directo, hasta 700 si explota cerca. Francotirador reaparece a los 45 s y bazooka a los 60 s.

## Límites
El cohete sale de los ojos y se dibuja desde la boca del arma. No atraviesa agua de forma especial. Los demás jugadores la sostienen con la postura de arma larga, sin postura al hombro.
