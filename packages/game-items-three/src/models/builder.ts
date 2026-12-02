import type * as THREE_NS from 'three'

import type { ItemKit } from '../kit'

/** One model of the showcase as `data/models.json` keeps it: the item it draws, the id the team gave it, the box it has in the units of the page and the scale to metres. */
export interface ItemModelEntry {
  /** Catalog id of the item (`canned_beans`). */
  readonly id: string
  /** The id in the team's `MODELS` (`feijao_lata`). */
  readonly teamId: string
  /** Box of the builder's group in the page's units (`Box3.setFromObject`), x y z. */
  readonly teamBox: readonly [number, number, number]
  /** Metres per unit of the page, from one real measure of the object. */
  readonly scale: number
}

/**
 * A builder of the showcase, ported as it is: it draws in the page's units and returns the group.
 * It lives apart from `registry.ts` because the registry imports every builder (`shipped.ts`): a builder that took its type from the registry closed a cycle (`registry` → `shipped` → builder → `registry`).
 */
export type ItemModelBuilder = (kit: ItemKit) => THREE_NS.Group
