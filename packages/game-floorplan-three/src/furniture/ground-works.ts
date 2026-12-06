// What a piece of furniture does to the ground it is laid on and the ladders it brings (CLAUDE.md §17): one answer, read by the house that lays the piece on its
// lot (`House.excavations`, `House.ladders`) and by every room that lays it as an item (`TestableItem.pits`, `TestableItem.ladders`).
import type { GroundExcavation, HostSolid, ItemLadder } from '@adatechnology/game-contracts'
import { POOL, poolLayout } from '@adatechnology/game-props3d'
import type { PoolLayout } from '@adatechnology/game-props3d'

/** The pits a piece cuts in the ground and the ladders it brings, in its own frame (origin the middle of its footprint on the ground, +z its front). */
export interface FurnitureGroundWorks {
  readonly pits: readonly GroundExcavation[]
  readonly ladders: readonly ItemLadder[]
  /**
   * What a body stands on and is held by down in the pits, as boxes in the piece's frame (no turn): a pool's floor at its tiles and its walls up to the coping. Whoever
   * draws the piece without holding it by its own drawing (the lot of a house) holds it by these; a room that lays it as an item holds it by what it draws.
   */
  readonly solids: readonly HostSolid[]
}

const NONE: FurnitureGroundWorks = { pits: [], ladders: [], solids: [] }

/** The pool's shell as boxes: the slab with its tiles, its top the floor the body stands on, and the four walls with their tiles up to the top of the coping. */
function shellSolids(layout: PoolLayout): HostSolid[] {
  const { w, d, floor, bottom, copingTop } = layout
  const side = POOL.tile + POOL.wall
  const outX = w / 2 + side
  const outZ = d / 2 + side
  const wallHalf = (copingTop - floor) / 2
  const wallY = (copingTop + floor) / 2
  const box = (key: string, center: [number, number, number], half: [number, number, number]): HostSolid => ({ center, half, key })
  return [
    box('pool_floor', [0, (floor + bottom) / 2, 0], [outX, (floor - bottom) / 2, outZ]),
    box('pool_wall_front', [0, wallY, d / 2 + side / 2], [outX, wallHalf, side / 2]),
    box('pool_wall_back', [0, wallY, -d / 2 - side / 2], [outX, wallHalf, side / 2]),
    box('pool_wall_right', [w / 2 + side / 2, wallY, 0], [side / 2, wallHalf, d / 2]),
    box('pool_wall_left', [-w / 2 - side / 2, wallY, 0], [side / 2, wallHalf, d / 2]),
  ]
}

/** A swimming pool of `w` by `d` of water (`poolLayout` of game-props3d draws it): the cut its concrete box sits in, holding its water, and the ladder out of it. */
function poolWorks(w: number, d: number): FurnitureGroundWorks {
  const layout = poolLayout(w, d)
  const { ladder } = layout
  const treadZ = ladder.railZ + 0.02 - ladder.treadDepth / 2
  return {
    // the cut down to the bottom of its slab: the slab lies on the ground there, never in it (a broken piece of it born in the earth is thrown out of it)
    pits: [{ rect: layout.pit, depth: -layout.bottom, water: { level: -layout.water } }],
    ladders: [
      {
        id: 'pool_ladder',
        foot: [...ladder.foot],
        rungs: ladder.rungs.map((y): [number, number, number] => [ladder.x, y, treadZ]),
        railHalfWidth: ladder.halfWidth,
        grip: [ladder.x, ladder.top, ladder.railZ],
        exit: [...ladder.exit],
      },
    ],
    solids: shellSolids(layout),
  }
}

/** Every pool of the catalogues (`pool`, `pool_large`, `pool_small`, `pool_medium`) is the one pool at its size. */
const isPool = (type: string): boolean => /^pool(_|$)/.test(type)

/** What `type` laid at `w` by `d` metres does to the ground and the ladders it brings; nothing for a piece that stands on the ground. Pure. */
export function furnitureGroundWorks(type: string, size: { readonly w: number; readonly d: number }): FurnitureGroundWorks {
  return isPool(type) ? poolWorks(size.w, size.d) : NONE
}
