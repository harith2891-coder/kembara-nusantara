import { MAP_COLS, MAP_ROWS, TILE_SIZE } from '../data/maps/lembahKlang';
import { GameEngine, UNIT_CONFIGS } from '../engine/GameEngine';
import { TerrainType } from '../types/rts';

const CONFIG_BY_ID = new Map(UNIT_CONFIGS.map((u) => [u.id, u]));

const TERRAIN_COLORS: Record<TerrainType, string> = {
  GRASS_KAMPUNG: '#14532d',
  ASPHALT_HIGHWAY: '#334155',
  BRIDGE: '#64748b',
  PALM_PLANTATION: '#064e3b',
  KLANG_RIVER: '#0284c7',
  TIN_ORE: '#ca8a04',
  GAHARU_GEM: '#06b6d4',
};

export class WorldRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    dragBox: { x1: number; y1: number; x2: number; y2: number } | null
  ): void {
    const width = MAP_COLS * TILE_SIZE;
    const height = MAP_ROWS * TILE_SIZE;
    ctx.clearRect(0, 0, width, height);

    // 1. Render Terrain Tiles
    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        const t = engine.terrain[y][x];
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        ctx.fillStyle = TERRAIN_COLORS[t];
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

        if (t === 'ASPHALT_HIGHWAY') {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
          ctx.fillRect(px + 10, py + TILE_SIZE / 2 - 1, 12, 2);
        } else if (t === 'PALM_PLANTATION') {
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(px + 16, py + 16, 9, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === 'TIN_ORE' || t === 'GAHARU_GEM') {
          ctx.fillStyle = t === 'GAHARU_GEM' ? '#67e8f9' : '#fde047';
          ctx.beginPath();
          ctx.arc(px + 12, py + 14, 5, 0, Math.PI * 2);
          ctx.arc(px + 21, py + 19, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2. Render Buildings
    for (const b of engine.buildings) {
      const px = b.gx * TILE_SIZE;
      const py = b.gy * TILE_SIZE;
      const pw = b.gw * TILE_SIZE;
      const ph = b.gh * TILE_SIZE;

      ctx.fillStyle = b.faction === 'COALITION' ? '#1d4ed8' : '#b91c1c';
      ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
      ctx.strokeStyle = b.faction === 'COALITION' ? '#93c5fd' : '#fca5a5';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(b.name, px + pw / 2, py + ph / 2 + 3);
    }

    // 3. Render Units
    for (const u of engine.units) {
      const cfg = CONFIG_BY_ID.get(u.configId);
      if (!cfg) continue;
      const selected = engine.selectedUids.has(u.uid);

      if (selected) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(u.x, u.y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(u.x, u.y);
      ctx.rotate(u.heading);

      if (cfg.silhouette === 'WAU_AIRSHIP') {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(-12, -16);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-12, 16);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.stroke();
      } else {
        ctx.fillStyle = u.faction === 'COALITION' ? '#2563eb' : '#dc2626';
        ctx.fillRect(-11, -8, 22, 16);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-4, -4, 14, 8);
      }
      ctx.restore();

      // Health bar
      const hpRatio = cfg.maxHp > 0 && Number.isFinite(u.hp)
        ? Math.max(0, Math.min(1, u.hp / cfg.maxHp))
        : 0;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(u.x - 12, u.y - 16, 24, 3);
      ctx.fillStyle = hpRatio > 0.5 ? '#22c55e' : '#ef4444';
      ctx.fillRect(u.x - 12, u.y - 16, 24 * hpRatio, 3);
    }

    // 4. Render Weapon Beams & Lightning FX
    for (const beam of engine.beams) {
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.stroke();
    }

    // 5. Monsoon Weather Flash Overlay
    if (engine.monsoonFlash > 0) {
      ctx.fillStyle = `rgba(56, 189, 248, ${engine.monsoonFlash * 0.28})`;
      ctx.fillRect(0, 0, width, height);
    }

    // 6. Drag-Box Selection Rectangle
    if (dragBox) {
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.5;
      ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
      const rx = Math.min(dragBox.x1, dragBox.x2);
      const ry = Math.min(dragBox.y1, dragBox.y2);
      const rw = Math.abs(dragBox.x2 - dragBox.x1);
      const rh = Math.abs(dragBox.y2 - dragBox.y1);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    }
  }

  public renderMinimap(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const mw = ctx.canvas.width;
    const mh = ctx.canvas.height;
    const sx = mw / (MAP_COLS * TILE_SIZE);
    const sy = mh / (MAP_ROWS * TILE_SIZE);

    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, mw, mh);

    // Klang River on minimap
    ctx.fillStyle = '#0284c7';
    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        if (engine.terrain[y][x] === 'KLANG_RIVER') {
          ctx.fillRect(x * TILE_SIZE * sx, y * TILE_SIZE * sy, TILE_SIZE * sx + 1, TILE_SIZE * sy + 1);
        }
      }
    }

    for (const u of engine.units) {
      ctx.fillStyle = u.faction === 'COALITION' ? '#60a5fa' : '#f87171';
      ctx.fillRect(u.x * sx - 2, u.y * sy - 2, 4, 4);
    }
  }
}
