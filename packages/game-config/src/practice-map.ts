import type { BoxCollider } from './index';
export interface PracticeSolid extends BoxCollider { readonly surface: 'floor' | 'wall' | 'desk' | 'divider' | 'platform' | 'ceiling' }
const box = (id: string, x: number, y: number, z: number, w: number, h: number, d: number, surface: PracticeSolid['surface']): PracticeSolid => ({
  id, min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 }, surface
});
export const practiceMap = {
  id: 'corporate-floor-practice', name: 'Corporate Floor',
  spawn: { x: 0, y: 0, z: -11 }, spawnYaw: 0,
  spawns: [
    { x: 0, y: 0, z: -11 }, { x: 2, y: 0, z: -11 }, { x: -2, y: 0, z: -11 },
    { x: 0, y: 0, z: -8 }, { x: 2, y: 0, z: -8 }, { x: -2, y: 0, z: -8 },
    { x: 0, y: 0, z: -14 }, { x: 2, y: 0, z: -14 }
  ],
  solids: [
    box('floor', 0, -0.4, 0, 32, 0.4, 32, 'floor'),
    box('wall-west', -16, 0, 0, 0.4, 4.4, 32, 'wall'),
    box('wall-east', 16, 0, 0, 0.4, 4.4, 32, 'wall'),
    box('wall-north', 0, 0, 16, 32, 4.4, 0.4, 'wall'),
    box('wall-south', 0, 0, -16, 32, 4.4, 0.4, 'wall'),
    ...[-5, 2, 9].flatMap((z, row) => [-6, 6].flatMap((x, col) => [
      box(`desk-${row}-${col}`, x, 0, z, 3.6, 0.85, 1.6, 'desk'),
      box(`divider-${row}-${col}`, x, 0, z + 1, 4.2, 1.6, 0.18, 'divider')
    ])),
    box('reception', -7, 0, -12, 5.5, 1.15, 1.3, 'desk'),
    box('low-passage', 12, 1.3, -5, 3, 0.25, 4, 'ceiling'),
    box('passage-left', 10.4, 0, -5, 0.2, 1.55, 4, 'divider'),
    box('passage-right', 13.6, 0, -5, 0.2, 1.55, 4, 'divider'),
    box('jump-01', -12, 0, 0, 2.4, 0.45, 2.4, 'platform'),
    box('jump-02', -12, 0, 3.4, 2.4, 0.8, 2.4, 'platform'),
    box('jump-03', -12, 0, 6.8, 2.4, 1.1, 2.4, 'platform'),
    box('meeting-table', 0, 0, 12, 4.5, 0.85, 2, 'desk')
  ] satisfies PracticeSolid[]
} as const;
