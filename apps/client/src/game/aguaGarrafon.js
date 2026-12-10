// Agua viva dentro del garrafón (Babylon.js).
//
//   const agua = crearAguaGarrafon(BABYLON, scene, nodoAgua);   // nodoAgua = malla "Agua" del GLB
//   en cada cuadro, después de mover el garrafón:   agua.update(dt);
//
// La superficie busca quedar horizontal en el mundo, se ladea con los empujones y
// los giros, y conserva el volumen aunque el garrafón esté acostado o de cabeza.
// BABYLON puede ser el global o un objeto { Mesh, VertexData, VertexBuffer, Vector3, Matrix, PBRMaterial, Color3 }.

// interior del garrafón: [radio, altura desde el centro]
const PERFIL = [[0, -0.205], [0.092, -0.212], [0.122, -0.204], [0.126, -0.19], [0.124, -0.12],
  [0.124, 0.08], [0.126, 0.118], [0.114, 0.158], [0.092, 0.182], [0.062, 0.2], [0, 0.214]];
const NIVEL = 0.095;   // altura de la superficie en reposo
const LON = 40, LAT = 36;

function distanciaAlBorde(rho, y) {
  let mejor = 1;
  for (let i = 0; i < PERFIL.length - 1; i++) {
    const [ax, ay] = PERFIL[i], [bx, by] = PERFIL[i + 1];
    const ex = bx - ax, ey = by - ay, den = rho * ey - y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = (ax * ey - ay * ex) / den, s = (ax * y - ay * rho) / den;
    if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6 && t < mejor) mejor = t;
  }
  return mejor;
}

export function crearAguaGarrafon(B, scene, nodoAgua) {
  const base = [], indices = [];
  for (let j = 0; j <= LAT; j++) {
    const th = (j / LAT) * Math.PI, s = Math.sin(th), c = Math.cos(th), t = distanciaAlBorde(Math.max(s, 1e-6), c);
    for (let i = 0; i < LON; i++) {
      const a = (i / LON) * Math.PI * 2;
      base.push(t * s * Math.cos(a), t * c, t * s * Math.sin(a));
    }
  }
  for (let j = 0; j < LAT; j++) for (let i = 0; i < LON; i++) {
    const a = j * LON + i, b = j * LON + ((i + 1) % LON), c = a + LON, d = b + LON;
    indices.push(a, b, d, a, d, c);
  }
  const pos = new Float32Array(base), normales = new Float32Array(base.length);

  const malla = new B.Mesh('agua-viva', scene);
  malla.parent = nodoAgua.parent;
  malla.position.copyFrom(nodoAgua.position);
  malla.isPickable = false;
  const data = new B.VertexData();
  data.positions = pos; data.indices = indices; data.normals = normales;
  data.applyToMesh(malla, true);
  const mat = new B.PBRMaterial('agua-viva', scene);
  mat.albedoColor = new B.Color3(0.03, 0.27, 0.72);
  mat.emissiveColor = new B.Color3(0.0, 0.05, 0.13);
  mat.metallic = 0; mat.roughness = 0.08; mat.alpha = 0.68;
  mat.backFaceCulling = false; mat.twoSidedLighting = true;
  malla.material = mat;
  malla.alphaIndex = 1;                      // se dibuja antes que el plástico
  nodoAgua.setEnabled(false);

  // recorta el volumen con el plano n·p = d: lo que queda arriba se lleva al plano
  function recortar(nx, ny, nz, d) {
    const k = Math.min(d - 0.012, 0), cx = nx * k, cy = ny * k, cz = nz * k;
    for (let v = 0; v < base.length; v += 3) {
      const x = base[v], y = base[v + 1], z = base[v + 2], h = nx * x + ny * y + nz * z;
      if (h > d) {
        const f = (d - k) / (h - k);
        pos[v] = cx + (x - cx) * f; pos[v + 1] = cy + (y - cy) * f; pos[v + 2] = cz + (z - cz) * f;
      } else { pos[v] = x; pos[v + 1] = y; pos[v + 2] = z; }
    }
  }
  function volumen() {
    let total = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      total += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
        - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
        + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
    }
    return Math.abs(total) / 6;
  }
  recortar(0, 1, 0, NIVEL);
  const volumenObjetivo = volumen();

  let tiempo = 0, agitacion = 0, listo = false;
  let tx = 0, tz = 0, vx = 0, vz = 0;
  const P = new B.Vector3(), Pa = new B.Vector3(), V = new B.Vector3(), Va = new B.Vector3(), eje = new B.Vector3(), ejeA = new B.Vector3();
  const arriba = new B.Vector3(0, 1, 0), n = new B.Vector3(), local = new B.Vector3(), inv = new B.Matrix();
  const tope = (x, m) => Math.max(-m, Math.min(m, x));

  function update(dt) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 1 / 30);
    tiempo += dt;
    const m = malla.computeWorldMatrix(true);
    if (Math.abs(m.determinant()) < 1e-9) return;          // oculto (escala 0)
    P.copyFrom(m.getTranslation());
    B.Vector3.TransformNormalToRef(arriba, m, eje); eje.normalize();
    if (!listo) { Pa.copyFrom(P); ejeA.copyFrom(eje); listo = true; }
    V.set((P.x - Pa.x) / dt, (P.y - Pa.y) / dt, (P.z - Pa.z) / dt);
    const ax = tope((V.x - Va.x) / dt, 40), ay = tope((V.y - Va.y) / dt, 40), az = tope((V.z - Va.z) / dt, 40);
    const gx = (eje.x - ejeA.x) / dt, gz = (eje.z - ejeA.z) / dt;
    Pa.copyFrom(P); Va.copyFrom(V); ejeA.copyFrom(eje);

    // resorte amortiguado de la inclinación de la superficie
    const meta = 9.8 + Math.max(0, ay * 0.35);
    const mx = tope((ax * 0.35) / meta, 0.9), mz = tope((az * 0.35) / meta, 0.9);
    vx += ((mx - tx) * 90 - vx * 3.2 + tope(gx, 12) * 1.6) * dt;
    vz += ((mz - tz) * 90 - vz * 3.2 + tope(gz, 12) * 1.6) * dt;
    tx = tope(tx + vx * dt, 0.9); tz = tope(tz + vz * dt, 0.9);
    const golpe = Math.min(1, Math.hypot(ax, ay, az) / 25 + Math.hypot(gx, gz) / 10);
    agitacion = Math.max(golpe, agitacion * Math.exp(-1.6 * dt));

    n.set(tx, 1, tz).normalize();
    m.invertToRef(inv);
    B.Vector3.TransformNormalToRef(n, inv, local); local.normalize();
    const { x: nx, y: ny, z: nz } = local;
    let bajo = -0.12, alto = 0.2;
    for (let i = 0; i < 12; i++) {
      const d = (bajo + alto) / 2;
      recortar(nx, ny, nz, d);
      if (volumen() > volumenObjetivo) alto = d; else bajo = d;
    }
    const d = (bajo + alto) / 2;
    recortar(nx, ny, nz, d);

    // olitas en la superficie
    const ola = 0.0015 + 0.011 * agitacion;
    for (let v = 0; v < pos.length; v += 3) {
      const h = nx * pos[v] + ny * pos[v + 1] + nz * pos[v + 2];
      if (h < d - 0.0015) continue;
      const borde = Math.max(0, 1 - Math.hypot(pos[v], pos[v + 2]) / 0.13);
      const w = ola * (0.3 + borde) * Math.sin(pos[v] * 55 + tiempo * 11) * Math.cos(pos[v + 2] * 48 - tiempo * 9);
      pos[v] += nx * w; pos[v + 1] += ny * w; pos[v + 2] += nz * w;
    }
    B.VertexData.ComputeNormals(pos, indices, normales);
    malla.updateVerticesData(B.VertexBuffer.PositionKind, pos);
    malla.updateVerticesData(B.VertexBuffer.NormalKind, normales);
  }

  return {
    malla, update,
    /** Empujón manual (por ejemplo al rebotar). */
    agitar(fuerza = 1) { vx += (Math.random() - 0.5) * 8 * fuerza; vz += (Math.random() - 0.5) * 8 * fuerza; agitacion = Math.min(1, agitacion + fuerza); },
    /** Úsalo al teletransportar el garrafón para que no salte el agua. */
    reiniciar() { listo = false; tx = tz = vx = vz = agitacion = 0; Va.setAll(0); },
    dispose() { malla.dispose(); mat.dispose(); },
  };
}
