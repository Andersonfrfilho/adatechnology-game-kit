/**
 * The opener of a tilt-up gate as the common Brazilian one is built: on each pillar an upright with a counterweight inside, its steel cable running over a
 * pulley at the top to the leaf; on side `b` a motor with a threaded spindle that turns, and the nut on it, which drags the leaf by a rigid arm. The open leaf
 * turns on an axle in each pillar. The weights are sized for the leaf (what they give going down is what the leaf takes going up), so the motor only overcomes
 * the friction and the difference along the way, and the nut holds the leaf where it stopped (a screw does not run back).
 *
 * The cable takes the leaf by a lug far below the axle and runs to a pulley on an arm into the lot, where the lug ends up: that gives the weights a travel
 * about the size of the way the leaf opens, without which no weight that fits in the upright balances it.
 *
 * Depths are metres into the lot from the leaf's plane (`z = v + sd * depth`); heights are house heights.
 */
export const TILT_DRIVE = {
  /** The pin on the leaf the arm takes it by: how far into the lot, and how far below the leaf's top. */
  pin: 0.17,
  pinDrop: 0.6,
  /** The spindle's depth and the arm's length, pin to pin. */
  screw: 0.25,
  arm: 0.75,
  /** Beside the opening, over the pillar (nothing of it narrows the way through): the cable and its upright, the arm, the spindle. */
  cableAside: 0.035,
  /** The front fall of the cable runs beside the upright, not through the weight in it. */
  lugAside: 0.002,
  armAside: 0.075,
  screwAside: 0.13,
  /** The cable's lug on the leaf: how far into the lot (clear of the pillar, half 0.13 deep) and how far below the leaf's top. */
  lug: 0.15,
  lugDrop: 0.85,
  /** The pulleys' axles above the leaf's height, and the depths of the cable's two falls: to the lug (the end of the arm) and to the weight (the upright). */
  pulleyAbove: 0.2,
  cableFront: 0.95,
  cableBack: 0.18,
  /** The counterweight with the gate closed (it goes down as the leaf goes up), a steel bar of this section; its height comes from the mass it needs. */
  weightTop: 1.95,
  weightWide: 0.048,
  weightDeep: 0.14,
  /** The mass of the leaf the weights are sized for (kg): what the destruction world gives the leaf of a gate. */
  leafMass: 80,
  /** A turn of the thread, metres of the nut's travel. */
  pitch: 0.08,
} as const

export const TILT_DRIVE_SIDES = ['a', 'b'] as const
export type TiltDriveSide = (typeof TILT_DRIVE_SIDES)[number]

/** The front fall of the cable, in lengths from the pulley down: a slanted wire drawn as one piece would collide as the whole box around it. */
export const TILT_DRIVE_CABLE = ['cable0', 'cable1', 'cable2', 'cable3'] as const

/** The moving parts of each side: the screw and what runs on it are on side `b` only. */
export type TiltDrivePart = (typeof TILT_DRIVE_CABLE)[number] | 'drop' | 'weight' | 'screw' | 'nut' | 'arm'
export const tiltDriveParts = (side: TiltDriveSide): readonly TiltDrivePart[] => (side === 'a' ? [...TILT_DRIVE_CABLE, 'drop', 'weight'] : [...TILT_DRIVE_CABLE, 'drop', 'weight', 'screw', 'nut', 'arm'])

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
  /** Each side's counterweight: its mass (kg) and the height of the bar (m). */
  weight: { mass: number; height: number }
  /** The length of the front fall with the gate closed, as it is drawn (it hangs straight until posed). */
  taut: number
  /** The pivot (height, depth) each moving part is drawn round, and its pose at `t` (0 closed, 1 open). */
  part(part: TiltDrivePart): { pivot: readonly [number, number]; move: (t: number) => PieceMotion }
}

/** kg/m3 of the bar the counterweights are cut from. */
const STEEL_DENSITY = 7850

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
  const lugBelow = height - D.lugDrop - axle
  const fall = (t: number): [number, number] => {
    const turn = (t * Math.PI) / 2, c = Math.cos(turn), s = Math.sin(turn)
    return [axle + lugBelow * c + D.lug * s - pulley, -lugBelow * s + D.lug * c - D.cableFront]
  }
  const closed = nutAt(0), taut = Math.hypot(...fall(0)), hang = pulley - D.weightTop
  const paid = (t: number): number => taut - Math.hypot(...fall(t))
  const rise = (t: number): PieceMotion => ({ at: [0, nutAt(t) - closed, 0] })
  // the middle of the leaf comes up half its height, to the axle; each of the two weights gives half of that energy over its travel
  const mass = (D.leafMass * (height / 2)) / (2 * paid(1))
  const weight = { mass, height: mass / (STEEL_DENSITY * D.weightWide * D.weightDeep) }
  return {
    nut: [closed, nutAt(1)],
    weight,
    taut,
    part(part) {
      switch (part) {
        case 'cable0':
        case 'cable1':
        case 'cable2':
        case 'cable3': return { pivot: [pulley, D.cableFront], move: (t) => { const [dy, depth] = fall(t); return { rx: Math.atan2(-sd * depth, -dy), sy: Math.hypot(dy, depth) / taut } } }
        case 'drop': return { pivot: [pulley, D.cableBack], move: (t) => ({ sy: (hang + paid(t)) / hang }) }
        case 'weight': return { pivot: [D.weightTop, D.cableBack], move: (t) => ({ at: [0, -paid(t), 0] }) }
        case 'screw': return { pivot: [closed, D.screw], move: (t) => ({ ry: (2 * Math.PI * (nutAt(t) - closed)) / D.pitch }) }
        case 'nut': return { pivot: [closed, D.screw], move: rise }
        case 'arm': return { pivot: [closed, D.screw], move: (t) => { const [y, depth] = pinAt(t); return { ...rise(t), rx: Math.atan2(sd * (depth - D.screw), y - nutAt(t)) } } }
      }
    },
  }
}
