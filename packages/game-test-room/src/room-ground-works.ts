/**
 * The ground the room lays (its own, a module's area, a module's `setGround`) with the pits of the items laid in it dug (a pool), and the ladders of those items and of
 * the module (`ModuleHost.setLadders`) in the world. A pit dug or filled wakes what lies over it, so a body already standing there falls into the hole.
 */
import type * as THREE_NS from 'three'
import type { GroundExcavation, GroundLayout, ItemLadder } from '@adatechnology/game-contracts'

import { layoutWithPits, worldLadders, worldPits } from './item-ground-works'
import type { TestRoomItem } from './types'

/** How far past a pit's corners the ground is looked at again when it is dug or filled: the terrain's lip round the cut (two of its cells). */
const PIT_WAKE_MARGIN = 0.3

export type RoomGroundWorksDeps = {
  readonly terrain: { layout(): GroundLayout | null | undefined; setLayout(layout: GroundLayout): void }
  readonly wakeRegion: (x: number, z: number, radius: number) => void
  readonly base: GroundLayout
}

export type RoomGroundWorks = {
  /** Lays `layout` as the room's ground, with the items' pits dug in it. */
  lay(layout: GroundLayout): void
  /** The pits an item is set into are dug where it lies, and its ladders are the room's. */
  layItem(objectId: string, root: THREE_NS.Object3D, item: TestRoomItem | undefined): void
  /** The item left the room: its ladders go and its pits are filled. */
  forget(objectId: string): void
  /** Every ladder in the room: the items' and the module's. */
  ladders(): ItemLadder[]
  setHostLadders(ladders: readonly ItemLadder[]): void
}

export function createRoomGroundWorks({ terrain, wakeRegion, base }: RoomGroundWorksDeps): RoomGroundWorks {
  let groundBase = base
  const itemPits = new Map<string, readonly GroundExcavation[]>()
  const itemLadders = new Map<string, readonly ItemLadder[]>()
  let hostLadders: readonly ItemLadder[] = []
  const wakePits = (pits: readonly GroundExcavation[]): void => {
    for (const { rect } of pits) wakeRegion((rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2, Math.hypot(rect[2] - rect[0], rect[3] - rect[1]) / 2 + PIT_WAKE_MARGIN)
  }
  const lay = (layout: GroundLayout): void => {
    const before = terrain.layout()?.excavations ?? []
    groundBase = layout
    const laid = layoutWithPits(layout, [...itemPits.values()].flat())
    terrain.setLayout(laid)
    wakePits([...before, ...(laid.excavations ?? [])])
  }
  return {
    lay,
    layItem(objectId, root, item) {
      const at = { x: root.position.x, y: root.position.y, z: root.position.z, ry: root.rotation.y }
      if (item?.ladders?.length) itemLadders.set(objectId, worldLadders(at, item.ladders, objectId))
      if (!item?.pits?.length) return
      itemPits.set(objectId, worldPits(at, item.pits))
      lay(groundBase)
    },
    forget(objectId) {
      itemLadders.delete(objectId)
      if (itemPits.delete(objectId)) lay(groundBase)
    },
    ladders: () => [...itemLadders.values()].flat().concat(hostLadders),
    setHostLadders(ladders) {
      hostLadders = ladders
    },
  }
}
