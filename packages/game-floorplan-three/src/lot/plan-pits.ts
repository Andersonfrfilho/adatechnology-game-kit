// The pits the lot's pieces are set into (a swimming pool), in the plan: what the lot's own ground and its covers are laid round (`cutRect`), never over.
import type { HouseItem, Rect } from '../kernel-types.js';
import { furnitureGroundWorks } from '../furniture/ground-works.js';

/** The pits of a piece (`furnitureGroundWorks`) in the plan: each rectangle turned with it, as the box round its corners. */
export function pitsInPlan(m: Pick<HouseItem, 'type' | 'x' | 'z' | 'ry' | 'w' | 'd'>): Rect[] {
  if (m.w == null || m.d == null) return [];
  const c = Math.cos(m.ry || 0), s = Math.sin(m.ry || 0);
  return furnitureGroundWorks(m.type, { w: m.w, d: m.d }).pits.map((pit) => {
    const corners = [[pit.rect[0], pit.rect[1]], [pit.rect[2], pit.rect[3]], [pit.rect[0], pit.rect[3]], [pit.rect[2], pit.rect[1]]].map(([x, z]) => [m.x + x! * c + z! * s, m.z - x! * s + z! * c]);
    const xs = corners.map((p) => p[0]!), zs = corners.map((p) => p[1]!);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as Rect;
  });
}

/** The pits of every piece of the lot (outdoors or under the ground floor's level). */
export function lotPitsInPlan(items: readonly HouseItem[]): Rect[] {
  return items.filter((m) => m.outdoor || m.floor < 0).flatMap((m) => pitsInPlan(m));
}
