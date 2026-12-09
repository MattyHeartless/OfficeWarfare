import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';
import { weaponSlots } from '@office/game-config';
import type { WeaponAssetId } from '@office/game-config/weapon-assets';
import type { MovementState } from '@office/simulation';
type Vec3 = MovementState['position'];
import { weaponAudioUrls, weaponReloadUrls, mugSoundUrls, mapSoundUrls } from '../assets/weapon-resources';
/** Volumen base, distancia de referencia y distancia máxima de cada sonido suelto. */
const effectProfile: Record<string, { base: number; reference: number; maximum: number }> = {
  throw: { base: 0.7, reference: 3, maximum: 40 }, bounce: { base: 0.7, reference: 3, maximum: 35 }, explode: { base: 0.9, reference: 4, maximum: 60 },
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
interface Voice { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }
/** Un buffer por arma, voces acotadas y AudioContext activado mediante gesto de entrada. */
export class CombatAudio {
  private context: AudioContext | null = null;
  private buffers = new Map<WeaponAssetId, AudioBuffer>();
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
  private constructor(private bytes: Map<WeaponAssetId, ArrayBuffer>, private reloadBytes: Map<WeaponAssetId, ArrayBuffer>, readonly id: WeaponAssetId) {}
  static async load(id: WeaponAssetId = initialWeaponAssetId) {
    const bytes=new Map<WeaponAssetId, ArrayBuffer>(), reloadBytes=new Map<WeaponAssetId, ArrayBuffer>();
    for(const weapon of weaponSlots){
      const response=await fetch(weaponAudioUrls[weapon]);
      if(!response.ok)throw new Error(`No se pudo cargar el sonido de ${weaponAssets[weapon].name}.`);
      bytes.set(weapon,await response.arrayBuffer());
      // La recarga es opcional: si falta, se usa el tono provisional.
      const reload=await fetch(weaponReloadUrls[weapon]).catch(()=>null);
      if(reload?.ok)reloadBytes.set(weapon,await reload.arrayBuffer());
    }
    const audio=new CombatAudio(bytes,reloadBytes,id);
    // Sonidos de la taza: opcionales, si faltan la taza simplemente no suena.
    for(const [name,url] of Object.entries({...mugSoundUrls,...mapSoundUrls})){const r=await fetch(url).catch(()=>null);if(r?.ok)audio.effectBytes.set(name,await r.arrayBuffer());}
    return audio;
  }
  async unlock() {
    if(this.disposed)return;
    this.context??=new AudioContext();
    await this.context.resume();
    const context=this.context;
    this.decoding??=(async()=>{
      for(const [weapon,data] of this.bytes) this.buffers.set(weapon,await context.decodeAudioData(data.slice(0)));
      for(const [weapon,data] of this.reloadBytes) this.reloadBuffers.set(weapon,await context.decodeAudioData(data.slice(0)));
      for(const [name,data] of this.effectBytes) this.effectBuffers.set(name,await context.decodeAudioData(data.slice(0)));
    })();
    await this.decoding;
  }
  fire(source: Vec3, listener: Vec3, yaw: number, local: boolean, weapon: WeaponAssetId = this.id, blocked = false) {
    const context=this.context, buffer=this.buffers.get(weapon), config=weaponAssets[weapon].audio;
    if(this.disposed||context?.state!=='running'||!buffer)return;
    const mix=shotMix(source,listener,yaw,local,config.referenceDistance,config.maxDistance);
    if(mix.gain<=0)return;
    while(this.voices.size>=config.maxVoices) {
      const oldest=this.voices.values().next().value!;oldest.source.stop();this.release(oldest);this.stolen++;
    }
    const voice:Voice={source:context.createBufferSource(),gain:context.createGain(),pan:context.createStereoPanner()};
    voice.source.buffer=buffer;voice.gain.gain.value=mix.gain*config.gain*(blocked?blockedGain:1);voice.pan.pan.value=mix.pan;
    if(blocked){const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=blockedCutoff;voice.source.connect(filter);filter.connect(voice.gain);}
    else voice.source.connect(voice.gain);
    voice.gain.connect(voice.pan);voice.pan.connect(context.destination);
    voice.source.onended=()=>this.release(voice);this.voices.add(voice);voice.source.start();this.started++;this.lastMix=mix;
  }
  private release(voice: Voice) {
    if(!this.voices.delete(voice))return;
    voice.source.disconnect();voice.gain.disconnect();voice.pan.disconnect();voice.source.onended=null;
  }
  reload(weapon: WeaponAssetId = this.id) {
    const context=this.context;if(this.disposed||context?.state!=='running')return;
    const buffer=this.reloadBuffers.get(weapon);
    if(buffer){
      this.stopReload();
      const source=context.createBufferSource(),gain=context.createGain();
      source.buffer=buffer;gain.gain.value=weaponAssets[weapon].audio.reloadGain;
      source.connect(gain);gain.connect(context.destination);
      const voice={source,gain};this.reloadVoice=voice;
      source.onended=()=>{source.disconnect();gain.disconnect();if(this.reloadVoice===voice)this.reloadVoice=null;};
      source.start();this.reloadsStarted++;return;
    }
    const oscillator=context.createOscillator(),gain=context.createGain(),now=context.currentTime;
    oscillator.type='sine';oscillator.frequency.setValueAtTime(500,now);oscillator.frequency.exponentialRampToValueAtTime(240,now+0.09);
    gain.gain.setValueAtTime(0.025,now);gain.gain.exponentialRampToValueAtTime(0.001,now+0.11);
    oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(now+0.12);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  }
  /** Reproduce un buffer con volumen por distancia, paneo y, si hay un muro en medio, apagado de agudos. */
  private emit(buffer: AudioBuffer, volume: number, mix: { gain: number; pan: number }, blocked: boolean, loop = false) {
    const context=this.context;if(!context||(!loop&&mix.gain<=0.005))return null;
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain(),pan=context.createStereoPanner();
    source.buffer=buffer;source.loop=loop;filter.type='lowpass';filter.frequency.value=blocked?blockedCutoff:20000;
    gain.gain.value=mix.gain*volume*(blocked?blockedGain:1);pan.pan.value=mix.pan;
    source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(context.destination);
    const nodes={source,gain,pan,filter};
    if(!loop)source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
    source.start();return nodes;
  }
  /** Sonido del mundo (puertas, ascensor, taza) que viene de un punto: volumen por distancia, paneo y muros. */
  spatial(name: string, source: Vec3, listener: Vec3, yaw: number, blocked: boolean) {
    const buffer=this.effectBuffers.get(name),profile=effectProfile[name];
    if(this.disposed||this.context?.state!=='running'||!buffer||!profile)return;
    this.emit(buffer,profile.base,shotMix(source,listener,yaw,false,profile.reference,profile.maximum),blocked);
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
  private stopReload() {
    const voice=this.reloadVoice;if(!voice)return;
    this.reloadVoice=null;voice.source.onended=null;try{voice.source.stop();}catch{/* ya terminó */}voice.source.disconnect();voice.gain.disconnect();
  }
  snapshot() { return { reloadReady:this.reloadBuffers.has(this.id),reloadsStarted:this.reloadsStarted, id:this.id,state:this.context?.state??'locked',bufferReady:this.buffers.has(this.id),
    duration:this.buffers.get(this.id)?.duration??0,shotsStarted:this.started,activeVoices:this.voices.size,stolenVoices:this.stolen,lastMix:this.lastMix }; }
  dispose() {
    this.disposed=true;this.stopReload();this.loopStop();for(const voice of [...this.voices]){voice.source.stop();this.release(voice);}
    if(this.context)void this.context.close().catch((error:unknown)=>console.warn('No se pudo cerrar audio.',error));
    this.buffers.clear();this.reloadBuffers.clear();
  }
}
