import type * as THREE_NS from 'three'

import type { ItemRules } from '@adatechnology/game-items'

import { buildItem } from './build-item'
import type { BuildItemOptions, DrawableItem } from './build-item'
import { wearOfAge } from './wear'
import type { WearStage } from './wear'

/** A stack held in a container (`ItemStack` of game-interactables): the item id and its free data (a find's age, `ageDays`). */
export interface ContainedStack {
  readonly type: string
  readonly data?: { readonly ageDays?: number }
}

/** How a contained item is drawn: `buildItem`'s options, and the rules its age is read by (the catalogue's; the default rules when left out). */
export type ContainedItemOptions = Omit<BuildItemOptions, 'kit'> & { readonly rules?: ItemRules }

/** What `createContainedItemModel` returns: the real model of a stack drawn with the caller's `THREE`, or null for an id the catalogue does not have. */
export type ContainedItemModel = (stack: ContainedStack, T: typeof THREE_NS) => THREE_NS.Object3D | null

/**
 * The model of the items inside furniture, for `createContentsView` of game-interactables-three and `interactives.itemModel` of game-floorplan-three: each
 * stack is drawn by `buildItem` from the catalogue (the team's model where there is one, the item's own shape otherwise), never a stand-in. Every item gets its
 * own materials, so the view can discard it alone when it is taken. A stack with an age (`data.ageDays`, the age a find is rolled with) shows the wear of
 * its freshness. `root.userData.item` says what was drawn (`{ id, kind }`).
 */
export function createContainedItemModel(items: Iterable<DrawableItem & { readonly shelfLife?: number }>, options: ContainedItemOptions = {}): ContainedItemModel {
  const { rules, ...build } = options
  const byId = new Map<string, DrawableItem & { readonly shelfLife?: number }>()
  for (const item of items) byId.set(item.id, item)
  return (stack, T) => {
    const item = byId.get(stack.type)
    if (!item) return null
    const ageDays = stack.data?.ageDays
    const aged = ageDays === undefined ? 0 : wearOfAge(item, ageDays, rules)
    const wear = Math.max(build.wear ?? 0, aged) as WearStage
    const model = buildItem(T, item, wear > 0 ? { ...build, wear } : build)
    model.root.userData.item = { id: item.id, kind: model.kind }
    return model.root
  }
}
