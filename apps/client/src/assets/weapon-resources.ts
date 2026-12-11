import type { WeaponAssetId, ProjectileModelId } from '@office/game-config/weapon-assets';
import ow2000Url from '../../../../assets/optimized/weapons/ow-2000/ow-2000.glb?url';
import owM4Url from '../../../../assets/optimized/weapons/ow-m4/ow-m4.glb?url';
import engrapadoraUrl from '../../../../assets/optimized/weapons/ow-engrapadora/ow-engrapadora.glb?url';
import rayoUrl from '../../../../assets/optimized/weapons/ow-rayo/ow-rayo.glb?url';
import impresoraUrl from '../../../../assets/optimized/weapons/ow-impresora/ow-impresora.glb?url';
/** Vite sirve el recurso local y publica una URL con hash en el build. */
import tecladoUrl from '../../../../assets/optimized/weapons/ow-teclado/ow-teclado.glb?url';
import tecladoFireUrl from '../../../../assets/optimized/weapons/ow-teclado/fire.wav?url';
import tecladoFire2Url from '../../../../assets/optimized/weapons/ow-teclado/fire_2.wav?url';
import tecladoFire3Url from '../../../../assets/optimized/weapons/ow-teclado/fire_3.wav?url';
import tecladoReloadUrl from '../../../../assets/optimized/weapons/ow-teclado/reload.wav?url';
import teSientasUrl from '../../../../assets/optimized/weapons/ow-te-sientas/ow-te-sientas.glb?url';
import teSientasFireUrl from '../../../../assets/optimized/weapons/ow-te-sientas/fire.wav?url';
import teSientasFire2Url from '../../../../assets/optimized/weapons/ow-te-sientas/fire_2.wav?url';
import teSientasReloadUrl from '../../../../assets/optimized/weapons/ow-te-sientas/reload.wav?url';
export const weaponResourceUrls = { 'ow-te-sientas': teSientasUrl, 'ow-teclado': tecladoUrl, 'ow-2000': ow2000Url, 'ow-m4': owM4Url, 'ow-engrapadora': engrapadoraUrl, 'ow-rayo': rayoUrl, 'ow-impresora': impresoraUrl } satisfies Record<WeaponAssetId, string>;

import fireUrl from '../../../../assets/optimized/weapons/ow-2000/fire.wav?url';
import m4FireUrl from '../../../../assets/optimized/weapons/ow-m4/fire.wav?url';
import engrapadoraFireUrl from '../../../../assets/optimized/weapons/ow-engrapadora/fire.wav?url';
import rayoFireUrl from '../../../../assets/optimized/weapons/ow-rayo/fire.wav?url';
import rayoFire2Url from '../../../../assets/optimized/weapons/ow-rayo/fire_2.wav?url';
import rayoFire3Url from '../../../../assets/optimized/weapons/ow-rayo/fire_3.wav?url';
import impresoraFireUrl from '../../../../assets/optimized/weapons/ow-impresora/fire.wav?url';
/** Variaciones del disparo de cada arma: la pistola de rayos trae tres, las demás una. */
export const weaponAudioUrls = { 'ow-te-sientas': [teSientasFireUrl, teSientasFire2Url], 'ow-teclado': [tecladoFireUrl, tecladoFire2Url, tecladoFire3Url], 'ow-2000': [fireUrl], 'ow-m4': [m4FireUrl], 'ow-engrapadora': [engrapadoraFireUrl], 'ow-rayo': [rayoFireUrl, rayoFire2Url, rayoFire3Url], 'ow-impresora': [impresoraFireUrl] } satisfies Record<WeaponAssetId, readonly string[]>;

import bulletUrl from '../../../../assets/optimized/effects/bullet.glb?url';
import grapaUrl from '../../../../assets/optimized/effects/grapa.glb?url';
import rayoLaserUrl from '../../../../assets/optimized/effects/rayo-laser.glb?url';
import hojaUrl from '../../../../assets/optimized/effects/hoja.glb?url';
export const bulletModelUrl = bulletUrl;
/** Modelos de los proyectiles que se ven volar, por el id que usa `weaponEffects`. */
export const projectileModelUrls: Record<ProjectileModelId, string> = { bullet: bulletUrl, grapa: grapaUrl, 'rayo-laser': rayoLaserUrl, hoja: hojaUrl };

import reloadUrl from '../../../../assets/optimized/weapons/ow-2000/reload.wav?url';
import m4ReloadUrl from '../../../../assets/optimized/weapons/ow-m4/reload.wav?url';
import engrapadoraReloadUrl from '../../../../assets/optimized/weapons/ow-engrapadora/reload.wav?url';
import rayoReloadUrl from '../../../../assets/optimized/weapons/ow-rayo/reload.wav?url';
import impresoraReloadUrl from '../../../../assets/optimized/weapons/ow-impresora/reload.wav?url';
export const weaponReloadUrls = { 'ow-te-sientas': teSientasReloadUrl, 'ow-teclado': tecladoReloadUrl, 'ow-2000': reloadUrl, 'ow-m4': m4ReloadUrl, 'ow-engrapadora': engrapadoraReloadUrl, 'ow-rayo': rayoReloadUrl, 'ow-impresora': impresoraReloadUrl } satisfies Record<WeaponAssetId, string>;
/** Sonidos sueltos de un arma, con la clave `arma:nombre` (el papel atorado de la impresora). */
import impresoraJamUrl from '../../../../assets/optimized/weapons/ow-impresora/atorada.wav?url';
export const weaponExtraAudioUrls: Record<string, string> = { 'ow-impresora:atorada': impresoraJamUrl };

import mugUrl from '../../../../assets/optimized/weapons/taza/taza.glb?url';
import mugThrowUrl from '../../../../assets/optimized/weapons/taza/throw.wav?url';
import mugBounceUrl from '../../../../assets/optimized/weapons/taza/bounce.wav?url';
import mugExplodeUrl from '../../../../assets/optimized/weapons/taza/explode.wav?url';
export const mugModelUrl = mugUrl;
/** Sonidos del edificio (puertas y ascensor), por nombre de archivo sin extensión. */
const mapSounds = import.meta.glob('../../../../assets/optimized/environments/office-tower/sonidos/*.wav', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export const mapSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(mapSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const ejectionSounds = import.meta.glob<string>('../../../../assets/optimized/effects/expulsiones/*.wav', { eager: true, query: '?url', import: 'default' });
/** Sonidos de las expulsiones, por nombre de archivo: casing_pistol, casing_rifle, casing_staple, ink_1, ink_2, ray_sparks. */
export const ejectionSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(ejectionSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const stepSounds = import.meta.glob<string>('../../../../assets/optimized/effects/pasos/*.wav', { eager: true, query: '?url', import: 'default' });
/** Pisadas: paso_1, paso_2 (piso duro), alfombra_1 y alfombra_2. */
export const stepSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(stepSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const pickupSounds = import.meta.glob<string>('../../../../assets/optimized/effects/recoger/*.wav', { eager: true, query: '?url', import: 'default' });
/** Al recoger del piso: chaleco_1, chaleco_2, botiquin y taza_toma (el garrafón usa su chapoteo, jug_slosh). */
export const pickupSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(pickupSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const waterSounds = import.meta.glob<string>('../../../../assets/optimized/effects/agua/*.wav', { eager: true, query: '?url', import: 'default' });
/** Alberca: chapuzon, brazada_1 a 8, respiro_1 y 2, sin_aire y el bucle burbujas. */
export const waterSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(waterSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const jugSounds = import.meta.glob<string>('../../../../assets/optimized/effects/garrafon/*.wav', { eager: true, query: '?url', import: 'default' });
export const jugSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(jugSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const keyboardSounds = import.meta.glob<string>('../../../../assets/optimized/weapons/ow-teclado/{hit,keys_fall}_*.wav', { eager: true, query: '?url', import: 'default' });
export const keyboardSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(keyboardSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
export const mugSoundUrls = { throw: mugThrowUrl, bounce: mugBounceUrl, explode: mugExplodeUrl } as const;

const teSientasSounds = import.meta.glob<string>('../../../../assets/optimized/weapons/ow-te-sientas/golpe_*.wav', { eager: true, query: '?url', import: 'default' });
/** Golpes de Te Sientas al pegar: golpe_1 y golpe_2. */
export const teSientasSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(teSientasSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
const sniperSounds = import.meta.glob<string>('../../../../assets/optimized/effects/francotirador/*.wav', { eager: true, query: '?url', import: 'default' });
/** Disparo de los francotiradores de «Corre por tu nómina»: francotirador. */
export const sniperSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(sniperSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
