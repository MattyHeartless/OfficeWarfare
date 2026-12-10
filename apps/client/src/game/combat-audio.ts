import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';
import { weaponSlots } from '@office/game-config';
import type { WeaponAssetId, WeaponAssetDefinition } from '@office/game-config/weapon-assets';
import type { MovementState } from '@office/simulation';
type Vec3 = MovementState['position'];
import { weaponAudioUrls, weaponReloadUrls, weaponExtraAudioUrls, mugSoundUrls, mapSoundUrls, ejectionSoundUrls, jugSoundUrls, keyboardSoundUrls, teSientasSoundUrls, waterSoundUrls, stepSoundUrls, pickupSoundUrls } from '../assets/weapon-resources';
/** Volumen base, distancia de referencia y distancia máxima de cada sonido suelto. */
const effectProfile: Record<string, { base: number; reference: number; maximum: number }> = {
  throw: { base: 0.7, reference: 3, maximum: 40 }, bounce: { base: 0.7, reference: 3, maximum: 35 }, explode: { base: 0.9, reference: 4, maximum: 60 },
  casing_pistol: { base: 0.35, reference: 1.5, maximum: 14 }, casing_rifle: { base: 0.35, reference: 1.5, maximum: 14 }, casing_staple: { base: 0.3, reference: 1.5, maximum: 12 },
  ink_1: { base: 0.5, reference: 2, maximum: 20 }, ink_2: { base: 0.5, reference: 2, maximum: 20 }, ray_sparks: { base: 0.45, reference: 2, maximum: 22 },
  jug_slosh: { base: 0.6, reference: 2, maximum: 25 }, jug_throw: { base: 0.7, reference: 3, maximum: 40 }, jug_bounce: { base: 0.7, reference: 3, maximum: 35 }, jug_explode: { base: 0.9, reference: 4, maximum: 60 },
  hit_1: { base: 0.8, reference: 2, maximum: 25 }, hit_2: { base: 0.8, reference: 2, maximum: 25 }, hit_3: { base: 0.8, reference: 2, maximum: 25 },
  keys_fall_1: { base: 0.5, reference: 2, maximum: 18 }, keys_fall_2: { base: 0.5, reference: 2, maximum: 18 }, keys_fall_3: { base: 0.5, reference: 2, maximum: 18 },
  golpe_1: { base: 0.8, reference: 2, maximum: 25 }, golpe_2: { base: 0.8, reference: 2, maximum: 25 },
  chaleco_1: { base: 0.9, reference: 2, maximum: 15 }, chaleco_2: { base: 0.9, reference: 2, maximum: 15 }, taza_toma: { base: 0.7, reference: 2, maximum: 14 },
  botiquin: { base: 0.8, reference: 2, maximum: 15 },
  chapuzon: { base: 0.8, reference: 3, maximum: 30 }, sin_aire: { base: 0.8, reference: 2, maximum: 14 },
  respiro_1: { base: 0.7, reference: 2, maximum: 16 }, respiro_2: { base: 0.7, reference: 2, maximum: 16 },
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`brazada_${i + 1}`, { base: 0.5, reference: 2, maximum: 16 }])),
  puerta_abrir: { base: 0.8, reference: 2, maximum: 18 }, puerta_cerrar: { base: 0.8, reference: 2, maximum: 18 },
  boton: { base: 0.7, reference: 1.5, maximum: 12 },
  ascensor: { base: 0.8, reference: 2, maximum: 22 }, ascensor_viaje: { base: 0.8, reference: 3, maximum: 24 }, ascensor_llega: { base: 0.8, reference: 3, maximum: 24 }, ascensor_motor: { base: 0.35, reference: 3, maximum: 20 }
};
/** Un muro en medio baja el volumen y apaga los agudos. */
const blockedGain = 0.4, blockedCutoff = 900;
export function shotMix(source: Vec3, listener: Vec3, yaw: number, local: boolean, reference: number, maximum: number) {
  if (local) return { gain: 1, pan: 0 };
  const dx=source.x-listener.x, dy=source.y-listener.y, dz=source.z-listener.z;
  const distance=Math.hypot(dx,dy,dz), horizontal=Math.hypot(dx,dz);
  return { gain: distance>=maximum ? 0 : reference/Math.max(reference,distance)*(1-(distance/maximum)**2),
    pan: horizontal<0.001 ? 0 : Math.max(-1,Math.min(1,(dx*Math.cos(yaw)-dz*Math.sin(yaw))/horizontal)) };
}
/** Elige una variación al azar (`roll` entre 0 y 1) que no sea la anterior. */
export function pickVariant(count: number, last: number, roll: number) {
  if (count <= 1) return 0;
  const pick = Math.min(count - 2, Math.floor(roll * (count - 1)));
  return pick >= last && last >= 0 ? pick + 1 : pick;
}
interface Voice { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }
/** Un buffer por arma, voces acotadas y AudioContext activado mediante gesto de entrada. */
export class CombatAudio {
  private context: AudioContext | null = null;
  /** Todo pasa por aquí: bajo el agua se le quitan los agudos. */
  private muffler: BiquadFilterNode | null = null;
  private submerged = false;
  private output(context: AudioContext) {
    if (!this.muffler) { this.muffler = context.createBiquadFilter(); this.muffler.type = 'lowpass'; this.muffler.connect(context.destination); this.setUnderwater(this.submerged); }
    return this.muffler;
  }
  setUnderwater(under: boolean) {
    this.submerged = under;
    if (this.muffler) this.muffler.frequency.value = under ? 600 : 22000;
    if (!under) { this.stopBubbles(); return; }
    const context=this.context,buffer=this.effectBuffers.get('burbujas');
    if (this.disposed || context?.state !== 'running' || !buffer || this.bubbles) return;
    // El ambiente va directo a la salida: es lo único que no se apaga bajo el agua.
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;source.loop=true;gain.gain.value=0.45;source.connect(gain);gain.connect(context.destination);source.start();
    this.bubbles={source,gain};
  }
  private bubbles: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private stopBubbles() {
    const bubbles=this.bubbles;if(!bubbles)return;
    this.bubbles=null;try{bubbles.source.stop();}catch{/* ya terminó */}bubbles.source.disconnect();bubbles.gain.disconnect();
  }
  /** Variaciones del disparo de cada arma (una sola en la mayoría). */
  private buffers = new Map<WeaponAssetId, AudioBuffer[]>();
  private lastVariant = new Map<WeaponAssetId, number>();
  private extraBytes = new Map<string, ArrayBuffer>();
  private extraBuffers = new Map<string, AudioBuffer>();
  private reloadElement: HTMLAudioElement | null = null;
  private reloadTimer = 0;
  private reloadBuffers = new Map<WeaponAssetId, AudioBuffer>();
  private effectBytes = new Map<string, ArrayBuffer>();
  private effectBuffers = new Map<string, AudioBuffer>();
  private reloadsStarted = 0;
  private reloadVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private loop: { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode } | null = null;
  private decoding: Promise<void> | null = null;
  private voices = new Set<Voice>();
  private disposed = false;
  private started = 0;
  private stolen = 0;
  private lastMix: { gain: number; pan: number } | null = null;
  private constructor(private bytes: Map<WeaponAssetId, ArrayBuffer[]>, private reloadBytes: Map<WeaponAssetId, ArrayBuffer>, readonly id: WeaponAssetId) {}
  static async load(id: WeaponAssetId = initialWeaponAssetId) {
    const bytes=new Map<WeaponAssetId, ArrayBuffer[]>(), reloadBytes=new Map<WeaponAssetId, ArrayBuffer>();
    for(const weapon of weaponSlots){
      const variants:ArrayBuffer[]=[];
      for(const url of weaponAudioUrls[weapon]){
        const response=await fetch(url);
        if(!response.ok)throw new Error(`No se pudo cargar el sonido de ${weaponAssets[weapon].name}.`);
        variants.push(await response.arrayBuffer());
      }
      bytes.set(weapon,variants);
      // La recarga es opcional: si falta, se usa el tono provisional.
      const reload=await fetch(weaponReloadUrls[weapon]).catch(()=>null);
      if(reload?.ok)reloadBytes.set(weapon,await reload.arrayBuffer());
    }
    const audio=new CombatAudio(bytes,reloadBytes,id);
    // Sonidos sueltos de un arma (el papel atorado de la impresora): opcionales.
    for(const [name,url] of Object.entries(weaponExtraAudioUrls)){const r=await fetch(url).catch(()=>null);if(r?.ok)audio.extraBytes.set(name,await r.arrayBuffer());}
    // Sonidos de la taza: opcionales, si faltan la taza simplemente no suena.
    for(const [name,url] of Object.entries({...mugSoundUrls,...mapSoundUrls,...ejectionSoundUrls,...jugSoundUrls,...keyboardSoundUrls,...teSientasSoundUrls,...stepSoundUrls,...pickupSoundUrls,...waterSoundUrls})){const r=await fetch(url).catch(()=>null);if(r?.ok)audio.effectBytes.set(name,await r.arrayBuffer());}
    return audio;
  }
  async unlock() {
    if(this.disposed)return;
    this.context??=new AudioContext();
    await this.context.resume();
    const context=this.context;
    this.decoding??=(async()=>{
      for(const [weapon,list] of this.bytes){const decoded:AudioBuffer[]=[];for(const data of list)decoded.push(await context.decodeAudioData(data.slice(0)));this.buffers.set(weapon,decoded);}
      for(const [name,data] of this.extraBytes) this.extraBuffers.set(name,await context.decodeAudioData(data.slice(0)));
      for(const [weapon,data] of this.reloadBytes) this.reloadBuffers.set(weapon,await context.decodeAudioData(data.slice(0)));
      for(const [name,data] of this.effectBytes) this.effectBuffers.set(name,await context.decodeAudioData(data.slice(0)));
    })();
    await this.decoding;
  }
  fire(source: Vec3, listener: Vec3, yaw: number, local: boolean, weapon: WeaponAssetId = this.id, blocked = false) {
    const context=this.context, variants=this.buffers.get(weapon), config=weaponAssets[weapon].audio;
    if(this.disposed||context?.state!=='running'||!variants?.length)return;
    // Con varias variaciones se elige una al azar sin repetir la anterior, y el tono cambia un 3 % arriba o abajo.
    const index=pickVariant(variants.length,this.lastVariant.get(weapon)??-1,Math.random());this.lastVariant.set(weapon,index);
    const buffer=variants[index]!;
    const mix=shotMix(source,listener,yaw,local,config.referenceDistance,config.maxDistance);
    if(mix.gain<=0)return;
    while(this.voices.size>=config.maxVoices) {
      const oldest=this.voices.values().next().value!;oldest.source.stop();this.release(oldest);this.stolen++;
    }
    const voice:Voice={source:context.createBufferSource(),gain:context.createGain(),pan:context.createStereoPanner()};
    voice.source.buffer=buffer;if(variants.length>1)voice.source.playbackRate.value=0.97+Math.random()*0.06;voice.gain.gain.value=mix.gain*config.gain*(blocked?blockedGain:1);voice.pan.pan.value=mix.pan;
    if(blocked){const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=blockedCutoff;voice.source.connect(filter);filter.connect(voice.gain);}
    else voice.source.connect(voice.gain);
    voice.gain.connect(voice.pan);voice.pan.connect(this.output(context));
    voice.source.onended=()=>this.release(voice);this.voices.add(voice);voice.source.start();this.started++;this.lastMix=mix;
  }
  private release(voice: Voice) {
    if(!this.voices.delete(voice))return;
    voice.source.disconnect();voice.gain.disconnect();voice.pan.disconnect();voice.source.onended=null;
  }
  reload(weapon: WeaponAssetId = this.id, empty = false) {
    const context=this.context;if(this.disposed||context?.state!=='running')return;
    const buffer=this.reloadBuffers.get(weapon),config: WeaponAssetDefinition['audio']=weaponAssets[weapon].audio;
    const rate=(empty?config.reloadEmptyRate:config.reloadRate)??1;
    if(buffer&&rate!==1){
      // Un buffer de Web Audio cambia el tono al acelerarse: para que el sonido quepa en la animación sin sonar
      // más agudo se usa un elemento de audio con preservesPitch.
      this.stopReload();
      const element=new Audio(weaponReloadUrls[weapon]);
      element.preservesPitch=true;element.playbackRate=rate;element.volume=Math.min(1,config.reloadGain);
      this.reloadElement=element;
      const delay=empty?(config.reloadEmptyDelaySeconds??0):0;
      const start=()=>{void element.play().catch(()=>undefined);};
      if(delay>0)this.reloadTimer=window.setTimeout(start,delay*1000);else start();
      this.reloadsStarted++;return;
    }
    if(buffer){
      this.stopReload();
      const source=context.createBufferSource(),gain=context.createGain();
      source.buffer=buffer;gain.gain.value=config.reloadGain;
      source.connect(gain);gain.connect(this.output(context));
      const voice={source,gain};this.reloadVoice=voice;
      source.onended=()=>{source.disconnect();gain.disconnect();if(this.reloadVoice===voice)this.reloadVoice=null;};
      source.start();this.reloadsStarted++;return;
    }
    const oscillator=context.createOscillator(),gain=context.createGain(),now=context.currentTime;
    oscillator.type='sine';oscillator.frequency.setValueAtTime(500,now);oscillator.frequency.exponentialRampToValueAtTime(240,now+0.09);
    gain.gain.setValueAtTime(0.025,now);gain.gain.exponentialRampToValueAtTime(0.001,now+0.11);
    oscillator.connect(gain);gain.connect(this.output(context));oscillator.start();oscillator.stop(now+0.12);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  }
  /** Reproduce un buffer con volumen por distancia, paneo y, si hay un muro en medio, apagado de agudos. */
  private emit(buffer: AudioBuffer, volume: number, mix: { gain: number; pan: number }, blocked: boolean, loop = false) {
    const context=this.context;if(!context||(!loop&&mix.gain<=0.005))return null;
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain(),pan=context.createStereoPanner();
    source.buffer=buffer;source.loop=loop;filter.type='lowpass';filter.frequency.value=blocked?blockedCutoff:20000;
    gain.gain.value=mix.gain*volume*(blocked?blockedGain:1);pan.pan.value=mix.pan;
    source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.output(context));
    const nodes={source,gain,pan,filter};
    if(!loop)source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
    source.start();return nodes;
  }
  /** Sonido del mundo (puertas, ascensor, taza) que viene de un punto: volumen por distancia, paneo y muros. */
  spatial(name: string, source: Vec3, listener: Vec3, yaw: number, blocked: boolean, volume = 1) {
    const buffer=this.effectBuffers.get(name),profile=effectProfile[name];
    if(this.disposed||this.context?.state!=='running'||!buffer||!profile)return;
    this.emit(buffer,profile.base*volume,shotMix(source,listener,yaw,false,profile.reference,profile.maximum),blocked);
  }
  private stepTurn = 0;
  /**
   * Pisada de alguien. `walls` = cosas sólidas entre tú y esa persona: una apaga el sonido, dos lo dejan apenas
   * audible y tres o más no dejan pasar nada. Las propias se oyen bajito y sin lado.
   */
  step(surface: 'alfombra' | 'paso', volume: number, source: Vec3, listener: Vec3, yaw: number, walls: number, own: boolean) {
    const buffer=this.effectBuffers.get(`${surface}_${1+(this.stepTurn++%2)}`);
    if(this.disposed||this.context?.state!=='running'||!buffer||walls>=3)return;
    const mix=own?{gain:0.35,pan:0}:shotMix(source,listener,yaw,false,2.5,20);
    // La alfombra amortigua.
    const nodes=this.emit(buffer,volume*(surface==='alfombra'?0.6:0.85)*(walls>=2?0.35:1),mix,walls>0);
    if(nodes)nodes.source.playbackRate.value=0.93+Math.random()*0.14;
  }
  private ejectionLast = new Map<string, number>();
  private inkTurn = 0;
  /** Sonido de lo que escupe un arma. */
  ejection(name: string, source: Vec3, listener: Vec3, yaw: number, blocked: boolean, minGapMs = 70) {
    const context=this.context,sound=name==='ink'?`ink_${1+(this.inkTurn++%2)}`:name;
    const buffer=this.effectBuffers.get(sound),profile=effectProfile[sound];
    if(this.disposed||context?.state!=='running'||!buffer||!profile)return;
    const now=performance.now();if(now-(this.ejectionLast.get(name)??-Infinity)<minGapMs)return;this.ejectionLast.set(name,now);
    const mix=shotMix(source,listener,yaw,false,profile.reference,profile.maximum);
    this.emit(buffer,profile.base,mix,blocked);
  }
  /** Recarga de otro jugador: se oye desde donde está. */
  reloadAt(weapon: WeaponAssetId, source: Vec3, listener: Vec3, yaw: number, blocked: boolean) {
    const buffer=this.reloadBuffers.get(weapon),config=weaponAssets[weapon].audio;
    if(this.disposed||this.context?.state!=='running'||!buffer)return;
    this.emit(buffer,config.reloadGain*0.8,shotMix(source,listener,yaw,false,config.referenceDistance,config.maxDistance*0.6),blocked);
  }
  /** Bucle (motor del ascensor): arranca, se acomoda cada cuadro y se detiene. */
  loopStart(name: string) {
    const buffer=this.effectBuffers.get(name);
    if(this.disposed||this.context?.state!=='running'||!buffer||this.loop)return;
    this.loop=this.emit(buffer,effectProfile[name]?.base??0.3,{gain:0.0001,pan:0},false,true);
  }
  loopMove(name: string, source: Vec3, listener: Vec3, yaw: number, blocked: boolean) {
    const loop=this.loop,profile=effectProfile[name];if(!loop||!profile)return;
    const mix=shotMix(source,listener,yaw,false,profile.reference,profile.maximum);
    loop.gain.gain.value=mix.gain*profile.base*(blocked?blockedGain:1);loop.pan.pan.value=mix.pan;loop.filter.frequency.value=blocked?blockedCutoff:20000;
  }
  loopStop() {
    const loop=this.loop;if(!loop)return;
    this.loop=null;try{loop.source.stop();}catch{/* ya terminó */}loop.source.disconnect();loop.filter.disconnect();loop.gain.disconnect();loop.pan.disconnect();
  }
  /** Papel atorado tras el último disparo de la impresora: suena unos instantes después, desde donde está el arma. */
  jam(weapon: WeaponAssetId, source: Vec3, listener: Vec3, yaw: number, local: boolean, blocked: boolean) {
    const config: WeaponAssetDefinition['audio']=weaponAssets[weapon].audio,buffer=this.extraBuffers.get(`${weapon}:atorada`),context=this.context;
    if(this.disposed||context?.state!=='running'||!buffer)return;
    const mix=shotMix(source,listener,yaw,local,config.referenceDistance,config.maxDistance);
    if(mix.gain<=0.005)return;
    const node=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner();
    node.buffer=buffer;gain.gain.value=mix.gain*config.gain*(blocked?blockedGain:1);pan.pan.value=mix.pan;
    node.connect(gain);gain.connect(pan);pan.connect(this.output(context));
    node.onended=()=>{node.disconnect();gain.disconnect();pan.disconnect();};
    node.start(context.currentTime+(config.jamDelaySeconds??0));
  }
  /** Se cambió de arma o se sacó un arrojable a media recarga. */
  cancelReload() { this.stopReload(); }
  private stopReload() {
    window.clearTimeout(this.reloadTimer);
    if(this.reloadElement){this.reloadElement.pause();this.reloadElement.removeAttribute('src');this.reloadElement.load();this.reloadElement=null;}
    const voice=this.reloadVoice;if(!voice)return;
    this.reloadVoice=null;voice.source.onended=null;try{voice.source.stop();}catch{/* ya terminó */}voice.source.disconnect();voice.gain.disconnect();
  }
  snapshot() { return { reloadReady:this.reloadBuffers.has(this.id),reloadsStarted:this.reloadsStarted, id:this.id,state:this.context?.state??'locked',bufferReady:this.buffers.has(this.id),
    duration:this.buffers.get(this.id)?.[0]?.duration??0,variants:this.buffers.get(this.id)?.length??0,shotsStarted:this.started,activeVoices:this.voices.size,stolenVoices:this.stolen,lastMix:this.lastMix }; }
  dispose() {
    this.disposed=true;this.stopReload();this.loopStop();this.stopBubbles();for(const voice of [...this.voices]){voice.source.stop();this.release(voice);}
    if(this.context)void this.context.close().catch((error:unknown)=>console.warn('No se pudo cerrar audio.',error));
    this.buffers.clear();this.reloadBuffers.clear();
  }
}
