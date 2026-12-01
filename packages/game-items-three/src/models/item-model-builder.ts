import type * as THREE_NS from 'three'

import type { ItemKit } from '../kit'

/** A builder of the showcase, ported as it is: it draws in the page's units and returns the group. Kept apart from the registry so a model can name its type without reaching the list of shipped models. */
export type ItemModelBuilder = (kit: ItemKit) => THREE_NS.Group
