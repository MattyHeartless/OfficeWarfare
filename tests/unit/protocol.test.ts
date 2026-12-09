import { describe, expect, it } from 'vitest';
import { guestSchema, inputSchema } from '@office/protocol';
const valid = { version: 3, type: 'input', sequence: 1, moveX: 0, moveZ: 1, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, fire: false, aim: false, reload: false, slot: 1, grenade: false };
describe('Contrato de entradas', () => {
  it('acepta intenciones válidas', () => { expect(inputSchema.safeParse(valid).success).toBe(true); });
  it.each([{ position: { x: 1, y: 2, z: 3 } }, { damage: 100 }, { ammo: 99 }, { health: 100 }, { score: 100 }, { version: 99 }, { sequence: -1 }, { sequence: 1.5 }, { moveX: 2 }, { yaw: Infinity }, { pitch: NaN }, { fire: 'true' }])('rechaza autoridad o valores inválidos: %j', (change) => { expect(inputSchema.safeParse({ ...valid, ...change }).success).toBe(false); });
  it('rechaza entradas incompletas', () => { expect(inputSchema.safeParse({ version: 3 }).success).toBe(false); });
  it('limpia espacios del nombre y acepta acentos', () => { expect(guestSchema.parse({ version: 3, name: '  Lucía  ' }).name).toBe('Lucía'); });
  it.each(['<script>', '', 'a'.repeat(21), 'Ana\nAdmin'])('rechaza nombre inválido: %j', (name) => { expect(guestSchema.safeParse({ version: 3, name }).success).toBe(false); });
});
