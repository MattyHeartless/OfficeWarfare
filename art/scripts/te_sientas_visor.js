// Página de prueba de Te Sientas. La arma te_sientas_visor.py en un solo HTML (modelo y sonidos dentro).
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';

registerBuiltInLoaders();
const $ = (id) => document.getElementById(id);
const canvas = $('vista');
const engine = new Engine(canvas, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.55, 0.62, 0.72, 1);
const camera = new ArcRotateCamera('camara', 0, 1.35, 1.7, new Vector3(0, 0.12, 0), scene);
camera.minZ = 0.05; camera.wheelPrecision = 120; camera.fov = 0.82;
const cielo = new HemisphericLight('cielo', new Vector3(0, 1, 0), scene); cielo.intensity = 1.1; cielo.groundColor = new Color3(0.35, 0.3, 0.35);
const sol = new DirectionalLight('sol', new Vector3(-0.4, -0.6, 0.7), scene); sol.intensity = 1.6;

// ---- Sonidos
const audio = new AudioContext();
const sonidos = {};
const cargarSonidos = Promise.all(Object.entries(window.SONIDOS).map(async ([nombre, b64]) => {
  sonidos[nombre] = await audio.decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
}));
let pendientes = [];
function sonar(nombre, enSegundos, volumen = 1) {
  const fuente = audio.createBufferSource(), ganancia = audio.createGain();
  fuente.buffer = sonidos[nombre]; fuente.playbackRate.value = velocidad(); ganancia.gain.value = volumen;
  fuente.connect(ganancia); ganancia.connect(audio.destination);
  fuente.start(audio.currentTime + enSegundos / velocidad());
  pendientes.push(fuente);
}

const velocidad = () => ($('lento').checked ? 0.3 : 1);
let clips, golpes = 0, activo = null;
function reproducir(nombre) {
  for (const clip of clips.values()) clip.stop();
  for (const fuente of pendientes) { try { fuente.stop(); } catch { /* ya terminó */ } }
  pendientes = [];
  activo = clips.get(nombre);
  activo.start(false, velocidad());
}
function tajo() {
  if (!clips) return;
  void audio.resume();
  const par = golpes % 2;
  reproducir(par ? 'Golpe_B' : 'Golpe_A');
  sonar(`tajo_${par + 1}`, 0.15, 0.8);
  // El golpe cae a los 0.25 s, igual que en el juego.
  if ($('pega').checked) sonar(`golpe_${1 + Math.floor(Math.random() * 2)}`, 0.25);
  golpes++;
}
function recargar() {
  if (!clips) return;
  void audio.resume();
  reproducir('Recargar');
  sonar('recarga', 0);
}
// La posición de la cámara que ve el arma como la ve quien la usa.
const vistaJugador = () => { camera.alpha = Math.PI / 2; camera.beta = 1.38; camera.radius = 1.75; };

$('tajo').onclick = tajo;
$('recargar').onclick = recargar;
$('frente').onclick = vistaJugador;
let abajo = null;
canvas.addEventListener('pointerdown', (e) => { abajo = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => { if (abajo && Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) < 5) tajo(); abajo = null; });
addEventListener('keydown', (e) => { if (e.code === 'KeyR') recargar(); if (e.code === 'Space') { e.preventDefault(); tajo(); } });

const bytes = Uint8Array.from(atob(window.MODELO), (c) => c.charCodeAt(0));
const archivo = new File([bytes], 'te-sientas.glb');
const contenido = await LoadAssetContainerAsync(archivo, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
contenido.addAllToScene();
await cargarSonidos;
clips = new Map(contenido.animationGroups.map((g) => [g.name, g]));
camera.attachControl(canvas, true);
vistaJugador();
$('estado').textContent = 'Clic o Espacio: tajo · R: recargar · arrastra para girarla';
window.listo = { clips: [...clips.keys()], sonidos: Object.keys(sonidos) };
engine.runRenderLoop(() => scene.render());
addEventListener('resize', () => engine.resize());
