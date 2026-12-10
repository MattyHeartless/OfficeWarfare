// "Flashbang" de agua (Babylon.js): moja la pantalla y distorsiona la vista unos segundos.
//
//   const mojado = crearPantallaMojada(BABYLON, camera);
//   const f = intensidadPorDistancia(distancia, 5);  if (f > 0) mojado.mojar(f, 3);
//
// El post-proceso solo existe mientras la pantalla está mojada.
// Funciona en WebGL2 y en WebGPU. BABYLON puede ser el global o { PostProcess, ShaderStore }.

const SHADER = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform float fuerza;      // 0..1, ya con la envolvente
uniform float edad;        // segundos desde el golpe
uniform float aspecto;

vec3 azar3(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}

// una capa de gotas: acumula desplazamiento (lente) y máscara
void gotas(vec2 p, float escala, float semilla, float prob, float caida, inout vec2 desvio, inout float mascara, inout float brillo) {
  vec2 q = p * escala;
  float columna = floor(q.x);
  q.y += edad * caida * (0.4 + azar3(vec2(columna, semilla)).x);
  vec2 celda = floor(q), f = fract(q) - 0.5;
  vec3 r = azar3(celda + semilla);
  if (r.z > prob) return;
  vec2 c = (r.xy - 0.5) * 0.25;
  vec2 d = f - c;
  d.y *= 0.85;
  float ang = atan(d.y, d.x);
  float radio = (0.14 + 0.14 * azar3(celda + semilla + 7.0).x) * (1.0 + 0.06 * sin(ang * 2.0 + r.x * 20.0) + 0.03 * sin(ang * 5.0 + r.y * 30.0));
  float l = length(d) / radio;
  float m = 1.0 - smoothstep(0.82, 1.0, l);
  desvio -= d / escala * m * (0.7 + l * l);
  mascara = max(mascara, m);
  brillo += m * smoothstep(0.35, 0.0, length(d / radio - vec2(-0.35, 0.4)));
  brillo -= m * smoothstep(0.6, 1.0, l) * 0.35;
}

void main(void) {
  vec2 p = vec2(vUV.x * aspecto, vUV.y);
  vec2 ondas = vec2(sin(vUV.y * 17.0 + edad * 7.0) + 0.5 * sin(vUV.y * 41.0 - edad * 11.0),
                    cos(vUV.x * 13.0 + edad * 6.0) + 0.5 * cos(vUV.x * 37.0 + edad * 9.0)) * 0.016 * fuerza;
  vec2 desvio = vec2(0.0);
  float mascara = 0.0, brillo = 0.0;
  gotas(p, 3.0, 1.0, 0.75 * fuerza, 0.35, desvio, mascara, brillo);
  gotas(p, 6.5, 13.0, 0.6 * fuerza, 0.55, desvio, mascara, brillo);
  gotas(p, 15.0, 29.0, 0.45 * fuerza, 0.1, desvio, mascara, brillo);
  desvio.x /= aspecto;

  // cortina de agua que escurre
  float chorro = sin(vUV.x * 31.0 + sin(vUV.y * 6.0 + edad * 3.0) * 1.5) * sin(vUV.x * 13.0 - 1.7);
  desvio.x += chorro * 0.012 * fuerza * smoothstep(0.0, 0.6, vUV.y);

  vec2 uv = clamp(vUV + ondas + desvio, 0.001, 0.999);
  // desenfoque muy fuerte; el giro al azar por pixel evita que se vean copias
  float giro = azar3(vUV * 917.0).x * 6.2832;
  float desenfoque = 0.085 * fuerza * fuerza * (1.0 - mascara * 0.45);
  vec3 color = texture2D(textureSampler, uv).rgb;
  for (int i = 0; i < 40; i++) {
    float a = float(i) * 2.39996 + giro, d = sqrt((float(i) + 0.5) / 40.0) * desenfoque;
    color += texture2D(textureSampler, uv + vec2(cos(a) / aspecto, sin(a)) * d).rgb;
  }
  color /= 41.0;

  color = mix(color, color * vec3(0.72, 0.9, 1.12) + vec3(0.02, 0.07, 0.12), 0.75 * fuerza);
  // velo de agua casi blanco que se mueve: es lo que ciega
  float nube = 0.5 + 0.5 * sin(p.x * 5.0 + sin(p.y * 7.0 - edad * 2.0) * 1.5 + edad) * sin(p.y * 4.0 + edad * 1.3);
  float velo = fuerza * sqrt(fuerza) * (0.66 + 0.24 * nube) * (1.0 - mascara * 0.22);
  color = mix(color, vec3(0.76, 0.88, 0.97), velo);
  color += brillo * 0.3 * fuerza;
  float orilla = smoothstep(0.3, 0.75, length(vUV - 0.5));
  color = mix(color, vec3(0.62, 0.82, 0.96), orilla * 0.5 * fuerza);
  // fogonazo blanco del golpe
  color = mix(color, vec3(0.95, 0.98, 1.0), clamp(exp(-edad * 2.2) * fuerza * 1.15, 0.0, 0.99));
  gl_FragColor = vec4(color, 1.0);
}
`;

// la misma imagen para WebGPU
const SHADER_WGSL = `
varying vUV: vec2f;
var textureSamplerSampler: sampler;
var textureSampler: texture_2d<f32>;
uniform fuerza: f32;
uniform edad: f32;
uniform aspecto: f32;

struct Mancha { desvio: vec2f, mascara: f32, brillo: f32 };

fn azar3(p: vec2f) -> vec3f {
  var q = fract(vec3f(p.x, p.y, p.x) * vec3f(0.1031, 0.1030, 0.0973));
  q += vec3f(dot(q, q.yxz + 33.33));
  return fract((q.xxy + q.yzz) * q.zyx);
}

fn gotas(p: vec2f, escala: f32, semilla: f32, prob: f32, caida: f32, edad: f32, antes: Mancha) -> Mancha {
  var q = p * escala;
  let columna = floor(q.x);
  q.y += edad * caida * (0.4 + azar3(vec2f(columna, semilla)).x);
  let celda = floor(q);
  let f = fract(q) - 0.5;
  let r = azar3(celda + semilla);
  if (r.z > prob) { return antes; }
  var d = f - (r.xy - 0.5) * 0.25;
  d.y *= 0.85;
  let ang = atan2(d.y, d.x);
  let radio = (0.14 + 0.14 * azar3(celda + semilla + 7.0).x) * (1.0 + 0.06 * sin(ang * 2.0 + r.x * 20.0) + 0.03 * sin(ang * 5.0 + r.y * 30.0));
  let l = length(d) / radio;
  let m = 1.0 - smoothstep(0.82, 1.0, l);
  var s = antes;
  s.desvio -= d / escala * m * (0.7 + l * l);
  s.mascara = max(s.mascara, m);
  s.brillo += m * (1.0 - smoothstep(0.0, 0.35, length(d / radio - vec2f(-0.35, 0.4))));
  s.brillo -= m * smoothstep(0.6, 1.0, l) * 0.35;
  return s;
}

@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
  let fuerza = uniforms.fuerza;
  let edad = uniforms.edad;
  let aspecto = uniforms.aspecto;
  let v = input.vUV;
  let p = vec2f(v.x * aspecto, v.y);
  let ondas = vec2f(sin(v.y * 17.0 + edad * 7.0) + 0.5 * sin(v.y * 41.0 - edad * 11.0),
                    cos(v.x * 13.0 + edad * 6.0) + 0.5 * cos(v.x * 37.0 + edad * 9.0)) * 0.016 * fuerza;
  var s = Mancha(vec2f(0.0), 0.0, 0.0);
  s = gotas(p, 3.0, 1.0, 0.75 * fuerza, 0.35, edad, s);
  s = gotas(p, 6.5, 13.0, 0.6 * fuerza, 0.55, edad, s);
  s = gotas(p, 15.0, 29.0, 0.45 * fuerza, 0.1, edad, s);
  var desvio = s.desvio;
  desvio.x /= aspecto;
  let chorro = sin(v.x * 31.0 + sin(v.y * 6.0 + edad * 3.0) * 1.5) * sin(v.x * 13.0 - 1.7);
  desvio.x += chorro * 0.012 * fuerza * smoothstep(0.0, 0.6, v.y);

  let uv = clamp(v + ondas + desvio, vec2f(0.001), vec2f(0.999));
  let giro = azar3(v * 917.0).x * 6.2832;
  let desenfoque = 0.085 * fuerza * fuerza * (1.0 - s.mascara * 0.45);
  var color = textureSampleLevel(textureSampler, textureSamplerSampler, uv, 0.0).rgb;
  for (var i = 0; i < 40; i++) {
    let a = f32(i) * 2.39996 + giro;
    let d = sqrt((f32(i) + 0.5) / 40.0) * desenfoque;
    color += textureSampleLevel(textureSampler, textureSamplerSampler, uv + vec2f(cos(a) / aspecto, sin(a)) * d, 0.0).rgb;
  }
  color /= 41.0;

  color = mix(color, color * vec3f(0.72, 0.9, 1.12) + vec3f(0.02, 0.07, 0.12), 0.75 * fuerza);
  let nube = 0.5 + 0.5 * sin(p.x * 5.0 + sin(p.y * 7.0 - edad * 2.0) * 1.5 + edad) * sin(p.y * 4.0 + edad * 1.3);
  let velo = fuerza * sqrt(fuerza) * (0.66 + 0.24 * nube) * (1.0 - s.mascara * 0.22);
  color = mix(color, vec3f(0.76, 0.88, 0.97), velo);
  color += vec3f(s.brillo * 0.3 * fuerza);
  let orilla = smoothstep(0.3, 0.75, length(v - 0.5));
  color = mix(color, vec3f(0.62, 0.82, 0.96), orilla * 0.5 * fuerza);
  color = mix(color, vec3f(0.95, 0.98, 1.0), clamp(exp(-edad * 2.2) * fuerza * 1.15, 0.0, 0.99));
  fragmentOutputs.color = vec4f(color, 1.0);
}
`;

/** 1 (ciego del todo) hasta el 60 % del radio; baja a 0.75 en la orilla; 0 fuera. */
export function intensidadPorDistancia(distancia, radio = 5) {
  if (distancia > radio) return 0;
  return 1 - 0.25 * Math.max(0, (distancia - radio * 0.6) / (radio * 0.4));
}

export function crearPantallaMojada(B, camera) {
  const webgpu = !!camera.getScene().getEngine().isWebGPU;
  if (webgpu) B.ShaderStore.ShadersStoreWGSL.pantallaMojadaFragmentShader = SHADER_WGSL;
  else B.ShaderStore.ShadersStore.pantallaMojadaFragmentShader = SHADER;
  let proceso = null, inicio = 0, duracion = 3, intensidad = 1, reloj = null;

  function quitar() {
    clearTimeout(reloj);
    if (proceso) { proceso.dispose(camera); proceso = null; }
  }

  return {
    get activa() { return proceso !== null; },
    mojar(fuerza = 1, segundos = 3) {
      const ahora = performance.now();
      intensidad = proceso ? Math.max(intensidad, fuerza) : fuerza;
      inicio = ahora; duracion = segundos;
      if (!proceso) {
        proceso = new B.PostProcess('pantalla-mojada', 'pantallaMojada', {
          uniforms: ['fuerza', 'edad', 'aspecto'], size: 1, camera, shaderLanguage: webgpu ? 1 : 0,
        });
        proceso.onApply = (effect) => {
          const edad = (performance.now() - inicio) / 1000, k = Math.min(1, edad / duracion);
          const baja = Math.min(1, Math.max(0, (k - 0.6) / 0.4));
          effect.setFloat('edad', edad);
          effect.setFloat('fuerza', intensidad * (1 - baja * baja * (3 - 2 * baja)));
          effect.setFloat('aspecto', proceso.width / proceso.height);
        };
      }
      clearTimeout(reloj);
      reloj = setTimeout(quitar, segundos * 1000);
    },
    limpiar: quitar,
  };
}
