/** Teclas del juego que cada quien puede cambiar. Se guardan en este navegador. */

/**
 * `general` sirve siempre; `combat` solo con armas y `prop` solo disfrazado, así que esas dos pueden compartir tecla
 * (por ejemplo, R recarga y también gira el objeto).
 */
export type KeyGroup = 'general' | 'combat' | 'prop';

export const keyActions = [
  { id: 'forward', label: 'Avanzar', group: 'general', code: 'KeyW' },
  { id: 'back', label: 'Retroceder', group: 'general', code: 'KeyS' },
  { id: 'left', label: 'Izquierda', group: 'general', code: 'KeyA' },
  { id: 'right', label: 'Derecha', group: 'general', code: 'KeyD' },
  { id: 'jump', label: 'Saltar / subir nadando', group: 'general', code: 'Space' },
  { id: 'crouch', label: 'Agacharte / hundirte', group: 'general', code: 'KeyC' },
  { id: 'sprint', label: 'Correr', group: 'general', code: 'ShiftLeft' },
  { id: 'interact', label: 'Usar puertas y botones · empujar', group: 'general', code: 'KeyE' },
  { id: 'scores', label: 'Ver puntos', group: 'general', code: 'Tab' },
  { id: 'voteYes', label: 'Votar sí', group: 'general', code: 'KeyY' },
  { id: 'voteNo', label: 'Votar no', group: 'general', code: 'KeyN' },
  { id: 'fire', label: 'Disparar / golpear / lanzar', group: 'combat', code: 'Mouse0' },
  { id: 'aim', label: 'Apuntar', group: 'combat', code: 'Mouse2' },
  { id: 'reload', label: 'Recargar', group: 'combat', code: 'KeyR' },
  { id: 'grenade', label: 'Sacar taza', group: 'combat', code: 'KeyG' },
  { id: 'jug', label: 'Sacar garrafón', group: 'combat', code: 'KeyH' },
  { id: 'weapon1', label: 'Arma 1', group: 'combat', code: 'Digit1' },
  { id: 'weapon2', label: 'Arma 2', group: 'combat', code: 'Digit2' },
  { id: 'weapon3', label: 'Arma 3', group: 'combat', code: 'Digit3' },
  { id: 'weapon4', label: 'Arma 4 (práctica)', group: 'combat', code: 'Digit4' },
  { id: 'weapon5', label: 'Arma 5 (práctica)', group: 'combat', code: 'Digit5' },
  { id: 'weapon6', label: 'Arma 6 (práctica)', group: 'combat', code: 'Digit6' },
  { id: 'transform', label: 'Convertirte en objeto', group: 'prop', code: 'KeyF' },
  { id: 'revert', label: 'Quitar disfraz', group: 'prop', code: 'KeyX' },
  { id: 'freeze', label: 'Quedarte inmóvil', group: 'prop', code: 'KeyT' },
  { id: 'turnLeft', label: 'Girar objeto a la izquierda', group: 'prop', code: 'KeyQ' },
  { id: 'turnRight', label: 'Girar objeto a la derecha', group: 'prop', code: 'KeyR' },
  { id: 'freeCamera', label: 'Cámara libre', group: 'prop', code: 'KeyV' },
  { id: 'clone', label: 'Dejar un clon', group: 'prop', code: 'KeyG' }
] as const satisfies readonly { id: string; label: string; group: KeyGroup; code: string }[];

export type KeyAction = typeof keyActions[number]['id'];
export type KeyBindings = Readonly<Record<KeyAction, string>>;

export const defaultBindings = Object.fromEntries(keyActions.map((a) => [a.id, a.code])) as KeyBindings;

/** Las dos teclas Mayús cuentan como una. */
export const normalizeCode = (code: string) => code === 'ShiftRight' ? 'ShiftLeft' : code;

/** Escape, las F y los atajos del navegador (Ctrl, Alt, ⌘) no se pueden asignar. */
export const canBind = (code: string) => !/^(Escape|F\d+|Control|Alt|Meta|OS|ContextMenu|CapsLock)/.test(code) && code !== '';

const names: Record<string, string> = {
  Space: 'Espacio', ShiftLeft: 'Mayús', Tab: 'Tab', Enter: 'Enter', Backspace: 'Borrar', Mouse0: 'Clic izq.', Mouse1: 'Botón central', Mouse2: 'Clic der.',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Semicolon: 'Ñ / ;', Comma: ',', Period: '.', Minus: '-', Equal: '=', Slash: '/', Backquote: '`'
};
export const keyLabel = (code: string) => names[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Núm ');

/** Las acciones que quedarían peleadas por compartir tecla. */
export function conflicts(bindings: KeyBindings): Set<KeyAction> {
  const found = new Set<KeyAction>();
  for (const a of keyActions) for (const b of keyActions)
    if (a.id !== b.id && bindings[a.id] === bindings[b.id] && (a.group === b.group || a.group === 'general' || b.group === 'general')) found.add(a.id);
  return found;
}

/** Asigna una tecla; quien la usaba y chocaría se queda con la que se suelta (se intercambian). */
export function rebind(bindings: KeyBindings, action: KeyAction, code: string): KeyBindings {
  const target = keyActions.find((a) => a.id === action)!, old = bindings[action], next = { ...bindings, [action]: code };
  for (const other of keyActions) if (other.id !== action && bindings[other.id] === code && (other.group === target.group || other.group === 'general' || target.group === 'general')) next[other.id] = old;
  return next;
}

const storageKey = 'ow.keys.v1';
function read(): KeyBindings {
  const result: Record<string, string> = { ...defaultBindings };
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, unknown>;
    for (const { id } of keyActions) { const code = stored[id]; if (typeof code === 'string' && canBind(code)) result[id] = code; }
  } catch { /* sin almacenamiento: las de fábrica */ }
  return result as KeyBindings;
}

let current: KeyBindings | null = null;
const listeners = new Set<() => void>();
export const getBindings = () => current ??= read();
export function setBindings(next: KeyBindings) {
  current = next;
  try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* vale mientras la página esté abierta */ }
  for (const listener of listeners) listener();
}
export function subscribeBindings(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
