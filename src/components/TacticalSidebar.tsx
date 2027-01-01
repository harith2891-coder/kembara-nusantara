import React from 'react';
import { UnitConfig } from '../types/rts';
import { getUnitCameoDataUrl } from '../renderers/CameoRenderer';

interface TacticalSidebarProps {
  credits: number;
  powerProduced: number;
  powerConsumed: number;
  availableUnits: UnitConfig[];
  buildQueue: { unitId: string; progress: number } | null;
  monsoonCooldown: number;
  onQueueUnit: (unitId: string) => void;
  onTriggerMonsoon: () => void;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
}

export const TacticalSidebar: React.FC<TacticalSidebarProps> = ({
  credits,
  powerProduced,
  powerConsumed,
  availableUnits,
  buildQueue,
  monsoonCooldown,
  onQueueUnit,
  onTriggerMonsoon,
  minimapRef,
}) => {
  const isLowPower = powerConsumed > powerProduced;
  const powerRatio = Math.min(100, Math.round((powerProduced / Math.max(1, powerConsumed)) * 100));

  return (
    <aside className="w-64 h-full bg-slate-900 border-l-2 border-slate-700 flex flex-col select-none text-slate-100 font-mono">
      <div className="p-2.5 bg-slate-950 border-b border-slate-700 flex items-center justify-between">
        <span className="text-xs text-slate-400">CREDITS (RM)</span>
        <span className="text-lg font-bold text-amber-400 tracking-wider">
          RM {Math.floor(credits).toLocaleString()}
        </span>
      </div>

      <div className="p-2 bg-slate-950 border-b border-slate-700 flex justify-center">
        <canvas
          ref={minimapRef}
          width={224}
          height={150}
          className="border border-slate-600 bg-emerald-950 rounded-sm"
        />
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-5 bg-slate-950 border-r border-slate-700 p-1 flex flex-col justify-end">
          <div
            className={`w-full transition-all duration-300 ${
              isLowPower ? 'bg-red-500 animate-pulse' : 'bg-emerald-400'
            }`}
            style={{ height: `${powerRatio}%` }}
            title={`Power: ${powerProduced}MW / ${powerConsumed}MW`}
          />
        </div>

        <div className="flex-1 p-2 overflow-y-auto flex flex-col justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-2 flex justify-between">
              <span>War Factory</span>
              {isLowPower && <span className="text-red-400 font-bold">LOW POWER</span>}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {availableUnits.map((unit) => {
                const activeBuild = buildQueue?.unitId === unit.id;
                const canAfford = credits >= unit.cost;

                return (
                  <button
                    key={unit.id}
                    onClick={() => onQueueUnit(unit.id)}
                    disabled={!canAfford && !activeBuild}
                    className={`relative group border ${
                      activeBuild ? 'border-amber-400' : 'border-slate-600 hover:border-slate-400'
                    } disabled:opacity-45 transition overflow-hidden`}
                  >
                    <img
                      src={getUnitCameoDataUrl(unit)}
                      alt={unit.name}
                      className="w-full h-14 object-cover block"
                    />
                    <span className="absolute top-0.5 right-0.5 bg-black/80 text-amber-300 text-[10px] px-1">
                      RM {unit.cost.toLocaleString()}
                    </span>
                    {activeBuild && (
                      <div
                        className="absolute inset-0 bg-amber-400/30 border-t-2 border-amber-300 pointer-events-none"
                        style={{ height: `${100 - buildQueue.progress * 100}%` }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800">
            <button
              onClick={onTriggerMonsoon}
              disabled={monsoonCooldown > 0}
              className="w-full py-2 px-2 bg-sky-700 hover:bg-sky-600 disabled:bg-slate-800 disabled:text-slate-500 text-xs font-bold uppercase tracking-wider border border-sky-400/50 transition"
            >
              {monsoonCooldown > 0
                ? `Kawalan Monsun (${monsoonCooldown}s)`
                : '⚡ Fire Kawalan Monsun'}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
