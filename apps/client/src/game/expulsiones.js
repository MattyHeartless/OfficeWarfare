// Lo que cada arma escupe al disparar (Babylon.js).
//
//   const exp = crearExpulsiones(BABYLON, scene, moldes, { suelo: (pos) => 0, alRebotar });
//   al disparar:      exp.disparar('ow-2000', { puerto: nodoEjectPort, boca: nodoMuzzle });
//   en cada cuadro:   exp.update(dt);
//
// moldes = { casquillo, casquilloRifle, grapa }: las mallas Casquillo, CasquilloRifle y
// GrapaUsada de OWExpulsiones.glb. Todo se recicla: no crea nada nuevo al disparar.
// BABYLON = global, o { Vector3, Quaternion, Color3, StandardMaterial, MeshBuilder, DynamicTexture, Mesh }
// (con paquetes ES importar también "@babylonjs/core/Meshes/instancedMesh").

const TINTAS = ['#00b7e8', '#ec1e8c', '#ffd400', '#17181c'];

export function crearExpulsiones(B, scene, moldes, opciones = {}) {
  const suelo = opciones.suelo ?? (() => 0);
  const azar = (a, b) => a + Math.random() * (b - a);

  function plano(color, emisivo) {
    const m = new B.StandardMaterial(`exp-${color}`, scene);
    m.diffuseColor = B.Color3.FromHexString(color); m.specularColor = new B.Color3(0.4, 0.4, 0.4);
    m.emissiveColor = B.Color3.FromHexString(color).scale(emisivo);
    return m;
  }
  function reserva(molde, cuantos) {
    molde.isVisible = false; molde.isPickable = false;
    const items = Array.from({ length: cuantos }, (_, i) => {
      const m = molde.createInstance(`exp-${molde.name}-${i}`);
      m.isPickable = false; m.rotationQuaternion = B.Quaternion.Identity(); m.setEnabled(false);
      return { m, viva: false, vel: new B.Vector3(), eje: new B.Vector3(1, 0, 0), rps: 0, t: 0, vida: 1, tam: 1 };
    });
    let sig = 0;
    return { items, tomar: () => items[sig++ % items.length] };
  }
  const esfera = (nombre, color, emisivo, diametro) => {
    const m = B.MeshBuilder.CreateSphere(nombre, { diameter: diametro, segments: 4 }, scene);
    m.material = plano(color, emisivo);
    return m;
  };

  // Alcanzan para ~10 s de residuos en el piso; si se acaban, se recicla el más viejo.
  const EN_PISO = 10;
  const casquillos = reserva(moldes.casquillo, 80);
  const casquillosRifle = reserva(moldes.casquilloRifle, 160);
  const grapas = reserva(moldes.grapa, 160);
  const tinta = TINTAS.map((c, i) => reserva(esfera(`exp-tinta${i}`, c, 0.35, 0.012), 60));
  const chispas = ['#7fe3ff', '#ffe066'].map((c, i) => reserva(esfera(`exp-chispa${i}`, c, 1, 0.012), 50));
  const manchas = TINTAS.map((c, i) => {
    const d = B.MeshBuilder.CreateCylinder(`exp-mancha${i}`, { diameter: 0.05, height: 0.002, tessellation: 12 }, scene);
    d.material = plano(c, 0.25);
    return reserva(d, 90);
  });

  // nubecitas: humo gris, tóner negro y destello
  const tex = new B.DynamicTexture('exp-nube', 64, scene, true);
  const c = tex.getContext(), g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64); tex.hasAlpha = true; tex.update();
  function nubes(hex, cuantas) {
    const mat = new B.StandardMaterial(`exp-nube-${hex}`, scene);
    mat.emissiveColor = B.Color3.FromHexString(hex); mat.disableLighting = true;
    mat.opacityTexture = tex; mat.disableDepthWrite = true;
    const items = Array.from({ length: cuantas }, (_, i) => {
      const m = B.MeshBuilder.CreatePlane(`exp-p-${hex}-${i}`, { size: 1 }, scene);
      m.material = mat; m.billboardMode = B.Mesh.BILLBOARDMODE_ALL; m.isPickable = false; m.setEnabled(false);
      return { m, viva: false, vel: new B.Vector3(), t: 0, vida: 1, tam: 1, alfa: 1 };
    });
    let sig = 0;
    return { items, tomar: () => items[sig++ % items.length] };
  }
  const humo = nubes('#b9bec6', 24), toner = nubes('#26272c', 24), destello = nubes('#9fe8ff', 10);

  const arriba = new B.Vector3(0, 1, 0), pos = new B.Vector3(), frente = new B.Vector3(), lado = new B.Vector3();

  function lanzar(res, r, d, f, giro, tam, vida) {
    const p = res.tomar();
    p.viva = true; p.t = 0; p.vida = vida; p.tam = tam; p.quieta = false; p.rebotes = 0;
    p.m.setEnabled(true); p.m.position.copyFrom(pos); p.m.scaling.setAll(tam);
    p.vel.set(lado.x * r + frente.x * f, d, lado.z * r + frente.z * f);
    p.eje.set(azar(-1, 1), azar(-1, 1), azar(-1, 1)).normalize();
    p.rps = giro;
    B.Quaternion.RotationAxisToRef(p.eje, azar(0, 6), p.m.rotationQuaternion);
    return p;
  }
  function nube(res, tam, vida, alfa, sube = 0.18) {
    const p = res.tomar();
    p.viva = true; p.t = 0; p.vida = vida; p.tam = tam; p.alfa = alfa;
    p.m.setEnabled(true); p.m.position.copyFrom(pos);
    p.vel.set(lado.x * azar(0, 0.12), azar(sube * 0.5, sube), lado.z * azar(0, 0.12));
  }

  const RECETAS = {
    'ow-2000': (arma) => {
      Object.assign(lanzar(casquillos, azar(1.1, 1.8), azar(1.2, 1.9), azar(-0.5, -0.1), azar(14, 28), 1.7, 5), { arma, piso: 0.01 });
      nube(humo, 0.07, 0.45, 0.45);
    },
    'ow-m4': (arma) => {
      Object.assign(lanzar(casquillosRifle, azar(1.7, 2.7), azar(0.9, 1.7), azar(-0.4, 0.4), azar(16, 32), 1.5, 5), { arma, piso: 0.009 });
      nube(humo, 0.09, 0.5, 0.4);
    },
    'ow-engrapadora': (arma) => {
      for (let i = 0; i < 2; i++) Object.assign(lanzar(grapas, azar(0.5, 1.6), azar(0.9, 1.9), azar(-0.6, 0.3), azar(18, 34), 3, 5), { arma, piso: 0.004 });
      for (let i = 0; i < 3; i++) lanzar(chispas[1], azar(0.4, 1.4), azar(0.4, 1.4), azar(-0.4, 0.8), 0, 0.8, azar(0.1, 0.25));
    },
    'ow-impresora': () => {
      for (let i = 0; i < 9; i++) {
        const color = Math.floor(Math.random() * 4);
        const p = lanzar(tinta[color], azar(-0.9, 1.4), azar(0.7, 2.4), azar(-0.8, 0.9), 0, azar(0.6, 1.5), 3);
        p.color = color; p.mancha = true;
      }
      nube(toner, 0.14, 0.7, 0.75);
    },
    'ow-rayo': () => {
      for (let i = 0; i < 12; i++) lanzar(chispas[i % 2], azar(-1.6, 1.6), azar(0.2, 2.2), azar(-1, 1), 0, azar(0.7, 1.4), azar(0.18, 0.4));
      nube(destello, 0.16, 0.12, 0.9, 0);
      nube(humo, 0.08, 0.7, 0.3, 0.3);
    },
  };
  const fisicas = [casquillos, casquillosRifle, grapas, ...tinta, ...chispas];

  return {
    /** puerto y boca son los nodos EjectPort y Muzzle del arma que disparó. */
    disparar(arma, { puerto, boca }) {
      const receta = RECETAS[arma];
      if (!receta) return;
      puerto.computeWorldMatrix(true); boca.computeWorldMatrix(true);
      pos.copyFrom(puerto.getAbsolutePosition());
      boca.getAbsolutePosition().subtractToRef(pos, frente);
      frente.y = 0; frente.normalize();
      B.Vector3.CrossToRef(arriba, frente, lado);            // lado derecho del arma
      receta(arma);
    },
    update(dt) {
      for (const res of fisicas) for (const p of res.items) {
        if (!p.viva) continue;
        p.t += dt;
        if (p.t > p.vida) { p.viva = false; p.m.setEnabled(false); continue; }
        if (!p.quieta) {
          p.vel.y -= 9.8 * dt;
          p.m.position.addInPlaceFromFloats(p.vel.x * dt, p.vel.y * dt, p.vel.z * dt);
          if (p.rps) p.m.rotationQuaternion = B.Quaternion.RotationAxis(p.eje, p.rps * dt).multiply(p.m.rotationQuaternion);
          const piso = suelo(p.m.position) + (p.piso ?? 0.003);
          if (p.vel.y < 0 && p.m.position.y <= piso) {
            p.m.position.y = piso;
            if (p.mancha) {                                   // la tinta mancha el piso
              p.viva = false; p.m.setEnabled(false);
              const m = manchas[p.color].tomar();
              m.viva = true; m.t = 0; m.vida = EN_PISO; m.tam = p.tam * azar(0.6, 1.2);
              m.m.setEnabled(true); m.m.position.copyFrom(p.m.position); m.m.scaling.set(m.tam, 1, m.tam * azar(0.7, 1.3));
              continue;
            }
            p.rebotes++;
            if (p.rebotes === 1 && p.arma) opciones.alRebotar?.(p.arma, p.m.position);
            p.vel.set(p.vel.x * 0.5, -p.vel.y * 0.34, p.vel.z * 0.5); p.rps *= 0.55;
            if (p.vel.y < 0.3) {                              // queda acostado
              p.quieta = true; p.vida = p.t + EN_PISO;
              B.Quaternion.RotationYawPitchRollToRef(azar(0, 6.28), Math.PI / 2, 0, p.m.rotationQuaternion);
            }
          }
        }
        const queda = p.vida - p.t;
        if (queda < 0.4) p.m.scaling.setAll(p.tam * queda / 0.4);
      }
      for (const res of manchas) for (const p of res.items) {
        if (!p.viva) continue;
        p.t += dt;
        if (p.t > p.vida) { p.viva = false; p.m.setEnabled(false); } else if (p.t > p.vida - 1) p.m.scaling.x = p.m.scaling.z = p.tam * (p.vida - p.t);
      }
      for (const res of [humo, toner, destello]) for (const p of res.items) {
        if (!p.viva) continue;
        p.t += dt;
        const k = p.t / p.vida;
        if (k >= 1) { p.viva = false; p.m.setEnabled(false); continue; }
        p.m.position.addInPlaceFromFloats(p.vel.x * dt, p.vel.y * dt, p.vel.z * dt);
        p.m.scaling.setAll(p.tam * (0.4 + 1.1 * k));
        p.m.visibility = p.alfa * (1 - k);
      }
    },
    vivos: () => [...fisicas, ...manchas].reduce((n, r) => n + r.items.filter((p) => p.viva).length, 0),
    limpiar() { for (const res of [...fisicas, ...manchas, humo, toner, destello]) for (const p of res.items) { p.viva = false; p.m.setEnabled(false); } },
  };
}
