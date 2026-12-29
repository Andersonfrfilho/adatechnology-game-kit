import type { AttachmentModel, AttachmentModelBuilder } from './types'
import { rail } from '../details'
import { boredX } from '../muzzle-bore'
import { sidePlate } from '../side-plate'
import { mountLaser } from './laser'

/**
 * The accessories of the military carbines, sized by the makers' figures in the data (`AttachmentDef.dims`). Shapes: the switchable sight and the aiming laser from the free photos
 * https://commons.wikimedia.org/wiki/File:Elcan_SpecterDR_1-4x.jpg and https://commons.wikimedia.org/wiki/File:2014_GAF_Peq15_(2).jpg; no free photo was found of the two grips, whose outlines are the kit's.
 */

/** The hand lies along it, slanted: high at the front, where the thumb goes over, and down to a heel at the rear. */
export const buildAngledGrip: AttachmentModelBuilder = ({ kit, attachment }) => {
  const { M, box } = kit
  const { length = 0.119, width = 0.035, height = 0.049 } = attachment.dims ?? {}
  const group = kit.group(), half = length / 2
  box(group, length * 0.94, 0.009, 0.021, M.dark, 0, -0.0045, 0)
  sidePlate(kit, group, [[-half, -0.006], [half, -0.006], [half, -0.017], [half * 0.55, -0.02], [-half * 0.45, -height], [-half * 0.75, -height], [-half, -height * 0.62]], -width * 0.36, width * 0.36, M.poly)
  // the swell of its middle, and the ribs under the fingers
  sidePlate(kit, group, [[-half * 0.9, -0.0125], [half * 0.4, -0.0125], [half * 0.36, -0.0208], [-half * 0.5, -height * 0.9], [-half * 0.86, -height * 0.7]], -width / 2, width / 2, M.poly)
  for (let i = 0; i < 4; i++) {
    const at = i / 3
    box(group, 0.004, 0.004, width * 0.6, M.rubber, half * (0.42 - 0.8 * at), -0.0195 - (height - 0.0215) * at * 0.86, 0)
  }
  return group
}

/** Where the legs hang inside the foot of the grip: this far over its end, and this far off its middle, metres. */
const HIP = { up: 0.02, out: 0.006 } as const

/** The vertical grip with two legs in it: turned on, they come out of its foot and spread to the height and the width of the data (`AttachmentDef.legs`). */
export const buildGripBipod: AttachmentModelBuilder = ({ kit, attachment }): AttachmentModel => {
  const { M, box, cylinderY, cylinderZ } = kit
  const length = attachment.dims?.length ?? 0.146
  const { height = 0.2096, width = 0.184 } = attachment.legs ?? {}
  const group = kit.group()
  box(group, 0.05, 0.016, 0.034, M.dark, 0, -0.008, 0)
  cylinderZ(group, 0.007, 0.012, M.metal, 0.012, -0.008, 0.022, 14)
  cylinderY(group, 0.0165, length - 0.03, M.poly, 0, -0.015 - (length - 0.03) / 2, 0, 18)
  for (let i = 0; i < 6; i++) cylinderY(group, 0.0177, 0.005, M.rubber, 0, -0.034 - i * 0.0135, 0, 18)
  cylinderY(group, 0.0195, 0.02, M.dark, 0, 0.01 - length, 0, 18)
  // the button that lets the legs out, by the thumb
  const button = kit.pivot(group, 0, -0.024, -0.0165)
  cylinderZ(button, 0.0055, 0.004, M.metal, 0, 0, 0, 12)
  const drop = height - length + HIP.up - 0.006, splay = Math.atan2(width / 2 - HIP.out - 0.006, drop), run = drop / Math.cos(splay)
  const legs = ([-1, 1] as const).map((side) => {
    const leg = kit.pivot(group, 0, HIP.up - length, side * HIP.out)
    box(leg, 0.013, run, 0.007, M.dark, 0, -run / 2, 0)
    box(leg, 0.02, 0.008, 0.013, M.rubber, 0, -run, 0)
    leg.rotation.x = -side * splay
    leg.visible = false
    return leg
  })
  return {
    object: group,
    button,
    setOn: (on) => {
      for (const leg of legs) leg.visible = on
    },
  }
}

/** The sight that is 1x or 4x at the throw of a lever: a wide tube in front, the prism's housing behind and under it, on two clamps. */
export const buildSwitchableScope: AttachmentModelBuilder = ({ kit, attachment, frame }) => {
  const { M, box, cylinderX, cylinderZ } = kit
  const { length = 0.153, width = 0.074, height = 0.078 } = attachment.dims ?? {}
  const group = kit.group(), half = length / 2
  const axis = height - 0.0335
  /** How far out its lever is on the left: the widest of the front tube is the right side. */
  const left = width - 0.0272
  const tube = (from: number, to: number, radius: number, bore: number, radiusEnd = radius): void =>
    void boredX(kit, group, { radius, radiusEnd, bore, length: to - from, material: M.dark, x: (from + to) / 2, y: axis, segments: 28 })
  tube(-half * 0.2, half, 0.0225, 0.0165, 0.0255)
  tube(half - 0.007, half + 0.0004, 0.0272, 0.0222)
  tube(-half * 0.62, -half * 0.2 + 0.001, 0.0235, 0.0165)
  tube(-half, -half * 0.6, 0.0205, 0.0152)
  cylinderX(group, 0.0224, 0.0016, M.lens, half - 0.0045, axis, 0, 24)
  cylinderX(group, 0.0153, 0.0016, M.lens, -half + 0.006, axis, 0, 24)
  // the housing of the prism, down behind the tube, with a round cap on each side
  sidePlate(kit, group, [[-half * 0.9, axis - 0.0165], [-half * 0.2, axis - 0.0165], [-half * 0.42, 0.011], [-half * 0.95, 0.011], [-half * 1.02, 0.02]], -0.0155, 0.0155, M.dark)
  for (const side of [-1, 1]) {
    cylinderZ(group, 0.0105, 0.003, M.dark, -half * 0.72, 0.0215, side * 0.0165, 20)
    cylinderZ(group, 0.0035, 0.002, M.metal, -half * 0.72, 0.0215, side * 0.0185, 12)
  }
  // the lever's box on the left, and the lever under it
  box(group, 0.036, 0.024, 0.02, M.dark, -half * 0.05, axis - 0.009, -0.031)
  const lever = box(group, 0.034, 0.005, 0.0045, M.metal, half * 0.12, axis - 0.0235, -(left - 0.0023))
  lever.name = 'magnification-lever'
  cylinderZ(group, 0.005, 0.016, M.metal, -half * 0.08, axis - 0.0225, -(left - 0.0095), 14)
  // the foot, its two clamps and their levers on the left
  box(group, length * 0.66, 0.0115, 0.022, M.dark, 0, 0.0092, 0)
  sidePlate(kit, group, [[half * 0.12, 0.012], [half * 0.62, 0.012], [half * 0.55, axis - 0.0215], [half * 0.18, axis - 0.0215]], -0.011, 0.011, M.dark)
  for (const x of [-half * 0.42, half * 0.42]) {
    box(group, 0.026, 0.0085, 0.032, M.dark, x, 0.0025, 0)
    box(group, 0.03, 0.006, 0.004, M.metal, x + 0.006, 0.0035, -0.0182)
  }
  rail(kit, group, -half * 0.3, half * 0.85, axis + 0.0245, 0, 0.0155)
  if (!frame.hasRail && frame.mount === 'rail_top') rail(kit, group, -0.05, 0.1, -0.003, 0, frame.receiverWidth * 0.68)
  return group
}

/** The aiming laser of the carbines: a flat box, the switch in the middle of its face and the emitters at its front end. */
export const buildAimingLaser: AttachmentModelBuilder = ({ kit, attachment, frame, raycast }): AttachmentModel => {
  const { M, box, cylinderX, cylinderZ, cylinderY } = kit
  const { length = 0.117, width = 0.071, height = 0.041 } = attachment.dims ?? {}
  const group = kit.group()
  // its foot is on the rail: under the gun it hangs from it, at a side it stands out from it
  const out = frame.side || 1, isUnder = frame.side === 0
  const body = kit.pivot(group)
  if (isUnder) body.rotation.x = Math.PI / 2
  const foot = 0.008, deep = height - foot, middle = out * (foot + deep / 2), face = out * height
  box(body, 0.05, 0.026, foot + 0.002, M.dark, -0.006, 0, (out * (foot + 0.002)) / 2 - out * 0.001)
  // a forend with no rail of its own: the foot goes on to the wood, as the one of the plain laser does
  if (!frame.hasRail && !isUnder) box(body, 0.03, 0.012, 0.014, M.dark, -0.006, 0, -out * 0.006)
  box(body, length * 0.76, width, deep, M.poly, -length * 0.06, 0, middle)
  // the caps of the battery and of the lasers go past the box, one at each end
  cylinderX(body, 0.0125, length * 0.13, M.dark, -length * 0.435, width * 0.26, middle, 20)
  cylinderX(body, 0.0118, length * 0.18, M.dark, length * 0.41, width * 0.27, middle, 20)
  cylinderX(body, 0.0122, 0.012, M.dark, length * 0.326, -width * 0.25, middle, 20)
  const button = kit.pivot(body, -length * 0.03, 0, face)
  cylinderZ(button, 0.0092, 0.0024, M.rubber, 0, 0, 0, 24)
  cylinderZ(body, 0.0125, 0.0012, M.dark, -length * 0.03, 0, face, 24)
  cylinderZ(body, 0.0095, 0.0036, M.dark, -length * 0.26, -width * 0.27, face, 20)
  box(body, 0.015, 0.004, 0.004, M.metal, -length * 0.22, -width * 0.27, face + out * 0.0022)
  for (const y of [-0.27, 0.27]) cylinderZ(body, 0.0052, 0.003, M.metal, length * 0.09, width * y, face, 16)
  cylinderY(body, 0.0042, 0.003, M.metal, length * 0.18, width / 2, middle, 12)
  group.updateMatrixWorld(true)
  const lens = body.localToWorld(new kit.THREE.Vector3(length * 0.326 + 0.006, -width * 0.25, middle))
  group.worldToLocal(lens)
  return { object: group, button, ...mountLaser({ kit, attachment, raycast }, group, { x: lens.x, y: lens.y, z: lens.z, radius: 0.006 }) }
}
