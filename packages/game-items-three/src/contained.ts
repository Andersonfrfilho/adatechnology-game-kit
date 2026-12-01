import type * as THREE_NS from 'three'

import { buildItem } from './build-item'
import type { BuildItemOptions, DrawableItem } from './build-item'
import { setItemDirt } from './wash'

/** A stack held in a container (`ItemStack` of game-interactables): the item id and its free data. */
export interface ContainedStack {
  readonly type: string
  /** The stack's free data: `dirt` (0 clean to 1 caked) draws the food left on it (a plate left dirty in a sink). */
  readonly data?: Readonly<Record<string, unknown>>
}

/** What `createContainedItemModel` returns: the real model of a stack drawn with the caller's `THREE`, or null for an id the catalogue does not have. */
export type ContainedItemModel = (stack: ContainedStack, T: typeof THREE_NS) => THREE_NS.Object3D | null

/**
 * The model of the items inside furniture, for `createContentsView` of game-interactables-three and `interactives.itemModel` of game-floorplan-three: each
 * stack is drawn by `buildItem` from the catalogue (the team's model where there is one, the item's own shape otherwise), never a stand-in. Every item gets its
 * own materials, so the view can discard it alone when it is taken. `root.userData.item` says what was drawn (`{ id, kind }`); a stack with `data.dirt` is drawn
 * dirty (`setItemDirt`), the same as the item once it is in the world.
 */
export function createContainedItemModel(items: Iterable<DrawableItem>, options: Omit<BuildItemOptions, 'kit'> = {}): ContainedItemModel {
  const byId = new Map<string, DrawableItem>()
  for (const item of items) byId.set(item.id, item)
  return (stack, T) => {
    const item = byId.get(stack.type)
    if (!item) return null
    const model = buildItem(T, item, options)
    model.root.userData.item = { id: item.id, kind: model.kind }
    const dirt = stack.data?.['dirt']
    if (typeof dirt === 'number' && dirt > 0) setItemDirt(T, model.root, dirt)
    return model.root
  }
}
