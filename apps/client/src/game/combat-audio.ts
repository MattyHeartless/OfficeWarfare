import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';
import type { WeaponAssetId } from '@office/game-config/weapon-assets';
import type { MovementState } from '@office/simulation';
type Vec3 = MovementState['position'];
import { weaponAudioUrls } from '../assets/weapon-resources';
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
  private buffer: AudioBuffer | null = null;
  private decoding: Promise<AudioBuffer> | null = null;
  private voices = new Set<Voice>();
  private disposed = false;
  private started = 0;
  private stolen = 0;
  private lastMix: { gain: number; pan: number } | null = null;
  private readonly config;
  private constructor(private bytes: ArrayBuffer, readonly id: WeaponAssetId) { this.config=weaponAssets[id].audio; }
  static async load(id: WeaponAssetId = initialWeaponAssetId) {
    const response=await fetch(weaponAudioUrls[id]);
    if(!response.ok)throw new Error(`No se pudo cargar el sonido de ${weaponAssets[id].name}.`);
    return new CombatAudio(await response.arrayBuffer(),id);
  }
  async unlock() {
    if(this.disposed)return;
    this.context??=new AudioContext();
    await this.context.resume();
    this.decoding??=this.context.decodeAudioData(this.bytes.slice(0));
    this.buffer=await this.decoding;
  }
  fire(source: Vec3, listener: Vec3, yaw: number, local: boolean) {
    const context=this.context;
    if(this.disposed||context?.state!=='running'||!this.buffer)return;
    const mix=shotMix(source,listener,yaw,local,this.config.referenceDistance,this.config.maxDistance);
    if(mix.gain<=0)return;
    while(this.voices.size>=this.config.maxVoices) {
      const oldest=this.voices.values().next().value!;oldest.source.stop();this.release(oldest);this.stolen++;
    }
    const voice:Voice={source:context.createBufferSource(),gain:context.createGain(),pan:context.createStereoPanner()};
    voice.source.buffer=this.buffer;voice.gain.gain.value=mix.gain*this.config.gain;voice.pan.pan.value=mix.pan;
    voice.source.connect(voice.gain);voice.gain.connect(voice.pan);voice.pan.connect(context.destination);
    voice.source.onended=()=>this.release(voice);this.voices.add(voice);voice.source.start();this.started++;this.lastMix=mix;
  }
  private release(voice: Voice) {
    if(!this.voices.delete(voice))return;
    voice.source.disconnect();voice.gain.disconnect();voice.pan.disconnect();voice.source.onended=null;
  }
  reload() {
    const context=this.context;if(this.disposed||context?.state!=='running')return;
    const oscillator=context.createOscillator(),gain=context.createGain(),now=context.currentTime;
    oscillator.type='sine';oscillator.frequency.setValueAtTime(500,now);oscillator.frequency.exponentialRampToValueAtTime(240,now+0.09);
    gain.gain.setValueAtTime(0.025,now);gain.gain.exponentialRampToValueAtTime(0.001,now+0.11);
    oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(now+0.12);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  }
  snapshot() { return { id:this.id,state:this.context?.state??'locked',bufferReady:this.buffer!==null,
    duration:this.buffer?.duration??0,shotsStarted:this.started,activeVoices:this.voices.size,stolenVoices:this.stolen,lastMix:this.lastMix }; }
  dispose() {
    this.disposed=true;for(const voice of [...this.voices]){voice.source.stop();this.release(voice);}
    if(this.context)void this.context.close().catch((error:unknown)=>console.warn('No se pudo cerrar audio.',error));
    this.buffer=null;
  }
}
