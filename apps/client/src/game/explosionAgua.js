// Salpicadura grande del garrafón (Babylon.js), para llenar el radio de efecto.
//
//   const fx = explosionAgua(BABYLON, scene, posicion, { radio: 5, suelo: 0 });
//   en cada cuadro:  fx.update(dt);   cuando fx.terminado sea true:  fx.dispose();
//
// Se usa junto con el clip "Explode" del GLB (pedazos, corona y charco chico).

export function explosionAgua(B, scene, posicion, opciones = {}) {
  // `paredes` (opcional) evita que el agua se dibuje del otro lado: choca(desde, hasta), libre(punto, max),
  // recorte(centro, vertices, alcance) y recortar(vertices, limites, tamano, plano, salida).
  const paredes = opciones.paredes ?? null;
  const radio = opciones.radio ?? 5, suelo = opciones.suelo ?? posicion.y, cantidad = opciones.gotas ?? 260;
  const azar = (a, b) => a + Math.random() * (b - a);

  const mat = new B.StandardMaterial('agua-gota', scene);
  mat.diffuseColor = new B.Color3(0.3, 0.65, 1); mat.emissiveColor = new B.Color3(0.12, 0.3, 0.45);
  mat.specularColor = new B.Color3(1, 1, 1); mat.alpha = 0.78;
  const molde = B.MeshBuilder.CreateSphere('agua-molde', { diameter: 0.07, segments: 4 }, scene);
  molde.material = mat; molde.isPickable = false; molde.isVisible = false;
  const gotas = Array.from({ length: cantidad }, () => {
    const m = molde.createInstance('agua-g');
    const a = azar(0, Math.PI * 2), v = azar(1.5, radio * 1.7);
    m.position.set(posicion.x, suelo + 0.2, posicion.z); m.isPickable = false;
    return { m, vel: new B.Vector3(Math.cos(a) * v, azar(1.5, 7.5), Math.sin(a) * v), tam: azar(0.4, 1.7), vida: 0, caida: false };
  });

  // aro de agua que corre por el piso
  const matAro = mat.clone('agua-aro'); matAro.backFaceCulling = false;
  const aro = B.MeshBuilder.CreateTorus('agua-aro', { diameter: 2, thickness: 0.09, tessellation: 48, updatable: true }, scene);
  aro.alwaysSelectAsActiveMesh = true;
  aro.material = matAro; aro.isPickable = false; aro.position.set(posicion.x, suelo + 0.04, posicion.z);

  // brisa: nubecitas que se inflan y desaparecen
  const tex = new B.DynamicTexture('agua-brisa', 128, scene, true);
  const c = tex.getContext();
  const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(235,248,255,0.9)'); g.addColorStop(0.5, 'rgba(180,222,255,0.4)'); g.addColorStop(1, 'rgba(180,222,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); tex.hasAlpha = true; tex.update();
  const matBrisa = new B.StandardMaterial('agua-brisa', scene);
  matBrisa.diffuseTexture = tex; matBrisa.emissiveColor = new B.Color3(0.85, 0.94, 1); matBrisa.useAlphaFromDiffuseTexture = true;
  matBrisa.disableLighting = true; matBrisa.disableDepthWrite = true;
  const brisas = Array.from({ length: 14 }, () => {
    const p = B.MeshBuilder.CreatePlane('agua-brisa', { size: 1 }, scene);
    p.material = matBrisa; p.billboardMode = B.Mesh.BILLBOARDMODE_ALL; p.isPickable = false;
    const a = azar(0, Math.PI * 2), v = azar(0.6, radio * 0.9);
    p.position.set(posicion.x, suelo + azar(0.3, 0.9), posicion.z);
    return { p, vx: Math.cos(a) * v, vy: azar(0.2, 1.6), vz: Math.sin(a) * v, tam: azar(0.7, 1.6) };
  });

  const forma = paredes ? Array.from(aro.getVerticesData(B.VertexBuffer.PositionKind)) : null;
  const limites = forma ? paredes.recorte(aro.position, forma, radio + 0.4) : null;
  const salida = forma ? new Float32Array(forma.length) : null;

  let t = 0;
  const fx = {
    terminado: false,
    update(dt) {
      t += dt;
      for (const d of gotas) {
        d.vida += dt;
        if (!d.caida) {
          d.vel.y -= 13 * dt;
          const sigue = d.m.position.add(d.vel.scale(dt));
          if (paredes?.choca(d.m.position, sigue)) { d.vel.x = 0; d.vel.z = 0; d.vel.y = Math.min(0, d.vel.y); }
          else d.m.position.copyFrom(sigue);
          const largo = 1 + d.vel.length() * 0.09;
          d.m.scaling.set(d.tam, d.tam * largo, d.tam);
          if (d.vel.y < 0 && d.m.position.y <= suelo + 0.02) {
            d.caida = true; d.vida = 0; d.m.position.y = suelo + 0.016; d.m.scaling.set(d.tam * 2.4, d.tam * 0.12, d.tam * 2.4);
          }
        } else if (d.vida > 2.2) { const k = Math.max(0, 1 - (d.vida - 2.2)); d.m.scaling.x = d.m.scaling.z = d.tam * 2.4 * k; }
      }
      const k = Math.min(1, t / 0.5), crece = 1 - (1 - k) ** 3;
      if (forma) {
        aro.updateVerticesData(B.VertexBuffer.PositionKind, paredes.recortar(forma, limites, 0.2 + crece * radio, true, salida));
        aro.scaling.set(1, 1 + 2 * (1 - k), 1);
      } else aro.scaling.set(0.2 + crece * radio, 1 + 2 * (1 - k), 0.2 + crece * radio);
      matAro.alpha = 0.8 * (1 - k);
      const kb = Math.min(1, t / 1.1);
      for (const b of brisas) {
        const freno = Math.exp(-3 * dt);
        b.vx *= freno; b.vy *= freno; b.vz *= freno;
        const nube = new B.Vector3(b.p.position.x + b.vx * dt, b.p.position.y + b.vy * dt, b.p.position.z + b.vz * dt);
        if (!paredes?.choca(b.p.position, nube)) b.p.position.copyFrom(nube);
        // La nube no crece más de lo que cabe antes de la pared.
        const tam = b.tam * (0.4 + 1.6 * kb);
        b.p.scaling.setAll(paredes ? Math.min(tam, 2 * paredes.libre(b.p.position, tam / 2)) : tam);
        b.p.visibility = (1 - kb) * 0.85;
      }
      fx.terminado = t > 3.6;
    },
    dispose() {
      for (const d of gotas) d.m.dispose();
      for (const b of brisas) b.p.dispose();
      molde.dispose(); aro.dispose(); mat.dispose(); matAro.dispose(); matBrisa.dispose(); tex.dispose();
    },
  };
  return fx;
}
