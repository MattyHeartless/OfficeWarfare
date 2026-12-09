import { weaponAssets, initialWeaponAssetId } from '@office/game-config/weapon-assets';
import { weaponSlots } from '@office/game-config';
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
  private buffers = new Map<WeaponAssetId, AudioBuffer>();
  private decoding: Promise<void> | null = null;
  private voices = new Set<Voice>();
  private disposed = false;
  private started = 0;
  private stolen = 0;
  private lastMix: { gain: number; pan: number } | null = null;
  private constructor(private bytes: Map<WeaponAssetId, ArrayBuffer>, readonly id: WeaponAssetId) {}
  static async load(id: WeaponAssetId = initialWeaponAssetId) {
    const bytes=new Map<WeaponAssetId, ArrayBuffer>();
    for(const weapon of weaponSlots){
      const response=await fetch(weaponAudioUrls[weapon]);
      if(!response.ok)throw new Error(`No se pudo cargar el sonido de ${weaponAssets[weapon].name}.`);
      bytes.set(weapon,await response.arrayBuffer());
    }
    return new CombatAudio(bytes,id);
  }
  async unlock() {
    if(this.disposed)return;
    this.context??=new AudioContext();
    await this.context.resume();
    const context=this.context;
    this.decoding??=(async()=>{ for(const [weapon,data] of this.bytes) this.buffers.set(weapon,await context.decodeAudioData(data.slice(0))); })();
    await this.decoding;
  }
  fire(source: Vec3, listener: Vec3, yaw: number, local: boolean, weapon: WeaponAssetId = this.id) {
    const context=this.context, buffer=this.buffers.get(weapon), config=weaponAssets[weapon].audio;
    if(this.disposed||context?.state!=='running'||!buffer)return;
    const mix=shotMix(source,listener,yaw,local,config.referenceDistance,config.maxDistance);
    if(mix.gain<=0)return;
    while(this.voices.size>=config.maxVoices) {
      const oldest=this.voices.values().next().value!;oldest.source.stop();this.release(oldest);this.stolen++;
    }
    const voice:Voice={source:context.createBufferSource(),gain:context.createGain(),pan:context.createStereoPanner()};
    voice.source.buffer=buffer;voice.gain.gain.value=mix.gain*config.gain;voice.pan.pan.value=mix.pan;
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
  snapshot() { return { id:this.id,state:this.context?.state??'locked',bufferReady:this.buffers.has(this.id),
    duration:this.buffers.get(this.id)?.duration??0,shotsStarted:this.started,activeVoices:this.voices.size,stolenVoices:this.stolen,lastMix:this.lastMix }; }
  dispose() {
    this.disposed=true;for(const voice of [...this.voices]){voice.source.stop();this.release(voice);}
    if(this.context)void this.context.close().catch((error:unknown)=>console.warn('No se pudo cerrar audio.',error));
    this.buffers.clear();
  }
}
