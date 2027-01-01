import unitsData from '../data/units.json';
import { createLembahKlangMap, MAP_COLS, MAP_ROWS, TILE_SIZE } from '../data/maps/lembahKlang';
import {
  BeamEffect,
  BuildingEntity,
  FactionId,
  HudSnapshot,
  TerrainType,
  UnitConfig,
  UnitEntity,
} from '../types/rts';
import { MultiTerrainPathfinder, TERRAIN_SPEED_MULTIPLIER } from './Pathfinding';

export const UNIT_CONFIGS: UnitConfig[] = unitsData as UnitConfig[];
const CONFIG_MAP = new Map<string, UnitConfig>(UNIT_CONFIGS.map((u) => [u.id, u]));

export class GameEngine {
  public terrain: TerrainType[][];
  public occupied: boolean[][];
  public buildings: BuildingEntity[];
  public units: UnitEntity[] = [];
  public beams: BeamEffect[] = [];
  public selectedUids = new Set<string>();
  public monsoonFlash = 0;

  private pathfinder: MultiTerrainPathfinder;
  private credits = 2600;
  private powerProduced = 150;
  private powerConsumed = 90;
  private buildQueue: { unitId: string; elapsed: number; total: number } | null = null;
  private monsoonCooldown = 12;
  private aiWaveTimer = 18;
  private statusMessage = 'Unit ready. Mine Bijih Timah & secure PLUS Highway bridges!';
  private uidCounter = 1;

  constructor() {
    const map = createLembahKlangMap();
    this.terrain = map.terrain;
    this.occupied = map.occupied;
    this.buildings = map.buildings;
    this.pathfinder = new MultiTerrainPathfinder(MAP_COLS, MAP_ROWS, this.terrain, this.occupied);
    this.spawnInitialForces();
  }

  private spawnInitialForces(): void {
    // Player Coalition starting squad
    this.spawnUnit('lori_harvester', 'COALITION', 6, 16);
    this.spawnUnit('pendekar_mbt', 'COALITION', 10, 7);
    this.spawnUnit('satria_buggy', 'COALITION', 10, 9);
    this.spawnUnit('penang_prism', 'COALITION', 9, 8);

    // Enemy Syndicate garrison across the Klang River
    this.spawnUnit('gajah_heavy', 'SYNDICATE', 27, 7);
    this.spawnUnit('gajah_heavy', 'SYNDICATE', 28, 21);
    this.spawnUnit('wau_airship', 'SYNDICATE', 35, 14);
  }

  public spawnUnit(configId: string, faction: FactionId, gx: number, gy: number): UnitEntity | null {
    const cfg = CONFIG_MAP.get(configId);
    if (!cfg) return null;
    if (!Number.isInteger(gx) || !Number.isInteger(gy)) return null;
    if (gx < 0 || gy < 0 || gx >= MAP_COLS || gy >= MAP_ROWS) return null;
    const unit: UnitEntity = {
      uid: `u_${this.uidCounter++}`,
      configId,
      faction,
      x: (gx + 0.5) * TILE_SIZE,
      y: (gy + 0.5) * TILE_SIZE,
      heading: faction === 'COALITION' ? 0 : Math.PI,
      hp: cfg.maxHp,
      path: [],
      targetUid: null,
      cooldown: 0,
      cargo: 0,
      state: 'IDLE',
    };
    this.units.push(unit);
    return unit;
  }

  public queueUnit(unitId: string): void {
    const cfg = CONFIG_MAP.get(unitId);
    if (!cfg || cfg.faction !== 'COALITION') return;
    if (this.buildQueue) {
      this.statusMessage = 'Factory busy — unit currently under construction.';
      return;
    }
    if (this.credits < cfg.cost) {
      this.statusMessage = 'Insufficient funds! Harvest more Bijih Timah.';
      return;
    }
    this.credits -= cfg.cost;
    this.buildQueue = { unitId, elapsed: 0, total: cfg.buildTimeSec };
    this.statusMessage = `Training ${cfg.name}...`;
  }

  public triggerMonsoonSuperweapon(): void {
    if (this.monsoonCooldown > 0) return;
    const enemies = this.units.filter((u) => u.faction === 'SYNDICATE');
    if (enemies.length === 0) return;

    this.monsoonCooldown = 30;
    this.monsoonFlash = 1.0;
    this.statusMessage = 'KAWALAN MONSUN ACTIVATED! Lightning strikes Syndicate armor!';

    // Strike up to 3 enemy units near the lead enemy
    const epicenter = enemies[0];
    for (const enemy of enemies) {
      const dist = Math.hypot(enemy.x - epicenter.x, enemy.y - epicenter.y);
      if (dist <= TILE_SIZE * 7) {
        enemy.hp -= 280;
        this.beams.push({
          x1: enemy.x + (Math.random() - 0.5) * 40,
          y1: enemy.y - 220,
          x2: enemy.x,
          y2: enemy.y,
          color: '#38bdf8',
          ttl: 0.45,
        });
      }
    }
  }

  public selectInBox(x1: number, y1: number, x2: number, y2: number): void {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    this.selectedUids.clear();
    const isClick = maxX - minX < 6 && maxY - minY < 6;

    for (const u of this.units) {
      if (u.faction !== 'COALITION') continue;
      if (isClick) {
        if (Math.hypot(u.x - x1, u.y - y1) <= 18) {
          this.selectedUids.add(u.uid);
          break;
        }
      } else if (u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY) {
        this.selectedUids.add(u.uid);
      }
    }
  }

  public issueRightClickOrder(worldX: number, worldY: number): void {
    const selected = this.units.filter((u) => this.selectedUids.has(u.uid));
    if (selected.length === 0) return;

    // Check if right-clicked an enemy unit
    const clickedEnemy = this.units.find(
      (u) => u.faction === 'SYNDICATE' && Math.hypot(u.x - worldX, u.y - worldY) <= 22
    );

    const centerGx = Math.max(0, Math.min(MAP_COLS - 1, Math.floor(worldX / TILE_SIZE)));
    const centerGy = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(worldY / TILE_SIZE)));
    const targets = MultiTerrainPathfinder.getSquadFormationTargets(
      { gx: centerGx, gy: centerGy },
      selected.length
    );

    selected.forEach((unit, idx) => {
      const cfg = CONFIG_MAP.get(unit.configId);
      if (!cfg) {
        unit.targetUid = null;
        unit.path = [];
        unit.state = 'IDLE';
        return;
      }
      const startGx = Math.floor(unit.x / TILE_SIZE);
      const startGy = Math.floor(unit.y / TILE_SIZE);
      const dest = targets[idx] || targets[0];

      if (clickedEnemy && cfg.attackRange > 0) {
        unit.targetUid = clickedEnemy.uid;
        unit.state = 'ATTACKING';
      } else {
        unit.targetUid = null;
        unit.state = 'MOVING';
      }
      unit.path = this.pathfinder.findPath({ gx: startGx, gy: startGy }, dest, cfg.domain);
    });
  }

  public update(dt: number): void {
    // A capped finite delta protects the simulation from invalid callers and long frame stalls.
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.25)) : 0;

    if (this.monsoonCooldown > 0) this.monsoonCooldown = Math.max(0, this.monsoonCooldown - safeDt);
    if (this.monsoonFlash > 0) this.monsoonFlash = Math.max(0, this.monsoonFlash - safeDt * 2.2);

    // 1. Update Production Queue
    if (this.buildQueue) {
      const powerFactor = this.powerConsumed > this.powerProduced ? 0.5 : 1.0;
      this.buildQueue.elapsed += safeDt * powerFactor;
      if (this.buildQueue.elapsed >= this.buildQueue.total) {
        const completedUnitId = this.buildQueue.unitId;
        const spawned = this.spawnUnit(completedUnitId, 'COALITION', 11, 5);
        this.statusMessage = `${CONFIG_MAP.get(completedUnitId)?.name ?? 'Unit'} deployed!`;
        if (spawned) {
          spawned.path = this.pathfinder.findPath({ gx: 11, gy: 5 }, { gx: 13, gy: 7 }, 'GROUND');
        }
        this.buildQueue = null;
      }
    }

    // 2. Syndicate AI Skirmish Reinforcements
    this.aiWaveTimer -= safeDt;
    if (this.aiWaveTimer <= 0) {
      this.aiWaveTimer = 24;
      const aiTank = this.spawnUnit('gajah_heavy', 'SYNDICATE', 32, 23);
      if (aiTank) {
        aiTank.path = this.pathfinder.findPath({ gx: 32, gy: 23 }, { gx: 10, gy: 8 }, 'GROUND');
        this.statusMessage = 'Warning: Syndicate Gajah Tank advancing on PLUS Highway!';
      }
    }

    // 3. Update units with known configs; discard invalid runtime references safely.
    const configuredUnits: UnitEntity[] = [];
    for (const unit of this.units) {
      const cfg = CONFIG_MAP.get(unit.configId);
      if (!cfg) {
        this.selectedUids.delete(unit.uid);
        continue;
      }
      configuredUnits.push(unit);
      if (!Number.isFinite(unit.hp) || unit.hp <= 0) continue;
      if (!Number.isFinite(unit.cooldown)) unit.cooldown = 0;
      if (unit.cooldown > 0) unit.cooldown = Math.max(0, unit.cooldown - safeDt);

      if (cfg.isHarvester) {
        this.updateHarvester(unit, cfg, safeDt);
      } else {
        this.updateCombatUnit(unit, cfg, safeDt);
      }
    }

    // 4. Clean up destroyed units & expired beam FX
    this.units = configuredUnits.filter((unit) => {
      if (!Number.isFinite(unit.hp) || unit.hp <= 0) {
        this.selectedUids.delete(unit.uid);
        return false;
      }
      return true;
    });
    this.beams = this.beams.filter((beam) => {
      beam.ttl -= safeDt;
      return beam.ttl > 0;
    });
  }

  private updateHarvester(unit: UnitEntity, cfg: UnitConfig, dt: number): void {
    const gx = Math.floor(unit.x / TILE_SIZE);
    const gy = Math.floor(unit.y / TILE_SIZE);
    const cap = cfg.cargoCapacity || 500;

    if (unit.cargo >= cap) {
      // Return to Kilang Bijih Timah (gx: 6, gy: 17)
      if (Math.hypot(gx - 6, gy - 17) <= 2) {
        this.credits += unit.cargo;
        unit.cargo = 0;
        unit.path = this.pathfinder.findPath({ gx, gy }, { gx: 4, gy: 14 }, 'GROUND');
      } else if (unit.path.length === 0) {
        unit.path = this.pathfinder.findPath({ gx, gy }, { gx: 6, gy: 17 }, 'GROUND');
      }
    } else {
      const tile = this.terrain[gy]?.[gx];
      if (tile === 'TIN_ORE' || tile === 'GAHARU_GEM') {
        const yieldRate = tile === 'GAHARU_GEM' ? 140 : 85;
        unit.cargo = Math.min(cap, unit.cargo + yieldRate * dt);
      } else if (unit.path.length === 0) {
        unit.path = this.pathfinder.findPath({ gx, gy }, { gx: 4, gy: 14 }, 'GROUND');
      }
    }

    this.followPath(unit, cfg, dt);
  }

  private updateCombatUnit(unit: UnitEntity, cfg: UnitConfig, dt: number): void {
    // Acquire nearest enemy within sightRange
    let target = unit.targetUid ? this.units.find((u) => u.uid === unit.targetUid) || null : null;
    if (target && (target.faction === unit.faction || target.hp <= 0)) target = null;
    if (!target) {
      unit.targetUid = null;
      let bestDist = cfg.sightRange * TILE_SIZE;
      for (const other of this.units) {
        if (other.faction === unit.faction || other.hp <= 0) continue;
        const d = Math.hypot(other.x - unit.x, other.y - unit.y);
        if (d < bestDist) {
          bestDist = d;
          target = other;
        }
      }
      if (target) unit.targetUid = target.uid;
    }

    if (target) {
      const dist = Math.hypot(target.x - unit.x, target.y - unit.y);
      if (dist <= cfg.attackRange * TILE_SIZE) {
        unit.heading = Math.atan2(target.y - unit.y, target.x - unit.x);
        if (unit.cooldown <= 0) {
          unit.cooldown = cfg.fireRateSec;
          target.hp -= cfg.damage;
          this.beams.push({
            x1: unit.x,
            y1: unit.y,
            x2: target.x,
            y2: target.y,
            color:
              cfg.weaponType === 'PRISM_BEAM'
                ? '#38bdf8'
                : unit.faction === 'COALITION'
                ? '#facc15'
                : '#f97316',
            ttl: cfg.weaponType === 'PRISM_BEAM' ? 0.25 : 0.12,
          });
        }
        return;
      } else if (unit.path.length === 0) {
        unit.path = this.pathfinder.findPath(
          { gx: Math.floor(unit.x / TILE_SIZE), gy: Math.floor(unit.y / TILE_SIZE) },
          { gx: Math.floor(target.x / TILE_SIZE), gy: Math.floor(target.y / TILE_SIZE) },
          cfg.domain
        );
      }
    }

    this.followPath(unit, cfg, dt);
  }

  private followPath(unit: UnitEntity, cfg: UnitConfig, dt: number): void {
    if (unit.path.length === 0) return;
    const next = unit.path[0];
    const tx = (next.gx + 0.5) * TILE_SIZE;
    const ty = (next.gy + 0.5) * TILE_SIZE;
    const dx = tx - unit.x;
    const dy = ty - unit.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
      unit.path.shift();
      return;
    }

    const gx = Math.floor(unit.x / TILE_SIZE);
    const gy = Math.floor(unit.y / TILE_SIZE);
    const terrain = this.terrain[gy]?.[gx] || 'GRASS_KAMPUNG';
    const mult = cfg.domain === 'AIR' ? 1.0 : TERRAIN_SPEED_MULTIPLIER[terrain] || 1.0;

    unit.heading = Math.atan2(dy, dx);
    const step = Math.min(dist, cfg.speed * mult * dt);
    unit.x += (dx / dist) * step;
    unit.y += (dy / dist) * step;
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      credits: this.credits,
      powerProduced: this.powerProduced,
      powerConsumed: this.powerConsumed,
      buildQueue: this.buildQueue
        ? { unitId: this.buildQueue.unitId, progress: this.buildQueue.elapsed / this.buildQueue.total }
        : null,
      selectedCount: this.selectedUids.size,
      enemyCount: this.units.filter((u) => u.faction === 'SYNDICATE').length,
      monsoonCooldown: Math.ceil(this.monsoonCooldown),
      statusMessage: this.statusMessage,
    };
  }
}
