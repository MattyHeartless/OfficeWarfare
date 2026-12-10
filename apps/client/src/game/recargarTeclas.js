// Recarga del teclado: las teclas que faltan entran volando una por una (Babylon.js).
//
//   const r = recargarTeclas(BABYLON, nodoTeclado, { alPoner: () => sonarClic() });
//   en cada cuadro:  r.update(dt);   termina cuando r.terminado sea true.
//   si se interrumpe (cambio de arma, muerte):  r.cancelar();   las ya puestas se quedan.
//
// Funciona con cualquier cantidad de teclas faltantes. Va junto con el clip "Recargar"
// (primera persona) o "Recargar_Teclado" (personaje). BABYLON = { Vector3, Quaternion }.

export function recargarTeclas(B, teclado, opciones = {}) {
  const { inicio = 0.35, fin = 1.55, vuelo = 0.14, alPoner = null } = opciones;
  // se llenan en orden, del mango hacia la punta
  const faltan = teclado.getChildTransformNodes(true)
    .filter((n) => /Tecla\d/.test(n.name) && !n.isEnabled(false))
    .sort((a, b) => (a.position.y - b.position.y) || (a.position.x - b.position.x));
  const paso = faltan.length > 1 ? (fin - vuelo - inicio) / (faltan.length - 1) : 0;
  // en el espacio del arma: +Z es el lado de las teclas
  const origen = new B.Vector3(-0.17, 0.02, 0.2);
  const cola = faltan.map((n, i) => ({
    n, sale: inicio + i * paso, casa: n.position.clone(), escala: n.scaling.clone(),
    giro: n.rotationQuaternion ? n.rotationQuaternion.clone() : null, estado: 0,
    eje: new B.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
  }));
  let t = 0;

  function acomodar(k) {
    k.n.position.copyFrom(k.casa); k.n.scaling.copyFrom(k.escala);
    k.n.rotationQuaternion = k.giro ? k.giro.clone() : null;
  }

  const r = {
    terminado: faltan.length === 0,
    total: faltan.length,
    puestas: 0,
    update(dt) {
      t += dt;
      for (const k of cola) {
        if (k.estado === 2 || t < k.sale) continue;
        const u = (t - k.sale) / vuelo;
        if (k.estado === 0) { k.estado = 1; k.n.setEnabled(true); }
        if (u < 1) {
          B.Vector3.LerpToRef(origen, k.casa, u * u, k.n.position);
          k.n.position.z += Math.sin(Math.PI * u) * 0.07;
          k.n.rotationQuaternion = B.Quaternion.RotationAxis(k.eje, (1 - u) * 5);
          k.n.scaling.copyFrom(k.escala).scaleInPlace(1.5 - 0.5 * u);
        } else if (u < 1.8) {                       // se hunde al encajar
          acomodar(k);
          k.n.position.z -= Math.sin(Math.PI * (u - 1) / 0.8) * 0.004;
        } else {
          acomodar(k); k.estado = 2; r.puestas++;
          if (alPoner) alPoner(k.n, r.puestas);
        }
      }
      r.terminado = r.puestas === r.total;
    },
    cancelar() {
      for (const k of cola) if (k.estado === 1) { acomodar(k); k.n.setEnabled(false); k.estado = 0; }
      r.terminado = true;
    },
  };
  return r;
}
