// Teclas y resortes que salen volando al pegar con el teclado (Babylon.js).
//
//   const fx = teclasVolando(BABYLON, punto, direccion, { teclado: nodoTeclado, suelo: 0 });
//   en cada cuadro:  fx.update(dt);   cuando fx.terminado sea true:  fx.dispose();
//
// punto: dónde pegó. direccion: hacia dónde iba el golpe. teclado: el nodo "Teclado"
// del arma en la mano; las teclas que salen desaparecen del arma hasta recargar (recargarTeclas.js).
// BABYLON puede ser el global o { Vector3, Quaternion }.

export function teclasVolando(B, punto, direccion, opciones = {}) {
  const { teclado, suelo = 0, cantidad = 16, arrancar = true } = opciones;   // las arrancadas se quedan fuera hasta recargar
  const azar = (a, b) => a + Math.random() * (b - a);
  const nodos = teclado.getChildTransformNodes(true);
  const teclas = nodos.filter((n) => /Tecla\d/.test(n.name) && n.isEnabled(false));
  // el resorte vive en el grupo "Impacto" del mismo GLB
  const resorte = opciones.resorte ?? null;
  const dir = direccion.clone().normalize();
  const piezas = [], quitadas = [];

  function lanzar(molde, escalaExtra) {
    const copia = molde.clone(`${molde.name}-vuela`, null);
    copia.setEnabled(true);
    // La tecla original puede estar oculta porque se dibuja junto con las demás (rigid-batch.ts).
    for (const m of [copia, ...copia.getChildMeshes()]) { m.isPickable = false; m.isVisible = true; }
    const escala = new B.Vector3(), giro = new B.Quaternion(), pos = new B.Vector3();
    molde.computeWorldMatrix(true).decompose(escala, giro, pos);
    copia.scaling.copyFrom(escala.scaleInPlace(escalaExtra));
    copia.rotationQuaternion = giro;
    copia.position.set(punto.x + azar(-0.12, 0.12), punto.y + azar(-0.07, 0.07), punto.z + azar(-0.12, 0.12));
    const vel = dir.scale(azar(0.8, 3.6));
    vel.x += azar(-1.4, 1.4); vel.y += azar(0.6, 3.4); vel.z += azar(-1.4, 1.4);
    piezas.push({ n: copia, vel, eje: new B.Vector3(azar(-1, 1), azar(-1, 1), azar(-1, 1)).normalize(), rps: azar(6, 22), quieta: false, base: copia.scaling.clone() });
  }

  for (let i = 0; i < cantidad && teclas.length; i++) {
    const molde = teclas.splice(Math.floor(Math.random() * teclas.length), 1)[0];
    lanzar(molde, 1.25);                       // un poco más grandes para que se vean
    if (arrancar) { molde.setEnabled(false); quitadas.push(molde); }
  }
  if (resorte) for (let i = 0; i < 5; i++) lanzar(resorte, 1.4);

  let t = 0;
  const fx = {
    terminado: false,
    quitadas,
    update(dt) {
      t += dt;
      for (const p of piezas) {
        if (!p.quieta) {
          p.vel.y -= 9.8 * dt;
          p.n.position.addInPlaceFromFloats(p.vel.x * dt, p.vel.y * dt, p.vel.z * dt);
          p.n.rotationQuaternion = B.Quaternion.RotationAxis(p.eje, p.rps * dt).multiply(p.n.rotationQuaternion);
          if (p.n.position.y < suelo + 0.008 && p.vel.y < 0) {
            p.n.position.y = suelo + 0.008;
            p.vel.set(p.vel.x * 0.55, -p.vel.y * 0.38, p.vel.z * 0.55);
            p.rps *= 0.55;
            if (p.vel.y < 0.35) p.quieta = true;
          }
        }
        if (t > 2.6) p.n.scaling.copyFrom(p.base).scaleInPlace(Math.max(0, 1 - (t - 2.6) / 0.5));
      }
      fx.terminado = t > 3.1;
    },
    dispose() {
      for (const p of piezas) p.n.dispose();
    },
  };
  return fx;
}
