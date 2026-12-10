/**
 * What an item laid in the room does to the ground and brings to climb, in the world: the pits it is set into (`TestRoomItem.pits`, a pool) dug where it lies and
 * its ladders (`TestRoomItem.ladders`) turned with it. Items turn about the vertical only. Pure.
 */
import type { GroundExcavation, GroundLayout, ItemLadder, Vec3 } from '@adatechnology/game-contracts'

/** Where an item lies: its origin on the floor and its turn about the vertical (three.js: +y up, a turn of `ry` takes +x to `(cos, -sin)`). */
export type ItemPlacement = { readonly x: number; readonly y: number; readonly z: number; readonly ry: number }

const toWorld = (at: ItemPlacement, p: Vec3): Vec3 => {
  const c = Math.cos(at.ry)
  const s = Math.sin(at.ry)
  return [at.x + p[0] * c + p[2] * s, at.y + p[1], at.z - p[0] * s + p[2] * c]
}

/** The item's pits in the world: each rectangle the box round its turned corners (a quarter turn keeps it exact). */
export function worldPits(at: ItemPlacement, pits: readonly GroundExcavation[]): GroundExcavation[] {
  return pits.map((pit) => {
    const [x0, z0, x1, z1] = pit.rect
    const corners = [toWorld(at, [x0, 0, z0]), toWorld(at, [x1, 0, z0]), toWorld(at, [x0, 0, z1]), toWorld(at, [x1, 0, z1])]
    const xs = corners.map((p) => p[0])
    const zs = corners.map((p) => p[2])
    const along = pit.along && Math.abs(Math.sin(at.ry)) > 0.5 ? (pit.along === 'x' ? 'z' : 'x') : pit.along
    return { ...pit, rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], ...(along ? { along } : {}) }
  })
}

/** The item's ladders in the world. */
export function worldLadders(at: ItemPlacement, ladders: readonly ItemLadder[], objectId: string): ItemLadder[] {
  return ladders.map((ladder) => ({
    ...ladder,
    id: `${objectId}:${ladder.id}`,
    foot: toWorld(at, ladder.foot),
    rungs: ladder.rungs.map((rung) => toWorld(at, rung)),
    grip: toWorld(at, ladder.grip),
    exit: toWorld(at, ladder.exit),
  }))
}

/** `base` with the pits of the items laid in it dug too. */
export function layoutWithPits(base: GroundLayout, pits: readonly GroundExcavation[]): GroundLayout {
  if (pits.length === 0) return base
  return { ...base, excavations: [...(base.excavations ?? []), ...pits] }
}
