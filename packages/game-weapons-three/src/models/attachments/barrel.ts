import type { Mesh, Material } from 'three'

import type { AttachmentModelBuilder } from './types'

/**
 * A barrel swap: the builder's barrel and what goes along it are hidden and drawn again with the accessory's length, in the units of the model (it is stretched with it); the muzzle moves
 * by the difference. A gun whose builder declares no `ModelParts.barrelRun` keeps the one it has.
 */
export const buildBarrel: AttachmentModelBuilder = ({ kit, model, attachment }) => {
  const { parts, inner } = model
  const factory = parts.barrelRun
  const metres = attachment.barrel?.length
  if (!factory || metres === undefined) return null
  const group = kit.group()
  const longer = metres - factory.length
  const glowing = parts.glow.length
  const sights = factory.draw(group, factory.length + longer / inner.scale.x)
  const own = parts.glow.slice(glowing)
  if (sights.length > 0) parts.sights = [...(parts.sights ?? []), ...sights]
  return {
    object: group,
    hangsFrom: 'inner',
    hides: factory.meshes,
    muzzleOffset: longer,
    dispose() {
      for (const mesh of own) {
        parts.glow.splice(parts.glow.indexOf(mesh), 1)
        ;((mesh as Mesh).material as Material).dispose()
      }
      if (sights.length > 0) parts.sights = parts.sights?.filter((sight) => !sights.includes(sight))
    },
  }
}
