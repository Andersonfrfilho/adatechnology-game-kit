import type { RifleContext } from './rifle-context'

/** The cross-bolt safety at the rear of the trigger guard: its radius, length (it stands out of the grip on each side) and travel to either side, how far behind the trigger and under the receiver, metres. */
const CROSS = { radius: 0.0034, length: 0.034, travel: 0.003, behind: 0.022, under: 0.008 } as const

/** The cross-bolt safety through the grip behind the trigger: pushed to the left it is ready to fire and its red band shows there. */
export function buildCrossSafety({ kit, group, parts, receiverHeight: hR }: RifleContext, triggerX: number): void {
  const { M, cylinderZ } = kit
  const x = triggerX - CROSS.behind, y = -hR / 2 - CROSS.under
  const button = kit.pivot(group, x, y, -CROSS.travel)
  button.name = 'cross-safety'
  parts.safetyButton = { part: button, fire: [x, y, -CROSS.travel], safe: [x, y, CROSS.travel] }
  cylinderZ(button, CROSS.radius, CROSS.length, M.steel, 0, 0, 0, 12)
  cylinderZ(button, CROSS.radius + 0.0004, 0.0016, M.shell, 0, 0, -CROSS.length / 2 + 0.0017, 12)
}

/**
 * The safety on top of the rounded rear of the receiver: how far ahead of the start of the receiver its middle is and how high that lies, the slope there, the button's size, how deep it is let in, its
 * travel to either side and its ribs; and the red dot it uncovers as it goes ahead to fire. Metres and radians, read off the owner's manual of the Mossberg 500 (fig. 2 to 4).
 */
const TOP = { ahead: 0.0125, high: 0.0158, slope: 0.38, length: 0.021, tall: 0.005, wide: 0.011, sunk: 0.0012, travel: 0.0035, rib: { count: 4, step: 0.004, thick: 0.0014, proud: 0.0007 }, dot: { behind: 0.0108, radius: 0.0014 } } as const

export function buildTopSafety({ kit, group, parts, receiverStart: x0 }: RifleContext): void {
  const { M, box, cylinderY } = kit
  const seat = kit.pivot(group, x0 + TOP.ahead, TOP.high, 0)
  seat.rotation.z = TOP.slope
  const button = kit.pivot(seat, TOP.travel, 0, 0)
  button.name = 'top-safety'
  const top = TOP.tall - TOP.sunk
  parts.safetyButton = { part: button, fire: [TOP.travel, 0, 0], safe: [-TOP.travel, 0, 0], top }
  box(button, TOP.length, TOP.tall, TOP.wide, M.dark, 0, top - TOP.tall / 2, 0)
  for (let i = 0; i < TOP.rib.count; i++) box(button, TOP.rib.thick, TOP.rib.proud * 2, TOP.wide - 0.001, M.steel, (i - (TOP.rib.count - 1) / 2) * TOP.rib.step, top, 0)
  cylinderY(seat, TOP.dot.radius, 0.004, M.shell, -TOP.dot.behind, -0.0012, 0, 12)
}

/** What frees the forend of a cocked gun: a tab under the left of the receiver, beside the trigger guard; how far from the trigger it is, its size, how far left its middle is, and how far it goes up, metres. */
const RELEASE = { front: 0.046, rear: -0.0305, long: 0.006, tall: 0.013, wide: 0.0056, under: 0.0085, left: 0.0092, up: 0.0025 } as const

export function buildActionRelease({ kit, group, parts, receiverHeight: hR }: RifleContext, triggerX: number, place: 'front' | 'rear'): void {
  const tab = kit.pivot(group, triggerX + RELEASE[place], -hR / 2, -RELEASE.left)
  tab.name = 'action-release'
  parts.actionRelease = { part: tab, rest: -hR / 2, up: RELEASE.up, under: RELEASE.under }
  kit.box(tab, RELEASE.long, RELEASE.tall, RELEASE.wide, kit.M.steel, 0, RELEASE.tall / 2 - RELEASE.under, 0)
}
