import { describe, expect, it } from 'vitest';
import { WaterSounds } from '../../apps/client/src/game/water-sounds';
import { airTicks } from '../../packages/simulation/src';
import { maps } from '../../packages/game-config/src/maps';

const water = maps.balneario.water!;
const at = (y: number, x = 5, extra = {}) => ({ position: { x, y, z: 1 }, crouched: false, air: airTicks(), health: 100, ...extra });
const names = (list: { sound: string }[]) => list.map(s => s.sound.replace(/_\d$/, ''));

describe('sonidos del agua', () => {
  it('salpica al caer, no al entrar caminando', () => {
    const sounds = new WaterSounds();
    sounds.update('a', at(0.1), water, 0);
    expect(names(sounds.update('a', at(-0.5), water, 0.1))).toContain('chapuzon');
    sounds.update('b', at(-0.25), water, 0);
    expect(names(sounds.update('b', at(-0.35), water, 0.1))).not.toContain('chapuzon');
  });

  it('nadando da una brazada cada metro y medio', () => {
    const sounds = new WaterSounds();
    const heard: string[] = [];
    for (let i = 0; i <= 50; i++) heard.push(...names(sounds.update('a', at(-1.5, 2 + i * 0.1), water, i / 30)));
    expect(heard).toEqual(['brazada', 'brazada', 'brazada']);
  });

  it('toma aire al salir sin pulmones y gorgotea al perder vida', () => {
    const sounds = new WaterSounds();
    sounds.update('a', at(-3, 5, { air: 0 }), water, 0);
    expect(names(sounds.update('a', at(-3, 5, { air: 0, health: 90 }), water, 0.1))).toEqual(['sin_aire']);
    sounds.update('b', at(-1.9, 5, { air: 20 }), water, 0);
    expect(names(sounds.update('b', at(-1.5, 5, { air: 24 }), water, 0.1))).toContain('respiro');
  });
});
