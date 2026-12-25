import { openMuzzle } from '../pistol-barrel'
import type * as THREE_NS from 'three'

import type { ModelKit } from '../kit'
import { mountLight } from './light'
import { mountLaser } from './laser'
import type { AttachmentModel, AttachmentModelBuilder } from './types'

/**
 * A handgun's own accessories, to a handgun's size: a light and a laser for the rail under the barrel, a suppressor for a threaded barrel, an open dot sight for the slide. Each is drawn
 * from the origin forward (+x), at the place `handgunPlace` measures: under the origin on the rail, over it on the slide, round it at the muzzle.
 */

/** The toggle at the back of a light or a laser: a bar through the body, a paddle on each side; `at` its middle. It turns as it is pushed. */
const PADDLE = { long: 0.009, tall: 0.013, thick: 0.004, turn: 0.5 } as const
const paddles = (kit: ModelKit, parent: THREE_NS.Object3D, at: readonly [number, number], half: number): THREE_NS.Group => {
  const bar = kit.group()
  bar.position.set(at[0], at[1], 0)
  parent.add(bar)
  for (const side of [-1, 1]) kit.box(bar, PADDLE.long, PADDLE.tall, PADDLE.thick, kit.M.poly, 0, -PADDLE.tall * 0.3, side * (half + PADDLE.thick / 2 - 0.0008))
  return bar
}
/** The jaws that hold a body on the rail's edges, and the screw across them. */
const clamp = (kit: ModelKit, parent: THREE_NS.Object3D, from: number, length: number, half: number): void => {
  for (const side of [-1, 1]) kit.box(parent, length, 0.0052, 0.003, kit.M.dark, from + length / 2, 0.0012, side * (half - 0.0012))
  kit.cylinderZ(parent, 0.003, half * 2 + 0.004, kit.M.steel, from + length * 0.62, -0.0042, 0, 12)
}

export const buildHandgunLight: AttachmentModelBuilder = (context): AttachmentModel => {
  const { kit, attachment } = context
  const { M, box, cylinderX } = kit
  const { length = 0.072, width = 0.03, height = 0.03 } = attachment.dims ?? { length: 0.072 }
  const group = kit.group()
  const head = 0.026, radius = height / 2, middle = -radius - 0.001
  // the battery's box behind, the round head ahead of it with its bezel
  box(group, length - head, height * 0.86, width * 0.88, M.dark, (length - head) / 2, -height * 0.43, 0)
  cylinderX(group, radius, head, M.dark, length - head / 2, middle, 0, 24)
  for (const back of [0.004, 0.0085]) cylinderX(group, radius * 1.05, 0.0024, M.metal, length - back, middle, 0, 24)
  clamp(kit, group, 0.006, Math.min(0.026, length - head - 0.008), width * 0.44)
  const button = paddles(kit, group, [0.004, -height * 0.5], width * 0.44)
  return { ...switched(mountLight(context, group, { x: length, y: middle, radius: radius * 0.84 }), button), object: group }
}

export const buildHandgunLaser: AttachmentModelBuilder = (context): AttachmentModel => {
  const { kit, attachment } = context
  const { M, box, cylinderX } = kit
  const { length = 0.05, width = 0.026, height = 0.022 } = attachment.dims ?? { length: 0.05 }
  const group = kit.group()
  box(group, length, height * 0.9, width * 0.88, M.dark, length / 2, -height * 0.45, 0)
  const middle = -height * 0.55
  cylinderX(group, 0.0062, 0.004, M.metal, length + 0.0012, middle, 0, 18)
  // the screws that bring the beam onto the sights
  kit.cylinderY(group, 0.0022, 0.0012, M.steel, length - 0.009, -height * 0.9 - 0.0002, 0, 10)
  kit.cylinderZ(group, 0.0022, width * 0.88 + 0.0014, M.steel, length - 0.009, middle, 0, 10)
  clamp(kit, group, 0.006, Math.min(0.026, length - 0.016), width * 0.44)
  const button = paddles(kit, group, [0.004, -height * 0.5], width * 0.44)
  const laser = mountLaser(context, group, { x: length + 0.0032, y: middle, radius: 0.0034 })
  return { ...switched(laser, button), object: group }
}

/** The paddle turned while the thing is on, over what turning it on does. */
const switched = (made: Omit<AttachmentModel, 'object'>, button: THREE_NS.Object3D): Omit<AttachmentModel, 'object'> => ({
  ...made,
  button,
  setOn(on) {
    button.rotation.z = on ? PADDLE.turn : 0
    made.setOn?.(on)
  },
})

const SUPPRESSOR_RINGS = 3
export const buildHandgunSuppressor: AttachmentModelBuilder = ({ kit, attachment }): AttachmentModel => {
  const { M, cylinderX } = kit
  const length = attachment.dims?.length ?? 0.18
  const radius = (attachment.dims?.diameter ?? 0.034) / 2
  const group = kit.group()
  // the threaded end of the barrel goes into the piston housing at the back
  cylinderX(group, 0.0072, 0.012, M.steel, -0.004, 0, 0, 20)
  cylinderX(group, radius * 0.94, 0.03, M.dark, 0.0152, 0, 0, 28)
  openMuzzle(kit, group, { from: 0.03, front: length - 0.004, y: 0, radius, bore: 0.0068, metal: M.dark, segments: 28 })
  for (let i = 0; i < SUPPRESSOR_RINGS; i++) cylinderX(group, radius * 0.97, 0.0018, M.metal, 0.007 + i * 0.0068, 0, 0, 28)
  openMuzzle(kit, group, { from: length - 0.0054, front: length, y: 0, radius: radius * 0.86, bore: 0.0062, metal: M.metal, segments: 28 })
  return { object: group, muzzleOffset: length }
}

/** Radius of the dot on the glass, metres: larger than a real one (6 minutes of angle), which would be a pixel wide at the end of an arm. */
const DOT = 0.001
export const buildHandgunDot: AttachmentModelBuilder = ({ kit, attachment }): AttachmentModel => {
  const { THREE, M, box } = kit
  const { length = 0.045, width = 0.03, height = 0.028 } = attachment.dims ?? { length: 0.045 }
  const group = kit.group()
  const base = 0.0085, wall = 0.0026, deep = 0.012
  const front = length - deep / 2 - 0.001
  // the plate with the emitter and the battery, the hood that stands round the glass at its front
  box(group, length, base, width, M.dark, length / 2, base / 2, 0)
  for (const side of [-1, 1]) box(group, deep, height - base + 0.001, wall, M.dark, front, (height + base) / 2 - 0.0005, side * (width / 2 - wall / 2 - 0.0004))
  box(group, deep + 0.0012, wall, width - 0.002, M.dark, front, height - wall / 2 + 0.0008, 0)
  box(group, 0.0052, 0.0034, 0.006, M.metal, 0.009, base + 0.0012, 0)
  const middle = (base + height - wall) / 2 + 0.0004
  box(group, 0.0016, height - base - wall + 0.0016, width - wall * 2, M.lens, front + 0.002, middle, 0)
  const glow = new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false })
  const dot = new THREE.Mesh(new THREE.SphereGeometry(DOT, 8, 6), glow)
  dot.position.set(front + 0.0008, middle, 0)
  group.add(dot)
  const button = kit.group()
  button.position.set(length * 0.42, base * 0.52, 0)
  for (const side of [-1, 1]) box(button, 0.008, 0.0048, 0.0022, M.rubber, 0, 0, side * (width / 2 + 0.0006))
  group.add(button)
  return {
    object: group,
    button,
    setOn: (on) => void (dot.visible = on),
    dispose() {
      dot.geometry.dispose()
      glow.dispose()
    },
  }
}
