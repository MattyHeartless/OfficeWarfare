// Prop hunt de Office Warfare: reparto aleatorio de objetos y disfraces.
//
//   const nivel = await Nivel.cargar("./", "OWNivelPH.glb", "nivelPH.json");
//   const props = await Props.cargar("./", nivel);
//   props.repartir(semilla);              // misma semilla = mismo edificio
//   const p = props.apuntado(ojos, dir);  // objeto al que apunta un jugador
//   const d = props.disfraz(p.id);        // { objeto, radio, alto, caja(pies, giro) }
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Nivel } from "../escenario/nivel.js";

const ALTO_PISO = 3.6;
const PASO = 0.65;        // hueco minimo alrededor de lo que va en medio
const ZONAS = [           // x0, z0, x1, z1: area principal y cuarto lateral
  [-14.84, -9.84, 9.88, 9.84],
  [10.12, 2.12, 14.84, 9.84],
];
const CON_SILLA = { escritorio: true, escritorio_mampara: true };
const SILLAS = ["silla_verde", "silla_verde", "silla_azul", "silla_roja",
                "silla_negra", "silla_roja"];    // la del piso

// generador de numeros repetible (mulberry32)
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const chocan = (a, b, hueco) =>
  a[0] - hueco < b[2] && a[2] + hueco > b[0] && a[1] - hueco < b[3] && a[3] + hueco > b[1];

export class Props {
  static async cargar(ruta, nivel) {
    const [gltf, datos] = await Promise.all([
      new GLTFLoader().loadAsync(ruta + "OWProps.glb"),
      fetch(ruta + "props.json").then((r) => r.json()),
    ]);
    return new Props(gltf, datos, nivel);
  }

  constructor(gltf, datos, nivel) {
    this.nivel = nivel;
    this.datos = datos;
    this.tipos = Object.fromEntries(datos.props.map((p) => [p.id, p]));
    this.modelos = Object.fromEntries(
      datos.props.map((p) => [p.id, gltf.scene.getObjectByName(p.nodo)]));
    this.lista = [];        // instancias puestas en el edificio
    this.mallas = [];
    this.cajas = [];
    this.semilla = null;
  }

  /** Caja en el mundo de un objeto puesto en `pos` (sus pies) con ese giro. */
  caja(id, pos, giro = 0) {
    const { tam: [w, h, d], base } = this.tipos[id];
    const c = Math.abs(Math.cos(giro)), s = Math.abs(Math.sin(giro));
    const ax = (w * c + d * s) / 2, az = (w * s + d * c) / 2;
    return [pos.x - ax, pos.y + base, pos.z - az, pos.x + ax, pos.y + base + h, pos.z + az];
  }

  limpiar() {
    for (const m of this.mallas) { m.removeFromParent(); m.dispose(); }
    this.nivel.quitarCajas(this.cajas);
    this.mallas = [];
    this.cajas = [];
    this.lista = [];
  }

  /** Llena el edificio al azar. */
  repartir(semilla) {
    this.limpiar();
    this.semilla = semilla >>> 0;
    const r = azar(this.semilla);
    this.nivel.datos.pisos.forEach((_, n) => this.#piso(n, r));
    this.#dibujar();
    return this.lista;
  }

  #piso(n, r) {
    const y = n * ALTO_PISO;
    const datos = this.nivel.datos;
    const rect = (c) => [c[0], c[2], c[3], c[5]];
    const fijas = datos.colisiones
      .filter((c) => c[4] > y + 0.05 && c[1] < y + 1.9).map(rect);
    const libres = [];      // zonas prohibidas: [x, z, radio]
    for (const p of datos.puertas) if (p.piso === n) libres.push([p.centro[0], p.centro[2], 1.7]);
    for (const p of datos.apariciones) if (p.piso === n) libres.push([p.pos[0], p.pos[2], 0.9]);
    for (const p of datos.objetos) if (p.piso === n) libres.push([p.pos[0], p.pos[2], 0.8]);
    libres.push([10, 0, 2.3]);                    // frente al ascensor
    const puestas = [], colgadas = [];

    const cabe = (a, hueco, huecoFijo) =>
      !fijas.some((b) => chocan(a, b, huecoFijo)) &&
      !puestas.some((b) => chocan(a, b.r, Math.min(hueco, b.hueco))) &&
      !libres.some(([x, z, rad]) => chocan(a, [x, z, x, z], rad));

    const pesos = Object.entries(this.datos.pisos[n]);
    const total = pesos.reduce((s, [, p]) => s + p, 0);
    const sortear = () => {
      let v = r() * total;
      for (const [id, p] of pesos) if ((v -= p) <= 0) return id;
      return pesos[0][0];
    };
    const meta = this.datos.porPiso - 6 + Math.floor(r() * 13);

    for (let k = 0, puesto = 0; puesto < meta && k < meta * 2; k++) {
      const id = sortear();
      const tipo = this.tipos[id];
      const [w, , d] = tipo.tam;
      for (let intento = 0; intento < 40; intento++) {
        const zona = ZONAS[r() < 0.88 ? 0 : 1];
        let x, z, giro;
        if (tipo.lugar === "pared") {
          const lado = Math.floor(r() * 4);       // de espaldas a un muro
          giro = [0, Math.PI, Math.PI / 2, -Math.PI / 2][lado];
          const largo = lado < 2 ? zona[2] - zona[0] : zona[3] - zona[1];
          const u = w / 2 + r() * Math.max(0, largo - w);
          if (lado === 0) { x = zona[0] + u; z = zona[1] + d / 2; }
          else if (lado === 1) { x = zona[0] + u; z = zona[3] - d / 2; }
          else if (lado === 2) { x = zona[0] + d / 2; z = zona[1] + u; }
          else { x = zona[2] - d / 2; z = zona[1] + u; }
        } else {
          giro = Math.floor(r() * 4) * (Math.PI / 2);
          x = zona[0] + 0.7 + r() * Math.max(0, zona[2] - zona[0] - 1.4);
          z = zona[1] + 0.7 + r() * Math.max(0, zona[3] - zona[1] - 1.4);
        }
        x = Math.round(x * 100) / 100;
        z = Math.round(z * 100) / 100;
        const pos = { x, y, z };
        const caja = this.caja(id, pos, giro);
        const huella = rect(caja);

        if (tipo.lugar === "colgado") {
          if (colgadas.some((b) => chocan(huella, b, 1.5))) continue;
          colgadas.push(huella);
          this.#poner(id, n, pos, giro, caja);
          puesto++;
          break;
        }
        // un escritorio llega con su silla
        let silla = null;
        const ocupa = [...huella];
        if (CON_SILLA[id]) {
          const sp = { x: x + Math.sin(giro) * 0.78, y, z: z + Math.cos(giro) * 0.78 };
          const sc = this.caja(SILLAS[n], sp, giro);
          silla = { pos: sp, caja: sc };
          ocupa[0] = Math.min(ocupa[0], sc[0]); ocupa[1] = Math.min(ocupa[1], sc[2]);
          ocupa[2] = Math.max(ocupa[2], sc[3]); ocupa[3] = Math.max(ocupa[3], sc[5]);
        }
        const pared = tipo.lugar === "pared";
        const hueco = pared ? 0.08 : PASO;
        if (!cabe(ocupa, hueco, pared ? -0.001 : PASO)) continue;
        puestas.push({ r: ocupa, hueco });
        this.#poner(id, n, pos, giro, caja);
        if (silla) this.#poner(SILLAS[n], n, silla.pos, giro, silla.caja);
        puesto++;
        break;
      }
    }
  }

  #poner(id, piso, pos, giro, caja) {
    this.lista.push({ id, nombre: this.tipos[id].nombre, piso, giro,
                      pos: new THREE.Vector3(pos.x, pos.y, pos.z), caja });
    this.cajas.push(caja);
    this.nivel.agregarCajas([caja]);
  }

  // una sola llamada de dibujo por tipo de objeto, material y piso
  #dibujar() {
    const grupos = new Map();
    for (const i of this.lista) {
      const llave = i.piso + "|" + i.id;
      if (!grupos.has(llave)) grupos.set(llave, []);
      grupos.get(llave).push(i);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    const arriba = new THREE.Vector3(0, 1, 0), uno = new THREE.Vector3(1, 1, 1);
    for (const grupo of grupos.values()) {
      const piso = this.nivel.objeto.getObjectByName(`Piso${grupo[0].piso + 1}`);
      this.modelos[grupo[0].id].traverse((o) => {
        if (!o.isMesh) return;
        const malla = new THREE.InstancedMesh(o.geometry, o.material, grupo.length);
        grupo.forEach((i, k) => malla.setMatrixAt(k, m.compose(i.pos, q.setFromAxisAngle(arriba, i.giro), uno)));
        malla.computeBoundingSphere();
        piso.add(malla);
        this.mallas.push(malla);
      });
    }
  }

  /** Objeto bajo la mira (sin atravesar muros). */
  apuntado(origen, dir, alcance = 4) {
    let min = Math.min(alcance, this.nivel.rayo(origen, dir, alcance) + 0.01);
    let mejor = null;
    for (const i of this.lista) {
      const t = Nivel.rayoCaja(origen, dir, i.caja);
      if (t < min) { min = t; mejor = i; }
    }
    return mejor && { ...mejor, distancia: min };
  }

  /** Copia suelta de un objeto, para un jugador disfrazado. */
  disfraz(id) {
    const tipo = this.tipos[id];
    const [w, h, d] = tipo.tam;
    const objeto = this.modelos[id].clone(true);
    objeto.position.set(0, 0, 0);
    objeto.rotation.set(0, 0, 0);
    return {
      id, nombre: tipo.nombre, objeto,
      radio: THREE.MathUtils.clamp(Math.min(w, d) / 2, 0.18, 0.42),
      alto: THREE.MathUtils.clamp(tipo.lugar === "colgado" ? 0.7 : h, 0.3, 1.9),
      vida: Math.round(THREE.MathUtils.clamp(40 + w * h * d * 160, 40, 160)),
      caja: (pies, giro) => this.caja(id, pies, giro),
    };
  }
}
