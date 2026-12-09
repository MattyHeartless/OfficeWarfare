# Evidencia · edificio de seis pisos

La evidencia se genera desde reportes aprobados mediante `node tools/record-phase-evidence.mjs --map=office-tower`. El exportador exige todas las suites, prueba del edificio local y prueba de dos navegadores; no acepta pruebas fallidas u omitidas. Conserva evidencia de fases anteriores.

- `verification.json`: recurso importado, conteos de pruebas, estados reales y mediciones.
- `office-tower-first-person.png`: modelo y escenario en juego.
- `office-tower-production.png`: cliente compilado sin herramientas de desarrollo.
- `office-tower-sixth-floor.png`: salida del ascensor al sexto piso desde un cliente real.
- `lan.json`: comprobación adicional aprobada por IP desde este PC, sin atribuirla a otro dispositivo físico.

La subida de escaleras hasta los seis pisos se prueba en simulación pura; el viaje de ascensor y puertas se prueban también con WebSockets y dos procesos de navegador. Ocho contextos gráficos siguen probándose en el mapa anterior; no se declara rendimiento objetivo del edificio con ocho jugadores.
