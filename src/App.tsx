import React, { useEffect, useRef, useState } from 'react';
import { TacticalSidebar } from './components/TacticalSidebar';
import { MAP_COLS, MAP_ROWS, TILE_SIZE } from './data/maps/lembahKlang';
import { GameEngine, UNIT_CONFIGS } from './engine/GameEngine';
import { WorldRenderer } from './renderers/WorldRenderer';
import { HudSnapshot } from './types/rts';

const COALITION_UNITS = UNIT_CONFIGS.filter((u) => u.faction === 'COALITION');
const SIMULATION_STEP_SEC = 1 / 60;
const MAX_FRAME_DELTA_SEC = 0.25;

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rendererRef = useRef<WorldRenderer>(new WorldRenderer());
  const dragRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  if (!engineRef.current) {
    engineRef.current = new GameEngine();
  }

  const [hud, setHud] = useState<HudSnapshot>(() => engineRef.current!.getHudSnapshot());

  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudTimer = 0;

    const loop = (now: number) => {
      const frameDelta = Math.max(0, Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA_SEC));
      lastTime = now;
      accumulator = Math.min(accumulator + frameDelta, MAX_FRAME_DELTA_SEC);

      const engine = engineRef.current!;
      while (accumulator >= SIMULATION_STEP_SEC) {
        engine.update(SIMULATION_STEP_SEC);
        accumulator -= SIMULATION_STEP_SEC;
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        rendererRef.current.render(ctx, engine, dragRef.current);
      }

      const miniCtx = minimapRef.current?.getContext('2d');
      if (miniCtx) {
        rendererRef.current.renderMinimap(miniCtx, engine);
      }

      hudTimer += frameDelta;
      if (hudTimer >= 0.1) {
        hudTimer %= 0.1;
        setHud(engine.getHudSnapshot());
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  const toWorldCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = (MAP_COLS * TILE_SIZE) / rect.width;
    const scaleY = (MAP_ROWS * TILE_SIZE) / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = toWorldCoords(e);
    if (e.button === 0) {
      dragRef.current = { x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
    } else if (e.button === 2) {
      engineRef.current?.issueRightClickOrder(pos.x, pos.y);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const pos = toWorldCoords(e);
    dragRef.current.x2 = pos.x;
    dragRef.current.y2 = pos.y;
  };

  const handleMouseUp = () => {
    if (!dragRef.current) return;
    const { x1, y1, x2, y2 } = dragRef.current;
    engineRef.current?.selectInBox(x1, y1, x2, y2);
    dragRef.current = null;
  };

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-950 overflow-hidden font-mono">
      {/* Top Tactical Command Bar */}
      <header className="h-9 px-3 bg-slate-900 border-b border-slate-700 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3">
          <span className="font-bold text-amber-400 tracking-wider">OPERATION: NUSANTARA</span>
          <span className="text-slate-400">|</span>
          <span className="text-emerald-400">{hud.statusMessage}</span>
        </div>
        <div className="text-slate-400">
          Selected: <strong className="text-white">{hud.selectedCount}</strong> · Syndicate Units:{' '}
          <strong className="text-red-400">{hud.enemyCount}</strong>
        </div>
      </header>

      {/* Main Battlefield + Right RA2 Sidebar */}
      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 flex items-center justify-center bg-black p-2 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={MAP_COLS * TILE_SIZE}
            height={MAP_ROWS * TILE_SIZE}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onContextMenu={(e) => e.preventDefault()}
            className="max-w-full max-h-full border border-slate-700 cursor-crosshair shadow-2xl"
          />
        </main>

        <TacticalSidebar
          credits={hud.credits}
          powerProduced={hud.powerProduced}
          powerConsumed={hud.powerConsumed}
          availableUnits={COALITION_UNITS}
          buildQueue={hud.buildQueue}
          monsoonCooldown={hud.monsoonCooldown}
          onQueueUnit={(id) => engineRef.current?.queueUnit(id)}
          onTriggerMonsoon={() => engineRef.current?.triggerMonsoonSuperweapon()}
          minimapRef={minimapRef}
        />
      </div>
    </div>
  );
}
