# Operation Nusantara 2.0 — Milestone 1 Stability Patch

## What this patch changes

This is an incremental overlay for the source files in the supplied `gemini-code-1798812032097.txt` export. It does not replace the project or redesign its architecture.

- `src/engine/Pathfinding.ts`
  - Replaces repeated open-list sorting and linear lookups with a binary min-heap.
  - Scales the octile A* heuristic by the minimum ground terrain cost (0.72), so the faster highway does not make the heuristic overestimate.
  - Rejects invalid start/goal coordinates, handles a blocked destination safely, and avoids corner-cutting.
- `src/engine/GameEngine.ts`
  - Validates unit spawn coordinates.
  - Handles missing unit configurations safely in orders and simulation updates.
  - Sanitizes the simulation delta and cooldown values.
  - Keeps target references valid and persists auto-acquired enemy targets.
- `src/renderers/WorldRenderer.ts`
  - Skips units with missing configurations rather than crashing the canvas renderer.
  - Clamps health-bar ratios.
- `src/App.tsx`
  - Runs the simulation at a fixed 60 updates per second, with a 0.25-second frame-stall cap.
- `src/components/TacticalSidebar.tsx`
  - Displays costs using `RM` to match the existing `CREDITS (RM)` label.

## Apply

Copy the five files in this folder over the matching files in the full project, keeping the directory structure. Alternatively, from the project root, review and apply `Operation_Nusantara_2_M1.patch` with your preferred patch tool.

## Validation and limitations

The patch is based on the source export whose SHA-256 is:

`f65a577027f8e3242b913dcf2b84e754bafe815d9e71f33c32ab2db04f777a65`

The export contains source snippets for the files patched, but it is not the complete project ZIP. The export does not include the full asset set or all project configuration files (for example, a `tsconfig.json` and Vite config are not present in the export). Therefore this package is an overlay, not a complete runnable game. The engine subset passed a strict TypeScript check, the pathfinding/engine smoke tests passed, and the two edited TSX files passed syntax transpilation. This is not a full Vite build; in-browser gameplay verification still requires the complete project folder and its dependencies.

This milestone deliberately does **not** yet add weapon/armour classes, projectile simulation, building combat, new units, base construction, the strategic AI, fog of war, missions, or save/load. Those belong to later milestones and need their own coordinated data/type/engine/UI changes.
