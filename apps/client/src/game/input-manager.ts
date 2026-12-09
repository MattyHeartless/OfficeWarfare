import { fpsConfig, weaponSlots } from '@office/game-config';
import type { MovementInput } from '@office/simulation';
const handled = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'ShiftLeft', 'ShiftRight', 'Space', 'Tab', 'KeyR', 'KeyE', 'KeyF', 'KeyX', 'KeyT', 'KeyQ', 'KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']);
const browserKeys = new Set(['F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'F12', 'ContextMenu']);
export class InputManager {
  private keys = new Set<string>();
  private aiming = false;
  private firing = false;
  private fireQueued = false;
  private reloadQueued = false;
  private grenadeQueued = false;
  private jumpQueued = false;
  private interactQueued = false;
  private liftQueued: number | null = null;
  private transformQueued = false;
  private revertQueued = false;
  private freezeQueued = false;
  /** Arma elegida: 1 pistola, 2 rifle. Se conserva hasta que se cambie. */
  private slot = 1;
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  constructor(private readonly canvas: HTMLCanvasElement, private readonly onLock: (locked: boolean) => void, private readonly onError: (message: string) => void) {
    document.addEventListener('keydown', this.keyDown, true);
    document.addEventListener('keyup', this.keyUp, true);
    document.addEventListener('mousemove', this.mouseMove);
    document.addEventListener('pointerlockchange', this.lockChange);
    document.addEventListener('pointerlockerror', this.lockError);
    window.addEventListener('blur', this.blur);
    document.addEventListener('visibilitychange', this.visibility);
    canvas.addEventListener('mousedown', this.mouseDown);
    window.addEventListener('mouseup', this.mouseUp);
    canvas.addEventListener('contextmenu', this.contextMenu);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  async lock() {
    try { await this.canvas.requestPointerLock(); }
    catch (error) { console.error('Pointer Lock rechazado.', error); this.onError('No se pudo activar el mouse. Vuelve a pulsar Entrar a la oficina.'); }
  }
  private keyDown = (event: KeyboardEvent) => {
    if (!this.locked) return;
    if (event.code === 'Escape') { event.preventDefault(); this.clear(); document.exitPointerLock(); return; }
    // Solo se pueden cancelar los atajos que el navegador entrega a la página.
    // Ctrl+W y otros reservados pueden ejecutarse antes: agacharse usa C sin modificadores.
    if (event.ctrlKey || event.metaKey || event.altKey || browserKeys.has(event.code)) {
      event.preventDefault(); this.clear(); return;
    }
    if (handled.has(event.code)) {
      event.preventDefault();
      if (event.code === 'KeyE' && !event.repeat) this.interactQueued = true;
      if (event.code === 'KeyF' && !event.repeat) this.transformQueued = true;
      if (event.code === 'KeyX' && !event.repeat) this.revertQueued = true;
      if (event.code === 'KeyT' && !event.repeat) this.freezeQueued = true;
      if (/^Digit[1-6]$/.test(event.code) && !event.repeat) this.liftQueued = Number(event.code.slice(-1))-1;
      if (/^Digit[1-5]$/.test(event.code) && !event.repeat && Number(event.code.slice(-1)) <= weaponSlots.length) this.slot = Number(event.code.slice(-1));
      if (event.code === 'KeyR' && !event.repeat) this.reloadQueued = true;
      if (event.code === 'KeyG' && !event.repeat) this.grenadeQueued = true;
      if (event.code === 'Space' && !this.keys.has(event.code)) this.jumpQueued = true;
      this.keys.add(event.code);
    }
  };
  private keyUp = (event: KeyboardEvent) => { this.keys.delete(event.code); if (this.locked && handled.has(event.code)) event.preventDefault(); };
  private mouseMove = (event: MouseEvent) => {
    if (!this.locked) return;
    this.yaw = Math.atan2(Math.sin(this.yaw + event.movementX * fpsConfig.mouseRadians * this.sensitivity), Math.cos(this.yaw + event.movementX * fpsConfig.mouseRadians * this.sensitivity));
    this.pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, this.pitch + event.movementY * fpsConfig.mouseRadians * this.sensitivity));
  };
  private mouseDown = (event: MouseEvent) => { if (!this.locked) return; if (event.button === 2) this.aiming = true; if (event.button === 0) { this.firing = true; this.fireQueued = true; } };
  private mouseUp = (event: MouseEvent) => { if (event.button === 2) this.aiming = false; if (event.button === 0) this.firing = false; };
  private contextMenu = (event: Event) => event.preventDefault();
  private wheel = (event: WheelEvent) => { if (!this.locked) return; event.preventDefault(); if (event.deltaY !== 0) this.slot = (this.slot - 1 + (event.deltaY > 0 ? 1 : weaponSlots.length - 1)) % weaponSlots.length + 1; };
  private lockError = () => this.onError('El navegador no pudo capturar el mouse. Vuelve a pulsar Entrar a la oficina.');
  private lockChange = () => { if (!this.locked) this.clear(); this.onLock(this.locked); };
  private blur = () => { this.clear(); if (this.locked) document.exitPointerLock(); };
  private visibility = () => { if (document.hidden) this.blur(); };
  clear() { this.keys.clear(); this.aiming = false; this.jumpQueued = false; this.firing = false; this.fireQueued = false; this.reloadQueued = false; this.grenadeQueued = false; this.interactQueued = false; this.liftQueued = null; this.transformQueued = false; this.revertQueued = false; this.freezeQueued = false; }
  consume() { const input = this.read(); this.jumpQueued = false; this.fireQueued = false; this.reloadQueued = false; this.grenadeQueued = false; this.interactQueued = false; this.liftQueued = null; this.transformQueued = false; this.revertQueued = false; this.freezeQueued = false; return input; }
  read(): MovementInput & { fire: boolean; reload: boolean; grenade: boolean; slot: number; interact: boolean; liftFloor: number | null; transform: boolean; revert: boolean; freeze: boolean; turn: number } {
    const pressed = (code: string) => this.locked && this.keys.has(code);
    return { slot: this.slot, grenade: this.locked && this.grenadeQueued, transform: this.locked && this.transformQueued, revert: this.locked && this.revertQueued, freeze: this.locked && this.freezeQueued, turn: Number(pressed('KeyQ')) - Number(pressed('KeyR')), interact: this.locked && this.interactQueued, liftFloor: this.locked ? this.liftQueued : null, fire: this.locked && (this.firing || this.fireQueued), reload: this.locked && this.reloadQueued, moveX: Number(pressed('KeyD')) - Number(pressed('KeyA')), moveZ: Number(pressed('KeyW')) - Number(pressed('KeyS')), yaw: this.yaw, jump: pressed('Space') || (this.locked && this.jumpQueued), sprint: pressed('ShiftLeft') || pressed('ShiftRight'), crouch: pressed('KeyC'), aim: this.locked && this.aiming };
  }
  dispose() {
    if (this.locked) document.exitPointerLock();
    document.removeEventListener('keydown', this.keyDown, true); document.removeEventListener('keyup', this.keyUp, true);
    document.removeEventListener('mousemove', this.mouseMove); document.removeEventListener('pointerlockchange', this.lockChange);
    document.removeEventListener('pointerlockerror', this.lockError); window.removeEventListener('blur', this.blur);
    document.removeEventListener('visibilitychange', this.visibility); this.canvas.removeEventListener('mousedown', this.mouseDown);
    window.removeEventListener('mouseup', this.mouseUp); this.canvas.removeEventListener('contextmenu', this.contextMenu); this.canvas.removeEventListener('wheel', this.wheel); this.clear();
  }
}
