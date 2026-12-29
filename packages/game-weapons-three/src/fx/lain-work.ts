import type { AccessoryPlace } from './sidearm-accessories'
import type { SidearmActions } from './sidearm-actions'

/** Where a handgun is worked lying on the belly, from where it is standing: metres `up`, `across` to the other shoulder and `near` the body, and radians it leans over (`lean`), its muzzle is let down (`tip`) and turned toward the other hand (`yaw`). */
export interface LainWork {
  readonly up: number
  readonly across: number
  readonly near: number
  readonly lean: number
  readonly tip: number
  readonly yaw: number
}

/** How much of a muzzle turned down for the rounds to drop in is given up lying: the floor is there. */
export const LAIN_LEVELLED = 0.6

/**
 * Lying, the elbows are on the floor and the arms fold less: with the muzzle straight ahead the wrist of the working hand ran out of its range (the gun turned 34 degrees inside it at a reload) and
 * the other hand was 4 to 13 cm short of a piece it fits. Turned toward that hand both are there. Lower and further out on the slide (`slide`), or that forearm goes through the face; nothing nearer than leaves the head clear.
 */
const LAIN: Readonly<Record<AccessoryPlace | 'other' | 'slide' | 'check' | 'magazine' | 'racked' | 'cylinderR' | 'cylinderL' | 'checkL' | 'inspect', LainWork>> = {
  other: { up: -0.045, across: 0.03, near: -0.03, lean: 0.35, tip: 0, yaw: 0.4 },
  inspect: { up: 0.07, across: 0.03, near: -0.03, lean: 0.35, tip: 0, yaw: 0.4 },
  slide: { up: -0.02, across: 0.145, near: -0.015, lean: 0.2, tip: 0.4, yaw: 0.5 },
  check: { up: -0.02, across: 0.06, near: -0.06, lean: 0, tip: 0, yaw: 0.15 },
  magazine: { up: 0.12, across: 0.06, near: 0, lean: 0.35, tip: 0.2, yaw: 0.5 },
  racked: { up: 0, across: 0.09, near: 0.02, lean: 0.35, tip: 0.2, yaw: 0.4 },
  cylinderR: { up: -0.105, across: 0.036, near: -0.036, lean: -0.131, tip: 0.492, yaw: 0.339 },
  cylinderL: { up: 0.002, across: 0.13, near: -0.076, lean: -0.082, tip: 0.371, yaw: 0.587 },
  checkL: { up: -0.004, across: 0.062, near: -0.05, lean: 0.623, tip: 0.271, yaw: 0.197 },
  muzzle: { up: 0.16, across: 0.1, near: -0.01, lean: 0.35, tip: 0.25, yaw: 0.75 },
  rail: { up: 0, across: 0.12, near: -0.02, lean: 0.35, tip: 0, yaw: 0.5 },
  optic: { up: -0.05, across: 0.12, near: 0, lean: 0.35, tip: 0, yaw: 0.5 },
}
const TURNS = ['up', 'across', 'near', 'lean', 'tip', 'yaw'] as const satisfies readonly (keyof LainWork)[]

/** Where the action a gun is in is done lying, into `into`: a reload goes over from the magazine to the slide. */
export const lainWork = (actions: Pick<SidearmActions, 'active' | 'place' | 'racks'> | null, side: 'R' | 'L', isRevolver: boolean, into: Record<keyof LainWork, number>): LainWork => {
  const active = actions?.active
  if (active === 'reload' || active === 'reload_empty') {
    if (isRevolver) return side === 'R' ? LAIN.cylinderR : LAIN.cylinderL
    for (const turn of TURNS) into[turn] = LAIN.magazine[turn] + (LAIN.racked[turn] - LAIN.magazine[turn]) * actions!.racks
    return into
  }
  if (active === 'fit' || active === 'remove') return LAIN[actions!.place ?? 'rail']
  if (active === 'inspect') return LAIN.inspect
  if (active === 'check') return isRevolver ? (side === 'R' ? LAIN.cylinderR : LAIN.checkL) : LAIN.check
  return active === 'rack' || active === 'clear' ? LAIN.slide : LAIN.other
}
