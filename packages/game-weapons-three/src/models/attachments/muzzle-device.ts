import { boredX, deviceBore } from '../muzzle-bore'
import { buildBrake } from './muzzle-brake'
import type { AttachmentModelBuilder } from './types'

/** The muzzle brakes by the gallery's drawing (`brake` 1 and 2) and the compensator, a short tube with slots cut in the top. */
export const buildMuzzleBrake = (kind: 1 | 2): AttachmentModelBuilder => ({ kit, frame, model }) => {
  const group = kit.group()
  buildBrake(kit, group, kind, 0, 0, frame.barrelRadius, deviceBore(model, frame.barrelRadius))
  return group
}

export const buildCompensator: AttachmentModelBuilder = ({ kit, frame, model }) => {
  const { M, box } = kit
  const radius = frame.barrelRadius * 1.9
  const length = 0.07
  const group = kit.group()
  boredX(kit, group, { radius, bore: deviceBore(model, frame.barrelRadius), length, material: M.dark, x: -length / 2 })
  for (let i = 0; i < 3; i++) box(group, length * 0.14, radius * 0.5, radius * 0.7, M.hole, -length * 0.2 - i * length * 0.25, radius * 0.9, 0)
  return group
}
