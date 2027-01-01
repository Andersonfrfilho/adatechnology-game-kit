/**
 * How a long gun with a contract (`LONG_GUNS`) is shouldered: metres from the shoulder pocket (x right of the aim, y up, -z the aim, level) and radians. The stance is bladed, the butt on the skin in the
 * hollow under the collar bone, and the trunk leans the way the gun points and goes up and down with it: the shoulder and the comb come up to a head held level and forward, the neck does not fold down to them.
 * Found by search on the drawn body (both hands, both sexes, standing and walking crouched, the aim level, up and down): the head upright, the support elbow bent, the eye at the sights, the butt on the skin.
 */
export const LONG_GUN_STANCE = {
  blade: 0.99,
  /** How far the butt is in from the joint toward the breastbone, and ahead of it. */
  inward: -0.016,
  /** How far in it goes as the aim goes up, and out as it goes down (`BodyPlacement.pocket`). */
  sweeps: 0.016,
  ahead: 0.066,
  /** How high the bore runs over the pocket: the heel of the butt at the top of the shoulder, not over it. */
  boreAbove: 0.018,
  /** The share of the aim's pitch the hollow turns by, with the chest: the butt goes down and up with it, not into it. */
  folds: 0.36,
  shrug: 0.686,
  /** The shoulder of the support hand goes this share of its way forward with the arm: a short arm holds the forend with the elbow bent. */
  reaching: 0.9,
  lean: 0.785,
  /** The share of the lean that goes the way the gun points; the rest is over the belly, which is turned `blade` from it. */
  leanAlong: 0.48,
  /** The trunk bent this much more to the support side: the shoulder of the gun comes up to the face with it. */
  aside: -0.096,
  /** The share of the aim's pitch the trunk takes, bending the way the gun points. */
  leanPitch: 0.6125,
  /** How far behind the rear of the forend the middle of the support hand is. */
  handOnForend: 0,
  /** The support hand's turn under the forend, the fingers toward the muzzle, radians. */
  handSlant: 0.82,
  /** The eye this far over the line of the sights, with the cheek on the comb. */
  eyeAbove: 0.002,
  /** And this far to the support side of it: the cheek lies against the comb, not in it. */
  eyeAside: 0.0072,
}

/** The same body with the gun off the shoulder (worked, loaded, in a guard, on its sling): more upright and more turned, the stance `LONG_GUN_POSES` were found in. */
export const LONG_GUN_READY = { blade: 0.85, inward: 0.02, sweeps: 0, ahead: 0.055, boreAbove: 0.02, folds: 0, shrug: 0.5, lean: 0.2, reaching: 0, leanAlong: 0, aside: 0, leanPitch: 0.7, handOnForend: 0.025 } as const
/** The same lying on the belly, up on the elbows: the trunk is the floor's, not the gun's. A centimetre farther in, the butt went 24 mm into the breast. */
export const LONG_GUN_PRONE = { blade: 0.55, inward: 0.024, sweeps: 0, ahead: 0.085, boreAbove: 0.004, folds: 0, shrug: 0.2, lean: -0.15, reaching: 0, leanAlong: 0, aside: 0, leanPitch: 0, handOnForend: 0.08 } as const
/** The same while the elbows carry the body along: off the comb, under and beside the head that swings with them, and turned to the support arm, whose shoulder goes from ahead to behind. */
export const LONG_GUN_CRAWL = { ...LONG_GUN_PRONE, blade: 0.77, inward: -0.015, ahead: 0.015, boreAbove: -0.055 } as const
const READY_KEYS = Object.keys(LONG_GUN_READY) as readonly (keyof typeof LONG_GUN_READY)[]
/** The body is up this share of the way out of the shoulder: found by search, between the butt dragging through the breast (sooner) and the arm short of the forend (later). */
const READY_BY = 0.385

/**
 * How a long gun is held now: `LONG_GUN_STANCE` at the shoulder, `LONG_GUN_READY` off it. `feet`: how far off it the feet are, whose the turn of the stance is; what the body comes round over them
 * for the rest of `off` is given back, radians.
 */
export const createLongGunStanding = (): { readonly stood: typeof LONG_GUN_STANCE; /** `off`: 0 in the shoulder, 1 off it; `lain`: 0 up, 1 on the elbows. */ leave(off: number, lain: number, /** 0 the elbows still, 1 they carry the body along. */ crawling: number, feet?: number): number } => {
  const stood = { ...LONG_GUN_STANCE }
  return {
    stood,
    leave(off, lain, crawling, feet = off) {
      const share = Math.min(1, off / READY_BY)
      for (const key of READY_KEYS) {
        const up = LONG_GUN_STANCE[key] + (LONG_GUN_READY[key] - LONG_GUN_STANCE[key]) * share
        const down = LONG_GUN_PRONE[key] + (LONG_GUN_CRAWL[key] - LONG_GUN_PRONE[key]) * crawling
        stood[key] = up + (down - up) * lain
      }
      const turned = (LONG_GUN_STANCE.blade - LONG_GUN_READY.blade) * (share - Math.min(1, feet / READY_BY)) * (1 - lain)
      stood.blade += turned
      return turned
    },
  }
}

/** The kick of a round in the shoulder: the gun back and the muzzle up on the body, and what the trunk gives way by; how long it takes to its peak, seconds. The gun goes back with the trunk that gives: `back` is only what the flesh takes. */
export const LONG_GUN_KICK = { back: 0.015, rise: 0.17, give: 0.14, turn: 0.2, peak: 0.07 } as const

/** The gun while it is loaded, about its butt: lowered and drawn in, the muzzle up, turned so that the port under it (`tube`) or the one on its side (`port`) faces the support hand; radians and metres. `stands`: the
 * share of the way off the shoulder the body has gone when the gun is all the way there. The other gestures throw the butt clear of the pocket first and the body is up early under it (`READY_BY`); loading, the
 * butt stays by the pocket, which comes back 7 cm as the body stands up: up before the gun was off it, it carried the chest over the butt. So the body goes with the gun (from 0.5
 * the chest is over the butt again), and is still, 0.17 s on, before the hand closes on the first shell at 0.21 s: moved under it, the hand missed the loop.
 */
export const LONG_GUN_LOADING = { down: -0.02, ahead: 0.08, across: -0.069, yaw: -0.2, pitch: 0.2, tube: -0.3, stands: 0.42 } as const
/**
 * The same for a gun fed by magazines, whose hand goes to a magazine under the gun and not to a port: lower and farther out, off the shoulder. Found by search on the drawn body, right- and left-handed: with the pose of the pumps the
 * elbow of that hand went 11 cm over its shoulder and the stock 5 cm into the chest.
 */
export const FED_GUN_LOADING = { down: 0.088, ahead: 0.133, across: -0.077, yaw: 0.132, pitch: 0.041, tube: -0.33 } as const
/** The same while the chamber is looked into with the bolt held a little open: turned to have the port, on the right of the gun, under the eyes of either hand. Found by search on the drawn body of a man and of a woman: both hands on their places, the elbows under the shoulders, nothing of the gun in the body. */
/** The share of the way at which it is out there, inverted, and the one from which it turns. */
export const CHECK_CLEARS = 1.8, CHECK_TURNS = 0.3
export const FED_GUN_CHECK = {
  outside: {
    R: { down: 0.104, ahead: 0.038, across: -0.047, yaw: 0.659, pitch: 0.084, tube: 1.037 },
    L: { down: 0.12, ahead: 0.011, across: -0.201, yaw: 0.053, pitch: 0.049, tube: -0.537 },
  },
  view: {
    R: { down: 0.067, ahead: 0.006, across: -0.01, yaw: 0.279, pitch: 0.118, tube: 1.538 },
    L: { down: -0.014, ahead: 0.127, across: -0.262, yaw: 0.454, pitch: 0.052, tube: -0.272 },
  },
} as const

/**
 * Where the gun goes off the shoulder for what is done with it, about the hand on the grip, from where it is shouldered: metres `across` toward the support side, `up` and `ahead`; radians the muzzle turned
 * `yaw` toward the support side and `pitch` up, and `roll` about the barrel, positive with the ejection side up.
 */
export interface LongGunPose {
  readonly across: number
  readonly up: number
  readonly ahead: number
  readonly yaw: number
  readonly pitch: number
  readonly roll: number
  /** Where it goes by on the way out of the pocket and back into it, `LONG_GUN_CLEAR` when left out. */
  readonly clear?: Omit<LongGunPose, 'clear'>
}

/**
 * The butt comes off the shoulder before the gun is turned, and goes back into it straight: the pose (`LongGunPose`) at the end of the way out of the pocket, and the shares of the leg to or from the shoulder
 * taken by that straight move (`straight`) and left before the turn starts, or after it ends (`hold`).
 */
export const LONG_GUN_CLEAR = { across: 0.015, up: 0.117, ahead: 0.197, yaw: 0.675, pitch: 0.508, roll: -0.4, straight: 0.95, hold: 0.05 }

/**
 * The butt stroke's own way out of the pocket: the butt is taken off the chest before the gun turns about the grip, without carrying it as far ahead as the other gestures do (a short body's support arm ends there).
 */
export const LONG_GUN_WHIP_CLEAR = { across: -0.04, up: 0.05, ahead: 0.04, yaw: 0.25, pitch: -0.1, roll: 0, straight: 0.95, hold: 0.203 }

/**
 * How a gesture whose stroke brings the support arm back before the chest gives way to what is worn there, for each metre a plate carrier and what is on it stand off (`HoldFrame.bulk`; turns in radians a metre):
 * the gun goes toward the support side, or that arm ends before the fore-end does.
 */
export const LONG_GUN_OVER_VEST: { readonly [gesture in string]?: { readonly across: number; readonly ahead: number; readonly pitch: number; readonly roll: number } } = {
  rack: { across: 0.6, ahead: 0, pitch: 0, roll: 0 },
  check: { across: 0.4, ahead: 0, pitch: 0, roll: 0 },
}

/** Found by search on the drawn body: both hands where the gun asks for them, the hand on the grip closed on it, the side looked at in sight from its own eyes too, nothing inside the trunk, the head or the arms: past some 40 degrees of flexion of the wrist of the grip the stock is in that forearm. `ejection`/`loading`: the side of the receiver turned to the eyes; `drawn`/`struck`: the butt drawn back and driven ahead. */
export const LONG_GUN_POSES: Record<'ejection' | 'loading' | 'check' | 'rack' | 'press' | 'pressOwn' | 'drawn' | 'struck' | 'high' | 'low', LongGunPose> = {
  ejection: { across: -0.053, up: -0.052, ahead: -0.009, yaw: 0.073, pitch: 0.752, roll: 0.856, clear: { across: 0.046, up: 0.125, ahead: 0.21, yaw: 0.428, pitch: 0.589, roll: -0.293 } },
  // the other side of the receiver: by its own way out of the pocket, or the stock goes through the forearm of the grip
  loading: { across: -0.074, up: -0.147, ahead: 0.048, yaw: -0.083, pitch: 0.289, roll: -0.262, clear: { across: 0.045, up: 0.015, ahead: 0.128, yaw: 0.69, pitch: 0.283, roll: -0.05 } },
  check: { across: -0.053, up: -0.052, ahead: -0.009, yaw: 0.073, pitch: 0.752, roll: 0.856, clear: { across: 0.046, up: 0.125, ahead: 0.21, yaw: 0.428, pitch: 0.589, roll: -0.293 } },
  // by its own way too: along the others', a woman's support arm ends up to 72 mm short of the forend as it is drawn from her own eyes
  rack: { across: -0.047, up: -0.021, ahead: 0.01, yaw: 0.214, pitch: 0.521, roll: 0.687, clear: { across: 0.085, up: 0.146, ahead: 0.149, yaw: 0.535, pitch: 0.374, roll: -0.412 } },
  // the muzzle across to the support side and down, the switch near the support hand
  press: { across: 0, up: -0.08, ahead: 0, yaw: 0.5, pitch: 0, roll: 0 },
  // on the support hand's own side: farther out, that side turned up to the hand and the eyes
  pressOwn: { across: 0, up: -0.12, ahead: 0.08, yaw: 0.5, pitch: 0, roll: 0.5 },
  // the guards: the muzzle up before the chest, no steeper than the wrist of the grip bends (past it the arm went from one posture to another and the hand off the grip, running), and the butt kept in the shoulder with the muzzle at the ground (lower or nearer, the support arm is pressed into what is worn at the ribs)
  high: { across: 0, up: -0.06, ahead: 0.02, yaw: 0.25, pitch: 0.7, roll: 0.1 },
  low: { across: 0.011, up: 0.05, ahead: 0.13, yaw: 0.05, pitch: -0.45, roll: 0 },
  drawn: { across: -0.25, up: -0.26, ahead: 0.07, yaw: 0.77, pitch: 1.01, roll: 0.71 },
  struck: { across: 0.21, up: 0.02, ahead: -0.01, yaw: 2.42, pitch: 0.83, roll: 0.96 },
}

const mirrored = (pose: LongGunPose): LongGunPose => {
  const clear = pose.clear ?? LONG_GUN_CLEAR
  return { ...pose, roll: -pose.roll, clear: { ...clear, roll: -clear.roll } }
}
/**
 * The same with the gun in the left shoulder, `roll` with the ejection side up too. The port is on the right of the gun whichever hand is on the grip: for a left-hander it is on the side away from that hand, and the gun is
 * turned to it as a right-hander turns it to the other side.
 */
export const LONG_GUN_LEFT_POSES: Record<'ejection' | 'loading' | 'check' | 'rack', LongGunPose> = {
  // by its own way, and not the mirrored one: with the port up a woman's chest is where the toe of the butt goes by, out of the pocket and on to the other side
  ejection: { across: -0.11, up: -0.162, ahead: 0.054, yaw: -0.082, pitch: 0.334, roll: 0.224, clear: { across: 0.123, up: 0.054, ahead: 0.139, yaw: 0.555, pitch: 0.174, roll: -0.059 } },
  loading: mirrored(LONG_GUN_POSES.ejection),
  check: { ...mirrored(LONG_GUN_POSES.loading), clear: { across: 0.044, up: -0.002, ahead: 0.135, yaw: 0.621, pitch: 0.098, roll: -0.1 } },
  rack: { across: 0.04, up: 0.016, ahead: 0.006, yaw: 0.134, pitch: 0.728, roll: -0.341, clear: { across: -0.216, up: -0.018, ahead: 0.202, yaw: 0.354, pitch: 0.862, roll: -0.379 } },
}

/**
 * A gun held by a pistol grip as it is looked over, the side of the hand on the grip turned up to the eyes (`own`) and the other one (`far`); `roll` positive with that hand's own side up. The poses of `LONG_GUN_POSES` are of a hand
 * that comes along the wrist of a stock: with them the wrist of one round a pistol grip is 25 degrees short of the turn, and the fingers stand open beside it. Found by search on the drawn body, men and women, over every gun the hands work: both wrists inside their ranges, that side turned to the eyes, the hands under the mouth, nothing in the trunk or the head.
 */
export const GRIP_LOOKS: Record<'under' | 'post' | 'fitted', Record<'outside' | 'view', Record<'own' | 'far', LongGunPose>>> = {
  // the support hand under the handguard
  under: {
    outside: {
      own: { across: -0.03, up: -0.052, ahead: -0.059, yaw: 0.866, pitch: 0.436, roll: 1.029 },
      far: { across: -0.044, up: -0.204, ahead: 0.099, yaw: -0.123, pitch: 0.466, roll: -0.773 },
    },
    // before its own eyes, which stay on the way ahead: that side of the receiver in the view
    view: {
      own: { across: 0.105, up: -0.02, ahead: -0.01, yaw: 0.6, pitch: 0.56, roll: 1.05 },
      far: { across: 0.096, up: -0.057, ahead: 0.114, yaw: 0.526, pitch: 0.286, roll: -0.253 },
    },
  },
  // the support hand round a grip that hangs: its wrist turns with the gun
  post: {
    outside: {
      own: { across: 0.104, up: 0.035, ahead: -0.083, yaw: 0.551, pitch: 0.629, roll: 1.13 },
      far: { across: -0.02, up: -0.116, ahead: 0.187, yaw: -0.048, pitch: 0.521, roll: -0.695 },
    },
    view: {
      own: { across: 0.057, up: -0.081, ahead: -0.079, yaw: 0.18, pitch: 0.756, roll: 0.894 },
      far: { across: 0.007, up: -0.182, ahead: 0.061, yaw: 0.059, pitch: 0.649, roll: -0.432 },
    },
  },
  // round one fitted under a handguard, farther ahead
  fitted: {
    outside: {
      own: { across: 0.065, up: 0.031, ahead: -0.085, yaw: 1.129, pitch: 0.407, roll: 1.124 },
      far: { across: -0.014, up: -0.158, ahead: 0.126, yaw: 0.078, pitch: 0.227, roll: -0.633 },
    },
    view: {
      own: { across: 0.099, up: -0.022, ahead: -0.085, yaw: 0.907, pitch: 0.755, roll: 0.445 },
      far: { across: 0.029, up: -0.216, ahead: -0.053, yaw: 0.262, pitch: 0.737, roll: -0.794 },
    },
  },
}
