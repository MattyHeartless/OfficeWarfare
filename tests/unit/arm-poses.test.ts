import { describe, expect, it } from 'vitest';
import { armAnglesFor, armPoseFor, armPoseSpecs, armPoses } from '../../apps/client/src/game/arm-poses';

describe('poses de brazos de Corre por tu nómina', () => {
  it('a la misma persona siempre le toca la misma pose', () => {
    expect(armPoseFor('jugador-1')).toBe(armPoseFor('jugador-1'));
  });
  it('con muchos bots salen las cuatro poses y bien repartidas', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 400; i++) counts.set(armPoseFor(`bot-${i}`), (counts.get(armPoseFor(`bot-${i}`)) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual([...armPoses].sort());
    for (const total of counts.values()) expect(total).toBeGreaterThan(60);
  });
  it('cada pose tiene sus ángulos y solo la de Naruto inclina el torso', () => {
    for (const pose of armPoses) expect(armPoseSpecs[pose]).toBeDefined();
    expect(armPoseSpecs.naruto.lean).toBeGreaterThan(0);
    expect(armPoseSpecs.surrender.lean).toBe(0);
    expect(armPoseSpecs.surrender.wave).toBeGreaterThan(0);
  });
  it('en la pose del teléfono un brazo sostiene el celular quieto y el otro gesticula', () => {
    const phone = armPoseSpecs.phone;
    expect(phone.phone).toBe('ear');
    expect(phone.mainSide).toBe(-1);
    expect(armAnglesFor(phone, -1).wave).toBe(0);
    expect(armAnglesFor(phone, 1).wave).toBeGreaterThan(0);
    expect(armAnglesFor(phone, -1).grip).toBe(1);
  });
  it('al mirar el celular las dos manos hacen lo mismo y la cabeza mira hacia abajo', () => {
    const texting = armPoseSpecs.texting;
    expect(texting.phone).toBe('screen');
    expect(armAnglesFor(texting, 1)).toBe(armAnglesFor(texting, -1));
    expect(texting.head?.pitch).toBeGreaterThan(0.3);
  });
});
