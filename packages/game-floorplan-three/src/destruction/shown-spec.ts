import type * as THREE_NS from 'three'

import type { HouseDestruction, HouseStructure } from './types.js'

type Spec = NonNullable<HouseDestruction['spec']>

export type AbsentPartsParams = {
  readonly structure: HouseStructure
  /** The view's groups not shown now (`House.show`): the lot off, the roof off, the floors over the one seen. */
  readonly hidden: ReadonlySet<THREE_NS.Object3D>
  /** The parts whose meshes draw a part that has none of its own (a pillar under the plaster). */
  readonly hosts: (partId: string) => readonly string[]
}

/** The parts of the structure drawn only in groups that are not shown: they are not in the destruction world either (CLAUDE.md §12: nothing invisible collides). */
export function absentParts({ structure, hidden, hosts }: AbsentPartsParams): ReadonlySet<string> {
  const absent = new Set<string>()
  if (hidden.size === 0) return absent
  const isHidden = (object: THREE_NS.Object3D): boolean => {
    for (let node: THREE_NS.Object3D | null = object; node; node = node.parent) if (hidden.has(node)) return true
    return false
  }
  const allHidden = (id: string): boolean => {
    const items = structure.meshesOf(id)
    return items.length > 0 && items.every((item) => isHidden((item.obj ?? item.mesh)!))
  }
  for (const id of structure.byId.keys()) {
    if (structure.meshesOf(id).length > 0) {
      if (allHidden(id)) absent.add(id)
      continue
    }
    const by = hosts(id)
    if (by.length > 0 && by.every(allHidden)) absent.add(id)
  }
  return absent
}

/** The spec without the absent parts, their joints and what is cast inside them; the spec itself when nothing is absent. */
export function shownSpec(spec: Spec, absent: ReadonlySet<string>): Spec {
  if (absent.size === 0) return spec
  const parts = spec.parts.filter((part) => !absent.has(part.id) && !(part.hostedIn !== undefined && absent.has(part.hostedIn)))
  const kept = new Set(parts.map((part) => part.id))
  const out = new Set(spec.parts.filter((part) => !kept.has(part.id)).map((part) => part.id))
  return { ...spec, parts, joints: (spec.joints ?? []).filter((joint) => !out.has(joint.a) && !out.has(joint.b)) }
}
