import { expect, it } from 'vitest';
import { canBind, conflicts, defaultBindings, rebind } from '../../apps/client/src/game/key-bindings';

it('las teclas de fábrica no chocan, aunque R sirva para recargar y para girar el objeto', () => {
  expect(conflicts(defaultBindings).size).toBe(0);
  expect(defaultBindings.reload).toBe(defaultBindings.turnRight);
});
it('al usar una tecla ocupada se intercambian', () => {
  const next = rebind(defaultBindings, 'reload', 'KeyG');
  expect(next.reload).toBe('KeyG'); expect(next.grenade).toBe('KeyR');
  expect(next.turnRight).toBe('KeyR');
});
it('no deja asignar teclas del navegador', () => {
  for (const code of ['Escape', 'F5', 'ControlLeft', 'MetaRight', 'AltLeft']) expect(canBind(code)).toBe(false);
  for (const code of ['KeyJ', 'Mouse1', 'Space']) expect(canBind(code)).toBe(true);
});
