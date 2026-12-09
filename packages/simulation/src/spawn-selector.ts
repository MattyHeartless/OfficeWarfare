import { movementConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import { spawnConfig } from '@office/game-config/maps';
import type { Vec3 } from '@office/shared';
import { canOccupy } from './collision';
import { seededRandom } from './prop-layout';

/** Elección reproducible en puntos del mapa. No genera coordenadas fuera del catálogo. */
export class SpawnSelector {
  private readonly random: () => number;
  private readonly uses = new Map<string, number>();
  private readonly floorUses = new Map<number, number>();
  constructor(seed: number) { this.random = seededRandom(seed); }
  pick(points: readonly Vec3[], solids: readonly BoxCollider[], occupied: readonly Vec3[], previous?: Vec3): Vec3 | undefined {
    const floors = [...new Set(points.map(p => p.y))];
    const floorOf = (p: Vec3) => floors.reduce((best, y) => Math.abs(y - p.y) < Math.abs(best - p.y) ? y : best, floors[0] ?? 0);
    const pointKey = (p: Vec3) => `${p.x},${p.y},${p.z}`;
    let candidates = points.filter(p => canOccupy(p, movementConfig.standingHeight, solids)).map(point => ({ point,
      distance: occupied.reduce((nearest, p) => Math.min(nearest, Math.hypot(p.x - point.x, p.y - point.y, p.z - point.z)), Infinity),
      crowded: occupied.filter(p => floorOf(p) === point.y).length
    }));
    if (!candidates.length) return undefined;
    const distant = candidates.filter(p => p.distance >= spawnConfig.preferredDistance);
    if (distant.length) candidates = distant;
    else { const furthest = Math.max(...candidates.map(p => p.distance)); candidates = candidates.filter(p => p.distance >= furthest - 0.001); }
    const fewest = Math.min(...candidates.map(p => p.crowded)); candidates = candidates.filter(p => p.crowded === fewest);
    if (previous) {
      const otherFloors = candidates.filter(p => Math.abs(p.point.y - previous.y) > spawnConfig.floorTolerance);
      if (otherFloors.length) candidates = otherFloors;
      const otherPoints = candidates.filter(p => pointKey(p.point) !== pointKey(previous));
      if (otherPoints.length) candidates = otherPoints;
    }
    const leastFloorUse = Math.min(...candidates.map(p => this.floorUses.get(p.point.y) ?? 0));
    candidates = candidates.filter(p => (this.floorUses.get(p.point.y) ?? 0) === leastFloorUse);
    const leastUse = Math.min(...candidates.map(p => this.uses.get(pointKey(p.point)) ?? 0));
    candidates = candidates.filter(p => (this.uses.get(pointKey(p.point)) ?? 0) === leastUse);
    const point = candidates[Math.floor(this.random() * candidates.length)]!.point;
    this.uses.set(pointKey(point), (this.uses.get(pointKey(point)) ?? 0) + 1);
    this.floorUses.set(point.y, (this.floorUses.get(point.y) ?? 0) + 1);
    return { ...point };
  }
}
