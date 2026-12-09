// Personaje de Office Warfare (three.js).
//
//   const base = await Personaje.cargarBase("./");
//   const godin = new Personaje(base, receta);  // uno por jugador
//   godin.vestir({ cabeza: "queso", torso: "polo", colores: { torso: "#c62828" } });
//   scene.add(godin.objeto);                    // objeto.position = sus PIES
//   godin.objeto.rotation.y = rumbo;            // mira hacia +Z cuando rumbo = 0
//   godin.armar(armaGltf.scene, "pistola");     // o "m4"; armar(null) la quita
//   en cada cuadro:
//   godin.update(dt, { velocidad, atras, agachado, enSuelo, apuntando, mirarArriba });
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const ARRIBA = /^(Spine|Chest|Neck|Head|Shoulder|UpperArm|Elbow|LowerArm|Hand|Fingers|Thumb)/;
// metros por segundo a los que los pies no patinan
const PASO = { Caminar: 1.2, Correr: 2.8, Agachado_Caminar: 0.83 };
const UNA_VEZ = new Set(["Salto_Inicio", "Salto_Caer"]);
const POSE_ARMA = { pistola: "Apuntar_Pistola", m4: "Apuntar_Rifle" };
export const CATEGORIAS = ["cabeza", "torso", "piernas", "zapatos", "accesorio"];

export class Personaje {
  static async cargarBase(ruta = "./") {
    const [gltf, catalogo] = await Promise.all([
      new GLTFLoader().loadAsync(ruta + "OWPersonaje.glb"),
      fetch(ruta + "catalogo.json").then((r) => r.json()),
    ]);
    // cada clip se parte en piernas y torso para poder apuntar caminando
    const clips = {};
    for (const c of gltf.animations) {
      const parte = (sufijo, filtro) => new THREE.AnimationClip(
        c.name + sufijo, c.duration, c.tracks.filter((t) => filtro(t.name)));
      clips[c.name] = {
        abajo: parte("_abajo", (n) => !ARRIBA.test(n)),
        arriba: parte("_arriba", (n) => ARRIBA.test(n)),
      };
    }
    return { gltf, clips, catalogo };
  }

  /** Receta completa a partir de una incompleta (o de nada). */
  static completar(catalogo, receta = {}) {
    const r = { colores: { ...receta.colores } };
    for (const c of CATEGORIAS) {
      const pieza = catalogo[c].find((p) => p.id === receta[c]) ?? catalogo[c][0];
      r[c] = pieza.id;
      if (pieza.color) r.colores[c] ??= pieza.color;
    }
    r.colores.piel ??= catalogo.pieles[2];
    return r;
  }

  static alAzar(catalogo) {
    const uno = (lista) => lista[Math.floor(Math.random() * lista.length)];
    const r = { colores: { piel: uno(catalogo.pieles) } };
    for (const c of CATEGORIAS) r[c] = uno(catalogo[c]).id;
    return Personaje.completar(catalogo, r);
  }

  constructor(base, receta) {
    this.base = base;
    this.objeto = clone(base.gltf.scene);
    // cada jugador tiene sus propios colores
    const material = () => new THREE.MeshStandardMaterial({ roughness: 0.75 });
    this.mats = { torso: material(), piernas: material(), zapatos: material(),
                  accesorio: material(), cabeza: material(), piel: material() };
    this.mats.accesorio.side = THREE.DoubleSide;
    this.mallas = [];
    this.piezas = {};
    for (const c of CATEGORIAS) {
      this.piezas[c] = base.catalogo[c].map((p) => {
        const nodo = p.nodo && this.objeto.getObjectByName(p.nodo);   // "ninguno" no tiene
        nodo?.traverse((o) => {
          if (!o.isSkinnedMesh) return;
          o.frustumCulled = false;
          this.mallas.push(o);
          if (o.material.name === "tela") o.material = this.mats[c];
          else if (o.material.name === "piel") o.material = this.mats.piel;
        });
        return { id: p.id, nodo };
      });
    }
    this.vestir(receta);
    this.mixer = new THREE.AnimationMixer(this.objeto);
    this.agarre = this.objeto.getObjectByName("Arma");
    this.columna = ["Spine", "Chest"].map((n) => this.objeto.getObjectByName(n));
    this.guardado = this.columna.map(() => new THREE.Quaternion());
    this.inclinado = false;
    this.capas = { abajo: null, arriba: null };
    this.arma = null;
    this.tipoArma = null;
    this.aire = 0;
    this.caida = 0;
    this.#poner("abajo", "Idle");
    this.#poner("arriba", "Idle");
  }

  /** Cambia piezas y colores. Lo que no se indique se queda como estaba. */
  vestir(receta = {}) {
    const colores = { ...this.receta?.colores };
    // una prenda nueva trae su color, salvo que se pida otro
    for (const c of CATEGORIAS)
      if (receta[c] && receta[c] !== this.receta?.[c]) delete colores[c];
    this.receta = Personaje.completar(this.base.catalogo,
      { ...this.receta, ...receta, colores: { ...colores, ...receta.colores } });
    for (const c of CATEGORIAS)
      for (const p of this.piezas[c]) if (p.nodo) p.nodo.visible = p.id === this.receta[c];
    for (const [nombre, hex] of Object.entries(this.receta.colores))
      this.mats[nombre].color.set(hex);
  }

  /** Cuelga un GLB de arma de la mano derecha. */
  armar(modelo, tipo = null) {
    if (this.arma) this.agarre.remove(this.arma);
    this.arma = modelo;
    this.tipoArma = modelo ? tipo : null;
    if (modelo) this.agarre.add(modelo);
  }

  /** Posicion en el mundo de la boca del canon (para balas y fogonazo). */
  boca(destino = new THREE.Vector3()) {
    const m = this.arma?.getObjectByName("Muzzle");
    return (m ?? this.agarre).getWorldPosition(destino);
  }

  #poner(capa, nombre, fundido = 0.18) {
    const actual = this.capas[capa];
    if (actual?.nombre === nombre) return actual.accion;
    const accion = this.mixer.clipAction(this.base.clips[nombre][capa]);
    accion.reset();
    accion.enabled = true;
    if (UNA_VEZ.has(nombre)) {
      accion.setLoop(THREE.LoopOnce);
      accion.clampWhenFinished = true;
    }
    // torso y piernas del mismo ciclo van a la par
    const otra = this.capas[capa === "arriba" ? "abajo" : "arriba"];
    if (otra?.nombre === nombre) accion.time = otra.accion.time;
    accion.play();
    if (actual) actual.accion.crossFadeTo(accion, fundido, false);
    this.capas[capa] = { nombre, accion };
    return accion;
  }

  update(dt, { velocidad = 0, atras = false, agachado = false, enSuelo = true,
               apuntando = false, mirarArriba = 0 } = {}) {
    // salto: impulso -> aire -> caida
    let piernas;
    if (!enSuelo) {
      this.aire += dt;
      piernas = this.aire < 0.16 ? "Salto_Inicio" : "Salto_Aire";
    } else {
      if (this.aire > 0.25) this.caida = 0.32;
      this.aire = 0;
      this.caida = Math.max(0, this.caida - dt);
      if (agachado) piernas = velocidad > 0.15 ? "Agachado_Caminar" : "Agachado_Idle";
      else if (this.caida > 0 && velocidad < 0.5) piernas = "Salto_Caer";
      else if (velocidad < 0.15) piernas = "Idle";
      else piernas = velocidad < 2.2 ? "Caminar" : "Correr";
    }
    const pose = apuntando && POSE_ARMA[this.tipoArma];
    // quieto y apuntando: tambien las piernas toman la postura de tiro
    if (pose && piernas === "Idle") piernas = pose;
    const accion = this.#poner("abajo", piernas, piernas === "Salto_Inicio" ? 0.06 : 0.18);
    const torso = this.#poner("arriba", pose || piernas);
    if (piernas === "Salto_Inicio") accion.timeScale = 1.8;
    else if (PASO[piernas]) {
      accion.timeScale = THREE.MathUtils.clamp(velocidad / PASO[piernas], 0.6, 1.8) * (atras ? -1 : 1);
    } else accion.timeScale = 1;
    torso.timeScale = pose ? 1 : accion.timeScale;

    // se deshace la inclinacion anterior antes de animar
    if (this.inclinado) this.columna.forEach((h, i) => h.quaternion.copy(this.guardado[i]));
    this.mixer.update(dt);
    this.columna.forEach((h, i) => this.guardado[i].copy(h.quaternion));
    this.inclinado = true;

    // mirar arriba/abajo; agachado se compensa la cadera inclinada
    let angulo = pose ? mirarArriba + (agachado ? THREE.MathUtils.degToRad(12) : 0) : mirarArriba * 0.4;
    if (!angulo) return;
    this.objeto.updateWorldMatrix(true, true);
    const derecha = new THREE.Vector3(-1, 0, 0).applyQuaternion(
      this.objeto.getWorldQuaternion(new THREE.Quaternion()));
    for (const hueso of this.columna) {
      const q = hueso.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const eje = derecha.clone().applyQuaternion(q);
      hueso.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(eje, angulo / 2));
      hueso.updateWorldMatrix(false, false);
    }
  }
}
