import type { AttachmentModelBuilder } from './types'

/**
 * Another stock (its grip and its finish, coat of the forend with it): the builder's one is hidden and the other drawn, the hand's pivot (`parts.grip`), its measures
 * (`frames.stockHold`) and the sling's rear swivel going with it. The one the gun is born with draws nothing. A gun whose builder declares no `ModelParts.stockSwap` keeps its stock.
 */
export const buildStockSwap: AttachmentModelBuilder = ({ kit, model, attachment }) => {
  const { parts } = model
  const swap = parts.stockSwap
  const style = attachment.stock
  if (!swap || !style) return null
  const group = kit.group()
  if (style.grip === swap.factory.grip && style.finish === swap.factory.finish) return { object: group, hangsFrom: 'inner' }
  const { frames, places } = parts
  const before = { grip: parts.grip, hold: frames?.stockHold, sling: places?.sling }
  const made = swap.draw(group, style)
  const restore = swap.refinish(style.finish)
  parts.grip = made.grip
  if (frames) frames.stockHold = made.hold
  if (places?.sling) places.sling = { ...places.sling, secondary: made.swivel }
  return {
    object: group,
    hangsFrom: 'inner',
    hides: swap.meshes,
    dispose() {
      restore()
      if (before.grip) parts.grip = before.grip
      if (frames && before.hold) frames.stockHold = before.hold
      if (places && before.sling) places.sling = before.sling
    },
  }
}
