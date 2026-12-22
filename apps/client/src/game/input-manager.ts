import { fpsConfig, weaponSlots } from '@office/game-config';
import type { MovementInput } from '@office/simulation';
import { getBindings, keyActions, normalizeCode } from './key-bindings';
import type { KeyAction } from './key-bindings';
const browserKeys = new Set(['F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'F12', 'ContextMenu']);
export class InputManager {
  private keys = new Set<string>();
  private fireQueued = false;
  private reloadQueued = false;
  private grenadeQueued = false;
  private jugQueued = false;
  private drawQueued = false;
  private jumpQueued = false;
  private viewQueued = false;
  /** Se pulsó V (cámara libre) desde la última vez que se preguntó. */
  takeViewToggle() { const queued = this.viewQueued; this.viewQueued = false; return queued; }
  private interactQueued = false;
  private liftQueued: number | null = null;
  private transformQueued = false;
  private revertQueued = false;
  private freezeQueued = false;
  private cloneQueued = false;
  /** Arma elegida: 1 pistola, 2 rifle. Se conserva hasta que se cambie. */
  private slot = 1;
  /** Equipo de la partida (en sala): las teclas 1, 2, 3 y la rueda recorren solo eso. Sin definir, todas las armas. */
  private team: readonly (typeof weaponSlots)[number][] | undefined;
  set loadout(team: readonly (typeof weaponSlots)[number][] | undefined) {
    this.team = team;
    if (team?.length && !team.includes(weaponSlots[this.slot - 1]!)) this.slot = weaponSlots.indexOf(team[0]!) + 1;
  }
  private get choices() { return this.team?.length ? this.team : weaponSlots; }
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
  /** Intenta capturar el mouse sin avisar si el navegador no lo permite (sin un clic reciente lo rechaza). Devuelve si lo logró. */
  async tryLock() {
    try { await this.canvas.requestPointerLock(); return this.locked; } catch { return false; }
  }
  private keyDown = (event: KeyboardEvent) => {
    if (!this.locked) return;
    if (event.code === 'Escape') { event.preventDefault(); this.clear(); document.exitPointerLock(); return; }
    // Solo se pueden cancelar los atajos que el navegador entrega a la página.
    // Ctrl+W y otros reservados pueden ejecutarse antes: agacharse usa C sin modificadores.
    if (event.ctrlKey || event.metaKey || event.altKey || browserKeys.has(event.code)) {
      event.preventDefault(); this.clear(); return;
    }
    const code = normalizeCode(event.code);
    // Los números también eligen piso en el ascensor, aunque se hayan cambiado las teclas de las armas.
    if (!this.actions(code).length && !/^Digit[1-8]$/.test(code)) return;
    event.preventDefault();
    this.press(code, event.repeat);
  };
  private actions(code: string): KeyAction[] { const bindings = getBindings(); return keyActions.filter((a) => bindings[a.id] === code).map((a) => a.id); }
  /** Una tecla o botón del mouse que se acaba de presionar. */
  private press(code: string, repeat: boolean) {
    const actions = this.actions(code);
    if (!repeat) {
      if (actions.includes('interact')) this.interactQueued = true;
      if (actions.includes('transform')) this.transformQueued = true;
      if (actions.includes('revert')) this.revertQueued = true;
      if (actions.includes('freeze')) this.freezeQueued = true;
      if (actions.includes('clone')) this.cloneQueued = true;
      if (actions.includes('freeCamera')) this.viewQueued = true;
      if (actions.includes('reload')) this.reloadQueued = true;
      if (actions.includes('grenade')) this.grenadeQueued = true;
      if (actions.includes('jug')) this.jugQueued = true;
      if (actions.includes('fire')) this.fireQueued = true;
      if (/^Digit[1-8]$/.test(code)) this.liftQueued = Number(code.slice(-1)) - 1;
      const number = actions.find((a) => a.startsWith('weapon'));
      const chosen = number ? this.choices[Number(number.slice(-1)) - 1] : undefined;
      if (chosen) { this.slot = weaponSlots.indexOf(chosen) + 1; this.drawQueued = true; }
    }
    if (actions.includes('jump') && !this.keys.has(code)) this.jumpQueued = true;
    this.keys.add(code);
  }
  private keyUp = (event: KeyboardEvent) => { const code = normalizeCode(event.code); this.keys.delete(code); if (this.locked && this.actions(code).length) event.preventDefault(); };
  private mouseMove = (event: MouseEvent) => {
    if (!this.locked) return;
    this.yaw = Math.atan2(Math.sin(this.yaw + event.movementX * fpsConfig.mouseRadians * this.sensitivity), Math.cos(this.yaw + event.movementX * fpsConfig.mouseRadians * this.sensitivity));
    this.pitch = Math.max(-Math.PI / 2 + 0.02, Math.min(Math.PI / 2 - 0.02, this.pitch + event.movementY * fpsConfig.mouseRadians * this.sensitivity));
  };
  private mouseDown = (event: MouseEvent) => { if (!this.locked || event.button > 2) return; if (event.button === 1) event.preventDefault(); this.press(`Mouse${event.button}`, false); };
  private mouseUp = (event: MouseEvent) => { this.keys.delete(`Mouse${event.button}`); };
  private contextMenu = (event: Event) => event.preventDefault();
  private wheel = (event: WheelEvent) => { if (!this.locked) return; event.preventDefault(); if (event.deltaY === 0) return; const list = this.choices, at = Math.max(0, list.indexOf(weaponSlots[this.slot - 1]!)); this.slot = weaponSlots.indexOf(list[(at + (event.deltaY > 0 ? 1 : list.length - 1)) % list.length]!) + 1; };
  private lockError = () => this.onError('El navegador no pudo capturar el mouse. Vuelve a pulsar Entrar a la oficina.');
  private lockChange = () => { if (!this.locked) this.clear(); this.onLock(this.locked); };
  private blur = () => { this.clear(); if (this.locked) document.exitPointerLock(); };
  private visibility = () => { if (document.hidden) this.blur(); };
  clear() { this.keys.clear(); this.viewQueued = false; this.jumpQueued = false; this.fireQueued = false; this.reloadQueued = false; this.grenadeQueued = false; this.jugQueued = false; this.drawQueued = false; this.interactQueued = false; this.liftQueued = null; this.transformQueued = false; this.revertQueued = false; this.freezeQueued = false; this.cloneQueued = false; }
  consume() { const input = this.read(); this.jumpQueued = false; this.fireQueued = false; this.reloadQueued = false; this.grenadeQueued = false; this.jugQueued = false; this.drawQueued = false; this.interactQueued = false; this.liftQueued = null; this.transformQueued = false; this.revertQueued = false; this.freezeQueued = false; this.cloneQueued = false; return input; }
  read(): MovementInput & { fire: boolean; reload: boolean; grenade: boolean; jug: boolean; draw: boolean; slot: number; interact: boolean; liftFloor: number | null; transform: boolean; revert: boolean; freeze: boolean; clone: boolean; turn: number } {
    const bindings = getBindings(), pressed = (action: KeyAction) => this.locked && this.keys.has(bindings[action]);
    return { slot: this.slot, grenade: this.locked && this.grenadeQueued, jug: this.locked && this.jugQueued, draw: this.locked && this.drawQueued, transform: this.locked && this.transformQueued, revert: this.locked && this.revertQueued, freeze: this.locked && this.freezeQueued, clone: this.locked && this.cloneQueued, turn: Number(pressed('turnLeft')) - Number(pressed('turnRight')), interact: this.locked && this.interactQueued, liftFloor: this.locked ? this.liftQueued : null, fire: pressed('fire') || (this.locked && this.fireQueued), reload: this.locked && this.reloadQueued, moveX: Number(pressed('right')) - Number(pressed('left')), moveZ: Number(pressed('forward')) - Number(pressed('back')), yaw: this.yaw, jump: pressed('jump') || (this.locked && this.jumpQueued), sprint: pressed('sprint'), crouch: pressed('crouch'), aim: pressed('aim') };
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
