import { useSyncExternalStore } from 'react';
import { getBindings, keyLabel, subscribeBindings } from '../game/key-bindings';
import type { KeyAction } from '../game/key-bindings';

/** Las teclas elegidas; la pantalla se actualiza al cambiarlas. */
export function useBindings() { return useSyncExternalStore(subscribeBindings, getBindings); }

/** Para escribir una tecla en un aviso: `key('reload')` → «R». */
export function useKeyNames() { const bindings = useBindings(); return (action: KeyAction) => keyLabel(bindings[action]); }
