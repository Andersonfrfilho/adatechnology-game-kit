import type { Material } from 'three'
import { boredX, deviceBore } from '../muzzle-bore'
import type { AttachmentModelBuilder } from './types'

const BAFFLES = 5

/**
 * A suppressor: a dark tube with baffle rings and a capped end, from the length and diameter of the data. Screwed on the muzzle it goes past it and the muzzle moves to its end;
 * an integral one is the front of the barrel and ends at the muzzle. The oil filter is the improvised one: a rusty can taped on.
 */
export const buildSuppressor: AttachmentModelBuilder = ({ kit, attachment, fitted, model }) => {
  const { M } = kit
  const length = attachment.dims?.length ?? 0.2
  const radius = (attachment.dims?.diameter ?? 0.045) / 2
  const isImprovised = attachment.id === 'oil_filter_suppressor'
  const group = kit.group()
  const middle = fitted.integral === true ? -length / 2 : length / 2
  const bore = deviceBore(model, model.parts.frames?.barrelRadius ?? radius)
  const ring = (across: number, long: number, material: Material, x: number): void => void boredX(kit, group, { radius: across, bore, length: long, material, x, segments: 18 })
  ring(radius, length, isImprovised ? M.rust : M.dark, middle)
  if (isImprovised) {
    for (const along of [0.2, 0.8]) ring(radius * 1.04, 0.012, M.tape, middle - length / 2 + length * along)
    ring(radius * 0.7, 0.008, M.rustD, middle + length / 2 - 0.0025)
  } else {
    for (let i = 0; i < BAFFLES; i++) ring(radius * 1.03, 0.004, M.metal, middle - length / 2 + (length * (i + 0.5)) / BAFFLES)
    ring(radius * 0.9, 0.006, M.steel, middle - length / 2 + 0.003)
  }
  return { object: group, ...(fitted.integral === true ? {} : { muzzleOffset: length }) }
}
