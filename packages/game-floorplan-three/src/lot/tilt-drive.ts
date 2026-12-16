/**
 * The opener of a tilt-up gate as the common Brazilian one is built: on each pillar an upright with a counterweight inside, its steel cable running over a
 * pulley at the top to the leaf; on side `b` a motor with a threaded spindle that turns, and the nut on it, which drags the leaf by a rigid arm. The open leaf
 * turns on an axle in each pillar and is held where the nut stopped (a screw does not run back). The weights only take a little of its load off the motor: they
 * are far lighter than the leaf, so the spindle, its arm and its pin on side `b` carry what is left.
 *
 * Depths are metres into the lot from the leaf's plane (`z = v + sd * depth`); heights are house heights.
 */
export const TILT_DRIVE = {
  /** The pin on the leaf the cable and the arm take it by: how far into the lot, and how far below the leaf's top. */
  pin: 0.17,
  pinDrop: 0.6,
  /** The spindle's depth and the arm's length, pin to pin. */
  screw: 0.25,
  arm: 0.75,
  /** Beside the opening, over the pillar (nothing of it narrows the way through): the cable and its upright, the arm, the spindle. */
  cableAside: 0.035,
  armAside: 0.075,
  screwAside: 0.13,
  /** The pulley's axle above the leaf's height, and the cable's two falls, to the pin and to the weight. */
  pulleyAbove: 0.07,
  cableFront: 0.17,
  cableBack: 0.12,
  /** The counterweight with the gate closed (it goes down as the leaf goes up). */
  weightTop: 1.45,
  weightHeight: 0.45,
  /** A turn of the thread, metres of the nut's travel. */
  pitch: 0.08,
} as const

export const TILT_DRIVE_SIDES = ['a', 'b'] as const
export type TiltDriveSide = (typeof TILT_DRIVE_SIDES)[number]

/** The moving parts of each side: the screw and what runs on it are on side `b` only. */
export type TiltDrivePart = 'cable' | 'drop' | 'weight' | 'screw' | 'nut' | 'arm'
export const tiltDriveParts = (side: TiltDriveSide): readonly TiltDrivePart[] => (side === 'a' ? ['cable', 'drop', 'weight'] : ['cable', 'drop', 'weight', 'screw', 'nut', 'arm'])

/** How a moving part stands at `t`: shifted from where it was drawn, turned about its pivot, stretched along itself. */
export interface PieceMotion {
  at?: readonly [number, number, number]
  rx?: number
  ry?: number
  sy?: number
}

export interface TiltDrive {
  /** Where the nut and the arm's lower pin stand with the gate closed, and open. */
  nut: readonly [number, number]
  /** The pivot (height, depth) each moving part is drawn round, and its pose at `t` (0 closed, 1 open). */
  part(part: TiltDrivePart): { pivot: readonly [number, number]; move: (t: number) => PieceMotion }
}

/** The kinematics of a gate of leaf height `height` turning a quarter turn on an axle at `axle`; `sd` is the z sense into the lot. */
export function tiltDrive(height: number, axle: number, sd: number): TiltDrive {
  const D = TILT_DRIVE, below = height - D.pinDrop - axle, pulley = height + D.pulleyAbove
  const pinAt = (t: number): [number, number] => {
    const turn = (t * Math.PI) / 2, c = Math.cos(turn), s = Math.sin(turn)
    return [axle + below * c + D.pin * s, -below * s + D.pin * c]
  }
  const nutAt = (t: number): number => {
    const [y, depth] = pinAt(t)
    return y - Math.sqrt(D.arm ** 2 - (depth - D.screw) ** 2)
  }
  const fall = (t: number): [number, number] => {
    const [y, depth] = pinAt(t)
    return [y - pulley, depth - D.cableFront]
  }
  const closed = nutAt(0), taut = Math.hypot(...fall(0)), hang = pulley - D.weightTop
  const paid = (t: number): number => taut - Math.hypot(...fall(t))
  const rise = (t: number): PieceMotion => ({ at: [0, nutAt(t) - closed, 0] })
  return {
    nut: [closed, nutAt(1)],
    part(part) {
      switch (part) {
        case 'cable': return { pivot: [pulley, D.cableFront], move: (t) => { const [dy, depth] = fall(t); return { rx: Math.atan2(-sd * depth, -dy), sy: Math.hypot(dy, depth) / taut } } }
        case 'drop': return { pivot: [pulley, D.cableBack], move: (t) => ({ sy: (hang + paid(t)) / hang }) }
        case 'weight': return { pivot: [D.weightTop, D.cableBack], move: (t) => ({ at: [0, -paid(t), 0] }) }
        case 'screw': return { pivot: [closed, D.screw], move: (t) => ({ ry: (2 * Math.PI * (nutAt(t) - closed)) / D.pitch }) }
        case 'nut': return { pivot: [closed, D.screw], move: rise }
        case 'arm': return { pivot: [closed, D.screw], move: (t) => { const [y, depth] = pinAt(t); return { ...rise(t), rx: Math.atan2(sd * (depth - D.screw), y - nutAt(t)) } } }
      }
    },
  }
}
