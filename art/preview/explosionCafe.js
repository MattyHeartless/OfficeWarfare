// Explosión de café para la taza granada (three.js, sin dependencias extra).
//
//   const fx = explosionCafe(scene, posicion, { radio: 2.5, suelo: 0 });
//   en cada cuadro:  fx.update(dt);
//   cuando fx.terminado sea true:  fx.dispose();
import * as THREE from "three";

const CAFE = [0x3b1e0c, 0x5a2f12, 0x7a4a22, 0x2a1307];
const azar = (a, b) => a + Math.random() * (b - a);

// textura redonda difuminada (neblina y vapor)
function texturaNube() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// mancha irregular (charco)
function texturaCharco() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const bola = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = "#fff";
  bola(256, 256, 115);
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, d = azar(70, 135);
    bola(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, azar(18, 48));
  }
  for (let i = 0; i < 70; i++) {            // salpicaduras sueltas
    const a = Math.random() * Math.PI * 2, d = azar(165, 245);
    bola(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, azar(2, 10));
  }
  return new THREE.CanvasTexture(c);
}

export function explosionCafe(scene, posicion, opciones = {}) {
  const radio = opciones.radio ?? 2.5;            // alcance en metros
  const suelo = opciones.suelo ?? posicion.y;     // altura del piso
  const cantidad = opciones.gotas ?? 450;
  const duracion = opciones.duracion ?? 6;        // el charco dura esto
  const k = radio / 2.5;                          // escala de todo el efecto
  const g = 9.8 * k;

  const grupo = new THREE.Group();
  scene.add(grupo);
  const nube = texturaNube();
  const charcoTex = texturaCharco();

  // 1. gotas: un solo InstancedMesh, muy barato de dibujar
  const geo = new THREE.IcosahedronGeometry(0.028 * k, 1);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, cantidad);
  mesh.frustumCulled = false;
  grupo.add(mesh);
  const color = new THREE.Color();
  const gotas = [];
  for (let i = 0; i < cantidad; i++) {
    const a = Math.random() * Math.PI * 2;
    const elev = Math.pow(Math.random(), 0.8) * Math.PI * 0.48;
    const v = azar(1.2, 6.5) * k;
    gotas.push({
      p: posicion.clone(),
      v: new THREE.Vector3(Math.cos(a) * Math.cos(elev), Math.sin(elev) * 1.15,
                           Math.sin(a) * Math.cos(elev)).multiplyScalar(v),
      s: azar(0.35, 1.5),
      quieta: false,
    });
    mesh.setColorAt(i, color.setHex(CAFE[i % CAFE.length]));
  }

  // 2. neblina café (el "fogonazo") y 3. vapor
  const humos = [];
  const humo = (hex, n, tam, vel, sube, vida, opacidad, retraso) => {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: nube, color: hex, transparent: true, depthWrite: false, opacity: 0 }));
      s.position.copy(posicion);
      const d = new THREE.Vector3().randomDirection();
      d.y = Math.abs(d.y);
      grupo.add(s);
      humos.push({ s, v: d.multiplyScalar(azar(0.3, 1) * vel * k), sube: sube * k,
                   tam: tam * k * azar(0.7, 1.3), vida: vida * azar(0.7, 1.2),
                   opacidad, retraso });
    }
  };
  humo(0x6b3c17, 22, 1.5, 3.2, 0.3, 0.7, 0.85, 0);
  humo(0xc49a6c, 14, 1.1, 2.2, 0.5, 0.9, 0.6, 0);
  humo(0xf3ece2, 18, 1.3, 0.8, 0.9, 2.4, 0.28, 0.15);

  // 4. onda expansiva y charco en el piso
  const plano = (geometria, material, alto) => {
    const m = new THREE.Mesh(geometria, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(posicion.x, suelo + alto, posicion.z);
    grupo.add(m);
    return m;
  };
  const onda = plano(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({
    color: 0xa8743f, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    0.01 * k);
  const charco = plano(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({
    color: 0x3b1e0c, alphaMap: charcoTex, transparent: true, depthWrite: false,
    roughness: 0.08 }), 0.004 * k);
  charco.rotation.z = Math.random() * Math.PI * 2;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const esc = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3(), plana = new THREE.Quaternion();
  let t = 0;

  const fx = {
    grupo,
    terminado: false,
    update(dt) {
      t += dt;
      const fin = Math.max(0, Math.min(1, (duracion - t) / 1.2)); // desvanecido

      gotas.forEach((d, i) => {
        if (!d.quieta) {
          d.v.y -= g * dt;
          d.p.addScaledVector(d.v, dt);
          if (d.p.y <= suelo + 0.006 * k && d.v.y < 0) {
            d.p.y = suelo + 0.006 * k;
            d.quieta = true;
          }
        }
        if (d.quieta) {                          // mancha aplastada
          esc.set(d.s * 2.2, 0.12, d.s * 2.2).multiplyScalar(fin);
          q.copy(plana);
        } else {                                 // gota estirada al volar
          const largo = 1 + Math.min(2.2, d.v.length() / (3 * k));
          esc.set(d.s, d.s * largo, d.s);
          q.setFromUnitVectors(arriba, dir.copy(d.v).normalize());
        }
        mesh.setMatrixAt(i, m4.compose(d.p, q, esc));
      });
      mesh.instanceMatrix.needsUpdate = true;

      for (const h of humos) {
        const e = (t - h.retraso) / h.vida;
        if (e < 0 || e > 1) { h.s.visible = false; continue; }
        h.s.visible = true;
        h.v.multiplyScalar(Math.exp(-3.5 * dt));
        h.s.position.addScaledVector(h.v, dt);
        h.s.position.y += h.sube * dt;
        h.s.scale.setScalar(h.tam * (0.25 + 0.75 * Math.sqrt(e)));
        h.s.material.opacity = h.opacidad * Math.min(1, e * 12) * (1 - e);
      }

      const o = Math.min(1, t / 0.35);
      onda.scale.setScalar(radio * (0.1 + 0.9 * Math.sqrt(o)));
      onda.material.opacity = 0.7 * (1 - o);
      onda.visible = o < 1;

      const c = 1 - Math.pow(1 - Math.min(1, t / 0.6), 3);
      charco.scale.setScalar(radio * 1.5 * (0.15 + 0.85 * c));
      charco.material.opacity = 0.95 * fin;

      fx.terminado = t >= duracion;
    },
    dispose() {
      scene.remove(grupo);
      grupo.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      nube.dispose();
      charcoTex.dispose();
    },
  };
  fx.update(0);
  return fx;
}

// Opcional: gotas en la pantalla del jugador si la explosión le queda cerca.
//   manchaPantalla(1 - distancia / radio);
export function manchaPantalla(fuerza = 1) {
  if (fuerza <= 0) return;
  const c = document.createElement("canvas");
  c.width = innerWidth;
  c.height = innerHeight;
  Object.assign(c.style, { position: "fixed", inset: "0", pointerEvents: "none",
                           transition: "opacity 2s ease 0.6s", zIndex: "10" });
  const g = c.getContext("2d");
  const lado = Math.min(c.width, c.height);
  for (let i = 0; i < 60 * Math.min(1, fuerza); i++) {
    // más manchas hacia los bordes para no tapar la mira
    const a = Math.random() * Math.PI * 2, d = azar(0.45, 1);
    const x = c.width / 2 * (1 + Math.cos(a) * d);
    const y = c.height / 2 * (1 + Math.sin(a) * d);
    const r = Math.pow(Math.random(), 2) * lado * 0.06 + 3;
    g.fillStyle = `rgba(74,38,14,${azar(0.45, 0.85)})`;
    g.beginPath();
    g.ellipse(x, y, r, r * azar(0.8, 1.35), 0, 0, Math.PI * 2);
    // bordes irregulares, gotitas sueltas y un chorrete hacia abajo
    for (let j = 0; j < 7; j++) {
      const b = Math.random() * Math.PI * 2, lejos = r * azar(0.8, 1.9);
      const rr = r * azar(0.1, lejos > r * 1.3 ? 0.18 : 0.45);
      const cx = x + Math.cos(b) * lejos, cy = y + Math.sin(b) * lejos;
      g.moveTo(cx + rr, cy);
      g.arc(cx, cy, rr, 0, Math.PI * 2);
    }
    if (r > lado * 0.025) {
      g.moveTo(x + r * 0.18, y + r * 2.4);
      g.ellipse(x, y + r * 1.4, r * 0.18, r * 1.1, 0, 0, Math.PI * 2);
    }
    g.fill();
  }
  document.body.appendChild(c);
  requestAnimationFrame(() => requestAnimationFrame(() => (c.style.opacity = "0")));
  setTimeout(() => c.remove(), 2800);
}
