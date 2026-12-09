// Escenario de Office Warfare: puertas animadas y colisiones (three.js).
//
//   const nivel = await Nivel.cargar("./");
//   scene.add(nivel.objeto);
//   en cada cuadro:  nivel.update(dt);
//   mover al jugador: nivel.mover(posPies, velocidad, dt);
//   abrir/cerrar:     nivel.usar(posPies);
//   botones del ascensor:
//       const b = nivel.botonMirado(posCamara, dirCamara);  if (b) nivel.pulsar(b);
//       (o directo: nivel.llamar(piso), con piso de 0 a 5)
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const CELDA = 4;           // tamaño de la rejilla de colisiones (m)

export class Nivel {
  static async cargar(ruta = "./", modelo = "OWNivel.glb", json = "nivel.json") {
    const [gltf, datos] = await Promise.all([
      new GLTFLoader().loadAsync(ruta + modelo),
      fetch(ruta + json).then((r) => r.json()),
    ]);
    return new Nivel(gltf, datos);
  }

  constructor(gltf, datos) {
    this.objeto = gltf.scene;
    this.datos = datos;
    this.mixer = new THREE.AnimationMixer(this.objeto);
    this.alSonar = null;          // (nombreSonido, posicion, segundos) => {}
    this.cuerpos = new Set();     // posiciones de pies que pasaron por mover()

    this.puertas = datos.puertas.map((p) => {
      const accion = (sufijo) => {
        const clip = THREE.AnimationClip.findByName(gltf.animations, `${p.nombre}_${sufijo}`);
        const a = this.mixer.clipAction(clip);
        a.setLoop(THREE.LoopOnce);
        a.clampWhenFinished = true;
        return a;
      };
      return { ...p, abierta: false, bloquea: true, espera: 0,
               abrir: accion("Abrir"), cerrar: accion("Cerrar"),
               punto: new THREE.Vector3(...p.centro) };
    });

    // rejilla en el plano XZ para no revisar cientos de cajas en cada paso
    this.rejilla = new Map();
    this.agregarCajas(datos.colisiones);
    this.#crearAscensor();
  }

  // ------------------------------------------------------- cajas y disparos
  #celdas(c, fn) {
    for (let i = Math.floor(c[0] / CELDA); i <= Math.floor(c[3] / CELDA); i++)
      for (let k = Math.floor(c[2] / CELDA); k <= Math.floor(c[5] / CELDA); k++)
        fn(i + "," + k);
  }

  /** Agrega cajas de colision [minX,minY,minZ,maxX,maxY,maxZ] (objetos sueltos). */
  agregarCajas(cajas) {
    for (const c of cajas) this.#celdas(c, (llave) => {
      if (!this.rejilla.has(llave)) this.rejilla.set(llave, []);
      this.rejilla.get(llave).push(c);
    });
  }

  quitarCajas(cajas) {
    for (const c of cajas) this.#celdas(c, (llave) => {
      const lista = this.rejilla.get(llave);
      const i = lista?.indexOf(c) ?? -1;
      if (i >= 0) lista.splice(i, 1);
    });
  }

  /** Distancia a la que un rayo entra en una caja (Infinity si no la toca). */
  static rayoCaja(o, d, c) {
    let t0 = 0, t1 = Infinity;
    for (const [i, e] of [[0, "x"], [1, "y"], [2, "z"]]) {
      if (Math.abs(d[e]) < 1e-9) {
        if (o[e] < c[i] || o[e] > c[i + 3]) return Infinity;
        continue;
      }
      let a = (c[i] - o[e]) / d[e], b = (c[i + 3] - o[e]) / d[e];
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, b);
      if (t0 > t1) return Infinity;
    }
    return t0;
  }

  /** Primer muro o puerta cerrada que toca un rayo (para balas y la vista). */
  rayo(origen, dir, max = 100) {
    let min = max;
    for (const c of this.datos.colisiones) min = Math.min(min, Nivel.rayoCaja(origen, dir, c));
    for (const p of this.puertas)
      if (p.bloquea) min = Math.min(min, Nivel.rayoCaja(origen, dir, p.caja));
    return min;
  }

  // ---------------------------------------------------------------- puertas
  puertaCercana(pos, alcance = 2.2) {
    let mejor = null, min = alcance;
    for (const p of this.puertas) {
      if (Math.abs(p.punto.y - (pos.y + 1.1)) > 1.2) continue;
      const d = Math.hypot(p.punto.x - pos.x, p.punto.z - pos.z);
      if (d < min) { min = d; mejor = p; }
    }
    return mejor;
  }

  alternar(puerta, jugador = null) {
    if (puerta.tipo === "corrediza") {
      // el ascensor solo abre donde esta la cabina; en otro piso, se llama
      const a = this.ascensor;
      if (a.viaje || puerta.piso !== a.piso) return this.llamar(puerta.piso);
    }
    return this.#accionar(puerta, jugador);
  }

  #estorbo(puerta, jugador) {
    for (const p of jugador ? [jugador, ...this.cuerpos] : this.cuerpos)
      if (this.#toca(p, 0.35, 1.7, puerta.caja)) return true;
    return false;
  }

  #accionar(puerta, jugador = null) {
    if (puerta.espera > 0) return false;
    // no cerrar con alguien en el marco
    if (puerta.abierta && this.#estorbo(puerta, jugador)) return false;
    const [sale, entra] = puerta.abierta
      ? [puerta.abrir, puerta.cerrar] : [puerta.cerrar, puerta.abrir];
    sale.stop();
    entra.reset().play();
    puerta.abierta = !puerta.abierta;
    puerta.bloquea = true;
    puerta.espera = entra.getClip().duration;
    this.alSonar?.(puerta.tipo === "corrediza" ? "ascensor"
      : puerta.abierta ? "puerta_abrir" : "puerta_cerrar", puerta.punto);
    return true;
  }

  usar(pos) {
    const p = this.puertaCercana(pos);
    return p ? this.alternar(p, pos) : false;
  }

  update(dt) {
    this.mixer.update(dt);
    for (const p of this.puertas) {
      if (p.espera > 0) p.espera -= dt;
      // al abrir deja pasar a la mitad; al cerrar bloquea desde el inicio
      p.bloquea = !p.abierta || p.espera > 0.35;
    }
    this.#moverAscensor(dt);
  }

  /** Quita a un personaje eliminado para que no estorbe en las puertas. */
  olvidar(pos) {
    this.cuerpos.delete(pos);
    this.ascensor.pasajeros.delete(pos);
  }

  // --------------------------------------------------------------- ascensor
  #crearAscensor() {
    const d = this.datos.ascensor;
    const nodo = (n) => this.objeto.getObjectByName(n);
    const hojas = (n) => ["A", "B"].map((l) => nodo(`Ascensor_P${n + 1}_${l}`));
    this.ascensor = {
      piso: 0, altura: 0, viaje: null, cola: [], pausa: 0, pasajeros: new Set(),
      cabina: nodo(d.nodo),
      hojas: [nodo("Cabina_Puerta_A"), nodo("Cabina_Puerta_B")],
      hojasPiso: this.datos.pisos.map((_, n) => hojas(n)),
      puertas: this.datos.pisos.map((_, n) =>
        this.puertas.find((p) => p.nombre === `Ascensor_P${n + 1}`)),
    };

    // indicador de piso: un solo dibujo compartido por todas las pantallas
    const lienzo = document.createElement("canvas");
    lienzo.width = 192; lienzo.height = 80;
    const textura = new THREE.CanvasTexture(lienzo);
    textura.colorSpace = THREE.SRGBColorSpace;
    this.indicador = { lienzo, textura, texto: "" };
    const pantalla = new THREE.PlaneGeometry(0.48, 0.2);
    const material = new THREE.MeshBasicMaterial({ map: textura, toneMapped: false });
    const poner = (padre, pos, mira) => {
      const m = new THREE.Mesh(pantalla, material);
      m.position.set(...pos);
      m.rotation.y = mira * Math.PI / 2;
      padre.add(m);
    };
    poner(this.ascensor.cabina, d.indicadorCabina, 1);
    d.indicadores.forEach((pos, n) => poner(nodo(`Piso${n + 1}`), pos, -1));

    // brillo de los botones pulsados
    const [w, h] = d.tamanoBoton;
    const luz = new THREE.MeshBasicMaterial({ color: 0xffd000, transparent: true,
      opacity: 0.45, depthWrite: false, toneMapped: false });
    this.botones = d.botones.map((b) => {
      const brillo = new THREE.Mesh(new THREE.PlaneGeometry(w, h), luz);
      brillo.position.set(b.pos[0] + b.normal[0] * 0.004, b.pos[1], b.pos[2]);
      brillo.rotation.y = b.normal[0] * Math.PI / 2;
      brillo.visible = false;
      (b.tipo === "cabina" ? this.ascensor.cabina : nodo(`Piso${b.piso + 1}`)).add(brillo);
      return { ...b, brillo };
    });
    this.#pintarIndicador();
  }

  #pintarIndicador() {
    const a = this.ascensor;
    const actual = Math.round(a.altura / 3.6) + 1;
    const flecha = !a.viaje ? "" : a.viaje.a > a.viaje.de ? "▲ " : "▼ ";
    const texto = flecha + actual;
    if (texto === this.indicador.texto) return;
    this.indicador.texto = texto;
    const c = this.indicador.lienzo.getContext("2d");
    c.fillStyle = "#101010"; c.fillRect(0, 0, 192, 80);
    c.fillStyle = "#ff5a36"; c.font = "bold 56px monospace";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(texto, 96, 44);
    this.indicador.textura.needsUpdate = true;
  }

  /** true si esos pies estan dentro de la cabina. */
  dentroCabina(pos) {
    const [x0, z0, x1, z1] = this.datos.ascensor.interior;
    return pos.x > x0 - 0.1 && pos.x < x1 && pos.z > z0 && pos.z < z1 &&
           Math.abs(pos.y - this.ascensor.altura) < 0.8;
  }

  /** Pide el ascensor en un piso (0 a 5): sirve para llamar y para viajar. */
  llamar(piso) {
    const a = this.ascensor;
    if (!a.viaje && piso === a.piso && !a.cola.length) {
      const puerta = a.puertas[piso];
      if (puerta.abierta) return true;
      if (puerta.espera <= 0) return this.#accionar(puerta);
    }
    if (a.viaje?.a !== piso && !a.cola.includes(piso)) a.cola.push(piso);
    return true;
  }

  /** Boton al que apunta un rayo (para la mira o el clic). */
  botonMirado(origen, dir, alcance = 3) {
    const [w, h] = this.datos.ascensor.tamanoBoton;
    let mejor = null, min = alcance;
    for (const b of this.botones) {
      const y = b.pos[1] + (b.tipo === "cabina" ? this.ascensor.altura : 0);
      if (dir.x * b.normal[0] >= 0) continue;          // por detras
      const t = (b.pos[0] - origen.x) / dir.x;
      if (t <= 0 || t > min) continue;
      if (Math.abs(origen.y + dir.y * t - y) > h / 2 + 0.01) continue;
      if (Math.abs(origen.z + dir.z * t - b.pos[2]) > w / 2 + 0.01) continue;
      mejor = b; min = t;
    }
    return mejor;
  }

  pulsar(boton) {
    this.alSonar?.("boton", new THREE.Vector3(...boton.pos));
    return this.llamar(boton.piso);
  }

  #moverAscensor(dt) {
    const a = this.ascensor;
    const v = a.viaje;
    if (v) {
      v.t = Math.min(1, v.t + dt / v.dura);
      const s = v.t * v.t * (3 - 2 * v.t);             // arranque y freno suaves
      a.altura = (v.de + (v.a - v.de) * s) * 3.6;
      for (const p of a.pasajeros) p.y = a.altura + 0.007;
      if (v.t === 1) {
        a.piso = v.a;
        a.viaje = null;
        a.pasajeros.clear();
        this.alSonar?.("ascensor_llega", a.puertas[a.piso].punto);
        this.#accionar(a.puertas[a.piso]);
      }
    } else if (a.cola.length) {
      const puerta = a.puertas[a.piso];
      if (a.cola[0] === a.piso) {
        if (puerta.abierta) a.cola.shift();
        else if (puerta.espera <= 0) { a.cola.shift(); this.#accionar(puerta); }
      } else if (puerta.abierta) {
        a.pausa += dt;
        if (a.pausa > 0.8) this.#accionar(puerta);     // espera si hay alguien
      } else if (puerta.espera <= 0) {
        a.pausa = 0;
        const destino = a.cola.shift();
        a.viaje = { de: a.piso, a: destino, t: 0,
                    dura: Math.abs(destino - a.piso) * 1.5 + 0.8 };
        for (const p of this.cuerpos) if (this.dentroCabina(p)) a.pasajeros.add(p);
        this.alSonar?.("ascensor_viaje", puerta.punto, a.viaje.dura);
      }
    }
    a.cabina.position.y = a.altura;
    // las puertas de la cabina copian a las del piso donde esta
    a.hojas.forEach((hoja, i) => (hoja.position.z = a.hojasPiso[a.piso][i].position.z));
    for (const b of this.botones)
      b.brillo.visible = a.cola.includes(b.piso) || a.viaje?.a === b.piso;
    this.#pintarIndicador();
  }

  // ------------------------------------------------------------- colisiones
  #toca(pos, radio, alto, c) {
    return pos.x + radio > c[0] && pos.x - radio < c[3] &&
           pos.y + alto > c[1] && pos.y < c[4] &&
           pos.z + radio > c[2] && pos.z - radio < c[5];
  }

  choques(pos, radio, alto) {
    const hallados = [];
    for (let i = Math.floor((pos.x - radio) / CELDA); i <= Math.floor((pos.x + radio) / CELDA); i++)
      for (let k = Math.floor((pos.z - radio) / CELDA); k <= Math.floor((pos.z + radio) / CELDA); k++)
        for (const c of this.rejilla.get(i + "," + k) ?? [])
          if (this.#toca(pos, radio, alto, c)) hallados.push(c);
    for (const p of this.puertas)
      if (p.bloquea && this.#toca(pos, radio, alto, p.caja)) hallados.push(p.caja);
    return hallados;
  }

  /**
   * Mueve un personaje. `pos` son sus PIES y `vel` su velocidad (se modifican).
   * Sube escalones solo. Devuelve true si está apoyado en el suelo.
   */
  mover(pos, vel, dt, { radio = 0.3, alto = 1.7, escalon = 0.35, gravedad = 18 } = {}) {
    const pasos = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / pasos;
    let enSuelo = false;
    this.cuerpos.add(pos);
    if (this.ascensor.pasajeros.has(pos)) {      // viajando: no salirse
      const [x0, z0, x1, z1] = this.datos.ascensor.interior;
      const clamp = THREE.MathUtils.clamp;
      pos.x = clamp(pos.x + vel.x * dt, x0 + radio, x1 - radio);
      pos.z = clamp(pos.z + vel.z * dt, z0 + radio, z1 - radio);
      pos.y = this.ascensor.altura + 0.007;
      vel.y = 0;
      return true;
    }
    for (let n = 0; n < pasos; n++) {
      for (const eje of ["x", "z"]) {
        const antes = pos[eje];
        pos[eje] += vel[eje] * h;
        const cajas = this.choques(pos, radio, alto);
        if (!cajas.length) continue;
        const cima = Math.max(...cajas.map((c) => c[4]));
        const subida = cima - pos.y;
        const yAntes = pos.y;
        pos.y = cima + 0.001;
        if (subida > escalon || this.choques(pos, radio, alto).length) {
          pos.y = yAntes;
          pos[eje] = antes;
        }
      }
      vel.y -= gravedad * h;
      const yAntes = pos.y;
      pos.y += vel.y * h;
      const cajas = this.choques(pos, radio, alto);
      enSuelo = false;
      if (cajas.length) {
        if (vel.y <= 0) {
          pos.y = Math.max(...cajas.map((c) => c[4])) + 0.001;
          if (pos.y > yAntes + escalon) pos.y = yAntes;
          enSuelo = true;
        } else {
          pos.y = yAntes;
        }
        vel.y = 0;
      }
    }
    return enSuelo;
  }

  /** Oculta pisos que el jugador no puede ver (mejora el rendimiento). */
  mostrarAlrededor(altura) {
    const actual = Math.floor((altura + 0.5) / 3.6);
    for (let i = 0; i < 6; i++)
      this.objeto.getObjectByName(`Piso${i + 1}`).visible = Math.abs(i - actual) <= 1;
    this.objeto.getObjectByName("Azotea").visible = actual >= 4;
  }
}
