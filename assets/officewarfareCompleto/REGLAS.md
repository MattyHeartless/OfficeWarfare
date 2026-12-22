# Office Warfare · Reglas del juego

El juego tiene **dos modos**: **Shooter** y **Prop Hunt**.

Shooter de temática godín, solo para los compañeros de la oficina.
Los números son **un punto de partida**: se ajustan jugando.

## Para todos los modos

| | |
|---|---|
| Vida de un godín | 100 |
| Pistola OW-2000 | 34 de daño · cargador de 13 |
| Rifle OW-M4 | 25 de daño · cargador de 30 · automático |
| Taza granada | 100 de daño en 4 m, baja con la distancia · explota en café |
| Disparo a la cabeza | daño ×2 |
| Reaparición | 5 s, en un punto `apariciones` de `nivel.json` |

- Al ser eliminado sale **"ESTÁS DESPEDIDO"**.
- Armas y munición aparecen en los puntos `objetos` de cada piso.
- La caja de impacto es igual para todos los personajes, sin importar su disfraz o accesorios.
- Antes de jugar, cada quien arma su godín en **Crear personaje** (su receta viaja a los demás).

## Modo 1: Shooter

**Mapa:** `escenario/OWNivel.glb` (muebles y coberturas siempre en su lugar).

- Todos son godines armados.
- **Todos contra todos**, 10 minutos: gana quien más despida.
- Se empieza con pistola; el M4 y las tazas se recogen en el edificio.
- Se puede jugar en los 6 pisos, usando puertas y ascensor.

## Modo 2: Prop Hunt (infección)

**Mapa:** `prophunt/OWNivelPH.glb` + objetos repartidos al azar en cada partida.

### Equipos
- **Escondidos:** se disfrazan de objetos. No disparan.
- **Cazadores:** godines armados con pistola y una taza granada. 1 cazador por cada 5 jugadores (mínimo 1).

### La ronda
1. El servidor elige una **semilla** y todos arman el mismo edificio con `props.repartir(semilla)`.
2. **30 s para esconderse.** Los cazadores esperan dentro del ascensor, con la pantalla en negro.
3. **5 minutos de cacería.**

### Escondidos
- Apuntan a un objeto y pulsan **F** para convertirse en él.
- **Q/R** giran, **T** los deja inmóviles (la cámara sigue libre), **X** vuelve a ser godín.
- Máximo **3 cambios** de disfraz por ronda después del tiempo de esconderse.
- Disfrazados pueden dejar hasta **3 clones** por ronda con **G**: copias inmóviles para engañar. Un disparo, golpe o taza las deshace; no dan puntos.
- Disfrazados corren más que los cazadores: **7 m/s**, y **9 m/s con Shift** (el cazador camina a 4.5 y corre a 7).
- La vida depende del tamaño del objeto (`disfraz.vida`: de 40 a 160). Grande aguanta más, pero se nota más.
- Cada **10 s** sueltan un silbido delator uno tras otro (con 1 s entre cada quien), que se oye desde donde están: más fuerte de cerca, por el lado en que quedan y apagado si hay paredes en medio.
- Pueden usar puertas y ascensor, también disfrazados.

### Cazadores
- Disparar a un objeto de verdad **no tiene castigo**.
- Tienen 5 minutos para encontrar a todas las presas.
- Solo hay una taza granada por ronda.

### Infección
- Al encontrar a un escondido, **se convierte en cazador** (5 s después, como su godín). Nadie se queda mirando.
- Si se acaba el tiempo, ganan las **presas que sigan escondidas**.
- Si encuentran a todas, ganan los **cazadores** y se menciona a la presa que más aguantó.

### Rondas y puntos
- Quien crea la sala elige tiempo de cacería, tiempo para esconderse y número de rondas.
- Cada ronda empieza con un cazador al azar entre quienes menos veces lo han sido.
- Presa: hasta **100** puntos según cuánto aguante, **+50** si sobrevive la ronda.
- Cazador: **50** por cada presa que encuentre.
- **Tab** muestra la tabla. Al final hay podio con 1.º, 2.º y 3.er lugar.

## Qué hay que sincronizar en multijugador

| Dato | Cuándo |
|---|---|
| Receta del personaje | al entrar |
| Semilla del prop hunt | al empezar la ronda |
| Posición, giro, animación | continuo |
| Disfraz (`id` del objeto), giro e inmóvil | al cambiar |
| Puertas y llamadas del ascensor | al usarlas |
| Disparos, daño, quién es cazador | al ocurrir (lo decide el servidor) |
