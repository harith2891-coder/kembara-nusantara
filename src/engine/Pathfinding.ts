import { MovementDomain, TerrainType } from '../types/rts';

export interface GridNode {
  gx: number;
  gy: number;
  g: number;
  h: number;
  f: number;
  parent: GridNode | null;
}

export const TERRAIN_SPEED_MULTIPLIER: Record<TerrainType, number> = {
  ASPHALT_HIGHWAY: 1.35,
  BRIDGE: 1.15,
  GRASS_KAMPUNG: 1.0,
  TIN_ORE: 0.95,
  GAHARU_GEM: 0.95,
  PALM_PLANTATION: 0.8,
  KLANG_RIVER: 0.0,
};

const TERRAIN_COST: Record<TerrainType, number> = {
  ASPHALT_HIGHWAY: 0.72,
  BRIDGE: 0.85,
  GRASS_KAMPUNG: 1.0,
  TIN_ORE: 1.05,
  GAHARU_GEM: 1.05,
  PALM_PLANTATION: 1.25,
  KLANG_RIVER: Infinity,
};

/** Small binary min-heap. A* can push improved entries instead of scanning its open list. */
class NodeMinHeap {
  private readonly items: GridNode[] = [];

  public get size(): number {
    return this.items.length;
  }

  private hasHigherPriority(a: GridNode, b: GridNode): boolean {
    if (a.f !== b.f) return a.f < b.f;
    if (a.h !== b.h) return a.h < b.h;
    return a.g < b.g;
  }

  public push(node: GridNode): void {
    this.items.push(node);
    let index = this.items.length - 1;

    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      const parent = this.items[parentIndex];
      const current = this.items[index];
      if (!this.hasHigherPriority(current, parent)) break;
      this.items[parentIndex] = current;
      this.items[index] = parent;
      index = parentIndex;
    }
  }

  public pop(): GridNode | undefined {
    if (this.items.length === 0) return undefined;
    const first = this.items[0];
    const last = this.items.pop()!;

    if (this.items.length > 0) {
      this.items[0] = last;
      let index = 0;

      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;

        if (left < this.items.length && this.hasHigherPriority(this.items[left], this.items[smallest])) {
          smallest = left;
        }
        if (right < this.items.length && this.hasHigherPriority(this.items[right], this.items[smallest])) {
          smallest = right;
        }
        if (smallest === index) break;

        const current = this.items[index];
        this.items[index] = this.items[smallest];
        this.items[smallest] = current;
        index = smallest;
      }
    }

    return first;
  }
}

export class MultiTerrainPathfinder {
  constructor(
    private width: number,
    private height: number,
    private terrainGrid: TerrainType[][],
    private occupiedGrid: boolean[][]
  ) {}

  public isWalkable(gx: number, gy: number, domain: MovementDomain): boolean {
    if (!Number.isInteger(gx) || !Number.isInteger(gy)) return false;
    if (gx < 0 || gy < 0 || gx >= this.width || gy >= this.height) return false;
    if (domain === 'AIR') return true;
    if (this.occupiedGrid[gy]?.[gx]) return false;

    const terrain = this.terrainGrid[gy]?.[gx];
    if (!terrain) return false;
    if (terrain === 'KLANG_RIVER') return domain === 'AMPHIBIOUS';
    return true;
  }

  private getStepCost(gx: number, gy: number, domain: MovementDomain, isDiagonal: boolean): number {
    const base = isDiagonal ? Math.SQRT2 : 1.0;
    if (domain === 'AIR') return base;
    const terrain = this.terrainGrid[gy][gx];
    const multiplier = terrain === 'KLANG_RIVER' && domain === 'AMPHIBIOUS'
      ? 1.15
      : TERRAIN_COST[terrain];
    return base * multiplier;
  }

  /** Octile distance scaled by the cheapest possible terrain cost, keeping A* admissible. */
  private heuristic(ax: number, ay: number, bx: number, by: number, domain: MovementDomain): number {
    const dx = Math.abs(ax - bx);
    const dy = Math.abs(ay - by);
    const octile = dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
    return octile * (domain === 'AIR' ? 1 : 0.72);
  }

  public findPath(
    start: { gx: number; gy: number },
    requestedGoal: { gx: number; gy: number },
    domain: MovementDomain
  ): { gx: number; gy: number }[] {
    if (!this.isWalkable(start.gx, start.gy, domain)) return [];

    let goal = requestedGoal;
    if (!this.isWalkable(goal.gx, goal.gy, domain)) {
      const nearest = this.findNearestWalkableTile(goal.gx, goal.gy, domain);
      if (!nearest) return [];
      goal = nearest;
    }

    if (start.gx === goal.gx && start.gy === goal.gy) return [];

    const open = new NodeMinHeap();
    const bestCost = new Map<number, number>();
    const cellKey = (gx: number, gy: number) => gy * this.width + gx;

    const startNode: GridNode = {
      gx: start.gx,
      gy: start.gy,
      g: 0,
      h: this.heuristic(start.gx, start.gy, goal.gx, goal.gy, domain),
      f: 0,
      parent: null,
    };
    startNode.f = startNode.h;
    open.push(startNode);
    bestCost.set(cellKey(start.gx, start.gy), 0);

    const DIRS: ReadonlyArray<readonly [number, number]> = [
      [0, -1], [1, 0], [0, 1], [-1, 0],
      [1, -1], [1, 1], [-1, 1], [-1, -1],
    ];

    while (open.size > 0) {
      const current = open.pop();
      if (!current) break;

      const currentKey = cellKey(current.gx, current.gy);
      const recordedCost = bestCost.get(currentKey);
      // Ignore stale heap entries that were superseded by a cheaper route.
      if (recordedCost === undefined || current.g > recordedCost + 1e-9) continue;

      if (current.gx === goal.gx && current.gy === goal.gy) {
        const reversedPath: { gx: number; gy: number }[] = [];
        let node: GridNode | null = current;
        while (node && node.parent) {
          reversedPath.push({ gx: node.gx, gy: node.gy });
          node = node.parent;
        }
        return reversedPath.reverse();
      }

      for (const [dx, dy] of DIRS) {
        const nx = current.gx + dx;
        const ny = current.gy + dy;
        if (!this.isWalkable(nx, ny, domain)) continue;

        const isDiagonal = dx !== 0 && dy !== 0;
        if (isDiagonal && (
          !this.isWalkable(current.gx + dx, current.gy, domain) ||
          !this.isWalkable(current.gx, current.gy + dy, domain)
        )) {
          continue;
        }

        const tentativeG = current.g + this.getStepCost(nx, ny, domain, isDiagonal);
        const nextKey = cellKey(nx, ny);
        const previousBest = bestCost.get(nextKey);
        if (previousBest !== undefined && tentativeG >= previousBest - 1e-9) continue;

        bestCost.set(nextKey, tentativeG);
        const h = this.heuristic(nx, ny, goal.gx, goal.gy, domain);
        open.push({
          gx: nx,
          gy: ny,
          g: tentativeG,
          h,
          f: tentativeG + h,
          parent: current,
        });
      }
    }

    return [];
  }

  private findNearestWalkableTile(
    gx: number,
    gy: number,
    domain: MovementDomain
  ): { gx: number; gy: number } | null {
    for (let radius = 1; radius <= 6; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          if (this.isWalkable(gx + dx, gy + dy, domain)) {
            return { gx: gx + dx, gy: gy + dy };
          }
        }
      }
    }
    return null;
  }

  public static getSquadFormationTargets(
    center: { gx: number; gy: number },
    unitCount: number
  ): { gx: number; gy: number }[] {
    const count = Number.isFinite(unitCount) ? Math.max(0, Math.floor(unitCount)) : 0;
    if (count === 0) return [];
    if (count === 1) return [center];

    const targets: { gx: number; gy: number }[] = [center];
    let ring = 1;
    while (targets.length < count) {
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          targets.push({ gx: center.gx + dx, gy: center.gy + dy });
          if (targets.length === count) return targets;
        }
      }
      ring++;
    }
    return targets;
  }
}
