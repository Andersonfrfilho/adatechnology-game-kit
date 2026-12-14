// The masonry of a planter bed: its low walls, their coping and the soil. Construction, not a plant: the plants in it are species of the vegetation SDK,
// scattered on its soil by the house's vegetation (`vegetation/bridge`).
import { scatter } from '@adatechnology/game-vegetation';
import type { Placement } from '@adatechnology/game-vegetation';

import type { FurnitureBuilder, Kernel } from '../kernel-types.js';

/** Height of a planter's walls (m). */
export const PLANTER_WALL_HEIGHT = 0.22;
/** Thickness of a planter's walls (m). */
const PLANTER_WALL = 0.07;
/** Where the top of a planter's soil stands, over its base (m): what its plants stand on. */
export const PLANTER_SOIL_TOP = PLANTER_WALL_HEIGHT - 0.04;

/** The builder of a planter bed's masonry, on the kernel's furniture kit. */
export function planterBox(K: Kernel): FurnitureBuilder {
  return (M, A) => {
    const k = K.kit2(M, A), w = M.w, d = M.d, t = PLANTER_WALL, bh = PLANTER_WALL_HEIGHT, wall = 0xb4b0a4, dirt = M.palette?.dirt ?? 0x3a2a1e;
    k.b('plain', 0, 0, -d / 2 + t / 2, w, bh, t, wall); k.b('plain', 0, 0, d / 2 - t / 2, w, bh, t, wall); k.b('plain', -w / 2 + t / 2, 0, 0, t, bh, d - 2 * t, wall); k.b('plain', w / 2 - t / 2, 0, 0, t, bh, d - 2 * t, wall);
    k.b('plain', 0, bh - 0.012, -d / 2 + t / 2, w + 0.02, 0.02, t + 0.02, K.sh(wall, 1.1)); k.b('plain', 0, bh - 0.012, d / 2 - t / 2, w + 0.02, 0.02, t + 0.02, K.sh(wall, 1.1));
    k.b('plain', 0, 0.01, 0, w - 2 * t, PLANTER_SOIL_TOP - 0.01, d - 2 * t, dirt);
  };
}

/** How far in from a planter's outer edge its plants stand (m): its wall and a hand of soil. */
const PLANTER_INSET = 0.12;

/** The size and species of a planter, and the seed of its scatter. */
export type PlanterPlantsParams = { readonly species: readonly string[]; readonly w: number; readonly d: number; readonly seed: string };

/**
 * The plants on a planter's soil, in the planter's own frame (centred, unturned): the one scatter the house and a planter laid alone both use, so the same planter
 * carries the same plants. Unturned plants: a planter turned in the house turns them with it. Each carries the planter's footprint as its `within`: no crown leaves it.
 */
export function planterPlants({ species, w, d, seed }: PlanterPlantsParams): Placement[] {
  const rect = { x: -w / 2 + PLANTER_INSET, z: -d / 2 + PLANTER_INSET, w: w - 2 * PLANTER_INSET, d: d - 2 * PLANTER_INSET };
  return scatter({ rect }, [{ species: [...species], density: 4.5, minDistance: 0.32, scale: [0.85, 1.15], prefer: 'any', rotate: false }], { seed })
    .map((p) => ({ ...p, within: { x: 0, z: 0, ry: 0, w, d } }));
}
