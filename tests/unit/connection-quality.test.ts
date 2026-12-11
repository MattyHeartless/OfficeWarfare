import { describe, expect, it } from 'vitest';
import { connectionQuality } from '../../apps/client/src/network/connection-quality';
describe('Medidor de conexión', () => {
  it('no muestra nada hasta tener un ping', () => { expect(connectionQuality([], 100, 0)).toBeNull(); });
  it('pasa de verde a amarillo y a rojo según los milisegundos', () => {
    expect(connectionQuality([40, 45, 50], 100, 0)).toEqual({ quality: 'good', pingMs: 45 });
    expect(connectionQuality([120, 125, 130], 100, 0)?.quality).toBe('fair');
    expect(connectionQuality([220, 230, 240], 100, 0)?.quality).toBe('bad');
  });
  it('ignora un pico suelto pero avisa si llega a tirones o se queda muda', () => {
    expect(connectionQuality([40, 42, 700, 41, 43], 100, 0)?.quality).toBe('good');
    expect(connectionQuality([40], 150, 0)?.quality).toBe('fair');
    expect(connectionQuality([40], 195, 0)?.quality).toBe('bad');
    expect(connectionQuality([40], 100, 800)?.quality).toBe('bad');
  });
});
