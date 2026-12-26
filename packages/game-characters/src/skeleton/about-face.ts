import type { PosedSkeleton, Skeleton } from './skeleton'
import { createPosedSkeleton, multiply, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import { PRONE_RULES } from './prone-stance'
import { createPlantedLegs, turn } from './strike-stoop'

/**
 * The about-face of a body that aims (owner, 2026-12-25): back pressed twice turns it half round, the weapon drawn in to its guard meanwhile. Two parts, none of which knows a weapon, a key or a camera:
 * - `createAboutFace`: when it starts, how far the view, the trunk and the hips have turned, and while which the weapon is in its guard; the caller turns the view and holds the weapon;
 * - `createAboutFaceBody`: the pose of it: the head ahead of the trunk, the trunk ahead of the hips, and the feet round in three steps, the one that stands turning on its ball.
 * The numbers are CHOSEN, one object (`ABOUT_FACE`) a game or a weapon patches.
 */

/** From when to when a part moves, shares of the whole. */
export type AboutFaceSpan = { readonly from: number; readonly to: number }
export type AboutFaceRules = {
  /** Two presses this close (seconds) are a double press. */
  readonly doubleTap: number
  /** The whole turn, seconds. */
  readonly seconds: number
  /** The view leads, the trunk follows and the hips come last. */
  readonly view: AboutFaceSpan
  readonly trunk: AboutFaceSpan
  readonly hips: AboutFaceSpan
  /** The weapon is in its guard from the start until this share. */
  readonly guardUntil: number
  /** The farthest the head is turned from the trunk, degrees. */
  readonly headMost: number
  /** When the feet change over: the outer foot steps round in front, the inner one to its place, the outer one to its own. */
  readonly steps: readonly [number, number, number, number]
  /** How far the pelvis goes down over the open legs, and how much more each time a foot takes the weight, shares of its height standing; how high a foot goes, metres of a body whose hips are at `HIPS_AT`. */
  readonly dip: number
  readonly sink: number
  readonly lift: number
}

export const ABOUT_FACE: AboutFaceRules = {
  doubleTap: PRONE_RULES.doubleTap,
  seconds: 1.05,
  view: { from: 0.08, to: 0.73 },
  trunk: { from: 0.14, to: 0.79 },
  hips: { from: 0.18, to: 0.85 },
  guardUntil: 0.78,
  headMost: 55,
  steps: [0.15, 0.4, 0.65, 0.88],
  dip: 0.045,
  sink: 0.016,
  lift: 0.055,
}

/** Behind a shield the eyes go with the trunk that carries it: they look through its view port, and ahead of it they would have the plate between them and the gun past its edge. */
export const VIEW_BEHIND_SHIELD: AboutFaceSpan = ABOUT_FACE.trunk

/** 0 to 1 with no speed and no push at either end. */
const eased = (share: number): number => {
  const u = Math.min(1, Math.max(0, share))
  return u * u * u * (u * (u * 6 - 15) + 10)
}
/** How high a step from `from` to `to` has a foot, 0 to 1. */
const hop = (share: number, from: number, to: number): number => {
  const u = to > from ? Math.min(1, Math.max(0, (share - from) / (to - from))) : 0
  return Math.sin(Math.PI * u) ** 2
}
const partOf = (span: AboutFaceSpan, share: number): number => eased((share - span.from) / (span.to - span.from))

export type AboutFace = {
  /** Back is pressed at `now` (seconds, any clock); `allowed`: the body could turn now (both presses of a pair ask for it). True: the turn starts, to `side` (1 left, -1 right). One going on is not started over. `view`: when the eyes turn in this one, if not as the rules say. */
  press(now: number, allowed: boolean, side: 1 | -1, view?: AboutFaceSpan): boolean
  /** One step; answers how much to turn the view by, radians: half a turn in all, whatever the frames. */
  step(dt: number): number
  /** The feet take this long (seconds) to come under the body before the first step: no less than the rules give them, and the whole turn is that much longer. Said as it starts. */
  gather(seconds: number): void
  cancel(): void
  readonly active: boolean
  /** The share of the turn gone. */
  readonly share: number
  /** Seconds since it started, and how much of the gathering of the feet is behind, 0 to 1. */
  readonly elapsed: number
  readonly gathered: number
  readonly side: 1 | -1
  /** The weapon is to be in its guard. */
  readonly guarding: boolean
  /** How far each has turned, radians, positive to the left. */
  readonly view: number
  readonly trunk: number
  readonly hips: number
}

export const createAboutFace = (rules: AboutFaceRules = ABOUT_FACE): AboutFace => {
  let share = 1
  let side: 1 | -1 = 1
  let eyes = rules.view
  let pressedAt = -Infinity
  const [firstStep] = rules.steps
  const shortest = firstStep * rules.seconds
  let elapsed = 0, gathering = shortest
  /** The share at `elapsed`: a longer gathering starts slower and hands over at the pace of the rest. */
  const shareNow = (): number => (elapsed < gathering ? firstStep * (elapsed / gathering) ** (gathering / shortest) : Math.min(1, firstStep + (elapsed - gathering) / rules.seconds))
  const turned = (span: AboutFaceSpan): number => side * Math.PI * partOf(span, share)
  return {
    press(now, allowed, toward, view = rules.view) {
      if (share < 1) return false
      const isPair = now - pressedAt <= rules.doubleTap
      pressedAt = allowed && !isPair ? now : -Infinity
      if (!isPair || !allowed) return false
      share = elapsed = 0
      gathering = shortest
      side = toward
      eyes = view
      return true
    },
    step(dt) {
      if (share >= 1) return 0
      const before = turned(eyes)
      elapsed += dt
      share = shareNow()
      return turned(eyes) - before
    },
    gather(seconds) {
      gathering = Math.max(shortest, seconds)
    },
    cancel() {
      share = 1
      pressedAt = -Infinity
    },
    get active() {
      return share < 1
    },
    get share() {
      return share
    },
    get elapsed() {
      return elapsed
    },
    get gathered() {
      return Math.min(1, elapsed / gathering)
    },
    get side() {
      return side
    },
    get guarding() {
      return share < rules.guardUntil
    },
    get view() {
      return turned(eyes)
    },
    get trunk() {
      return turned(rules.trunk)
    },
    get hips() {
      return turned(rules.hips)
    },
  }
}

// ---- the body ---------------------------------------------------------------------------------------------------------------------------------------------------------------

const DEG = Math.PI / 180
/** The hips' height the metres below were chosen on; another body's go by its own. */
const HIPS_AT = 0.938
/**
 * How the feet go round, standing and crouched (`WALKS`), metres and degrees; found by a search over them for no joint past its range at any instant, on both sexes, the feet farther than 9 cm from each
 * other's middle line and none faster than 4.1 m/s:
 * - `across`: where the outer foot comes down in front of the inner one, its ball from that one's (to the inner side, and ahead), and how far out round its toes it goes on the way there;
 * - `landsAhead`, `leavesBehind`: a foot lands turned that much farther than the hips are then, and is that far behind them when it leaves the floor again;
 * - `sway`: how far the pelvis goes over the foot that stands;
 * - `round`: the inner foot goes back first and across after, as the hip it hangs from comes round, shares of its step;
 * - `ahead`: the feet are this much farther ahead than at rest, under bent knees; `height`: the hips are no lower than this share of their height standing, for the legs to open and cross.
 */
const WALKS = {
  standing: { across: { aside: 0.005, ahead: 0.159, round: 0.075, late: 0.35 }, landsAhead: 22.6, leavesBehind: 4.8, sway: { aside: 0.06, ahead: 0.014 }, round: { back: 0.865, across: 0.42 }, ahead: 0, height: 1 },
  crouched: { across: { aside: -0.114, ahead: 0.058, round: 0.062, late: 0.35 }, landsAhead: 13.3, leavesBehind: 0, sway: { aside: 0.004, ahead: 0.047 }, round: { back: 0.606, across: 0.17 }, ahead: 0.041, height: 0.84 },
} as const
/**
 * The feet are brought to their places under the body first (a stride was going on): the outer one if the start caught it in the air, higher than `IN_THE_AIR` metres, or left behind by the way the body goes
 * (`LEFT_BEHIND` metres), or by a kneel (`KNELT`), and then the inner one, never both off the floor. From this far off, metres, a foot is lifted as high as in a step, nearer less.
 */
const IN_THE_AIR = 0.012, LEFT_BEHIND = 0.2, KNELT = 0.6
/** Lower than this, metres, a foot in the air is about to land by itself: one left behind goes first. */
const LANDING = 0.03
/** The outer foot, which steps again at once, lands no farther than this from its place, metres. */
const LANDS_WITHIN = 0.2
const STRIDES_FROM = 0.06
/** The gathering lasts what these ask, metres a second at their fastest: the foot brought in, and the pelvis brought up or down. */
const GATHER_AT = { foot: 4, pelvis: 1.3 } as const
/** A foot in the air takes this long to come down, at the least, seconds. */
const LEAST_LANDING = 0.08
/** The fastest `eased` goes, over its mean. */
const EASED_PEAK = 1.875
/** A body that walked goes on by itself for this long, slowing down, and comes back over its feet, seconds. */
const CARRIED_FOR = 0.25
/** It stops on bent knees: this much lower, metres, going at `from` metres a second or faster, within `within` seconds; up again as the first step ends. */
const BRAKES = { down: 0.055, from: 1, within: 0.13 } as const
/** The share of the turn over which the pelvis goes from over one foot to over the other. */
const CROSSES_IN = 0.2
/** The pelvis is lowest this long after a foot lands, and goes down and up again within this on either side, shares of the turn. */
const SINKS = { after: 0.02, within: 0.1 } as const
/** No leg is asked to be longer than this share of its length while the feet go round: a knee that locks and lets go again is thrown. `NEAR`, metres: how gently the body goes down for it. */
const LEG_MOST = 0.985
const NEAR = 0.012
/** A foot turning on its ball has its heel up by this much, radians. */
const HEEL_UP = 0.12
/** One about to leave the floor has it up by this, from and until this share of the turn round that moment. */
const TOE_OFF = { up: 0.45, within: 0.11 } as const
/** One far behind its hip stands on its toes: up by this, radians, from `far` metres on. */
const TRAILS = { up: 0.5, far: 0.32 } as const
/** The neck's share of the head's turn. */
const NECK_SHARE = 0.64
/** The chest's share of what the trunk turns from the hips. */
const CHEST_SHARE = 0.8

export type AboutFaceBody = {
  /**
   * A turn to `side` starts from the pose `drawn` (its root where it is drawn: `PosedSkeleton.angles`), upright or on a knee, going `velocity` (its own frame, metres a second: x to its left, z ahead). `crouched`:
   * it turns bent. Answers the seconds the feet and the pelvis need to be where the turn starts from (`AboutFace.gather`).
   */
  begin(drawn: Float64Array, side: 1 | -1, crouched: boolean, velocity?: { readonly x: number; readonly z: number }): number
  /** Lays the turn on `pose`, the body's root turned as the trunk is and at the height it asks (`poseSkeleton` with `stand` false). No allocation. */
  lay(pose: Float64Array, face: Pick<AboutFace, 'share' | 'elapsed' | 'gathered' | 'side' | 'view' | 'trunk' | 'hips'>): void
}

export const createAboutFaceBody = (skeleton: Skeleton, rules: AboutFaceRules = ABOUT_FACE): AboutFaceBody => {
  const { reference, slot, axis } = skeleton
  const joint = (id: string): number => skeleton.index.get(id)!
  const pelvis = joint('pelvis')
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const toes = Int32Array.of(joint('toesL'), joint('toesR')), ankles = Int32Array.of(joint('ankleL'), joint('ankleR')), knees = Int32Array.of(joint('kneeL'), joint('kneeR'))
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton), now = createPosedSkeleton(skeleton)
  const twist = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'].map((id) => poseSlot(skeleton, id, 'twist'))
  const ways = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'].map((id) => axis[joint(id) * 9 + 7]!)
  /** What the trunk of a crouched body starts from, and leaves for the pose it is laid over as the feet gather (the neck there looks ahead over that trunk): the slots from the pelvis to the chest. */
  const trunk = ['pelvis', 'lumbar', 'thoracic'].flatMap((id) => Array.from({ length: skeleton.slotCount[joint(id)]! }, (_, k) => slot[joint(id)]! + k))
  const kept = new Float64Array(trunk.length)
  const scale = skeleton.measures.hipHeight / HIPS_AT
  const raise = new Float64Array(2), pivot = new Float64Array(2)
  /** Each foot as the turn found it: its ball (x, height over its rest, z), its yaw, its toes' bend, its ankle's two angles and how much lower its heel is than its ball; and the pelvis' height, place and speed. */
  const BALL_X = 0, BALL_UP = 1, BALL_Z = 2, YAW = 3, TOES = 4, ANKLE_A = 5, ANKLE_B = 6, ON_HEEL = 7, FIELDS = 8
  const found = new Float64Array(FIELDS * 2)
  /** What each foot and each shank had besides that yaw: the foot tipped, the knee out. */
  const tipped = new Float64Array(8), out = new Float64Array(8), part = new Float64Array(4), upright = new Float64Array(4)
  let height = 0, foundX = 0, foundZ = 0, goingX = 0, goingZ = 0, speed = 0
  let isFresh = false, isCrouched = false
  /** The share of the gathering over which the outer foot lands; 0: it stands. */
  let landsBy = 0
  /** How much of its way to its place it goes to land. */
  let lands = 0
  const legs = [0, 1].map((k) => Math.hypot(...[0, 1, 2].map((i) => skeleton.offset[knees[k]! * 3 + i]!)) + Math.hypot(...[0, 1, 2].map((i) => skeleton.offset[ankles[k]! * 3 + i]!)))
  const ankleAt = new Float64Array(3)
  /** How much lower the pelvis has to be, posed in `body`, for both legs to reach their feet in `base`, their heels up by `raise`. (`Math.hypot` would box its numbers: a frame uses `sqrt`.) */
  let farAsFound = 0
  const tooFar = (body: PosedSkeleton): number => {
    let most = 0
    for (let k = 0; k < 2; k++) {
      const h = hips[k + 1]! * 3, at = toes[k]! * 3
      part[0] = Math.sin(raise[k]! / 2)
      part[1] = part[2] = 0
      part[3] = Math.cos(raise[k]! / 2)
      multiply(upright, base.orientation, ankles[k]! * 4, part, 0, 0)
      turn(ankleAt, 0, upright, 0, skeleton.offset, at)
      upright[0] = upright[2] = 0
      const x = base.position[at]! - ankleAt[0]! - body.position[h]!, z = base.position[at + 2]! - ankleAt[2]! - body.position[h + 2]!
      const by = body.position[h + 1]! - (base.position[at + 1]! - ankleAt[1]!) - Math.sqrt(Math.max(0, (legs[k]! * LEG_MOST) ** 2 - x * x - z * z))
      const less = (by + Math.sqrt(by * by + NEAR * NEAR)) / 2
      most = Math.sqrt(most * most + less * less)
    }
    return most
  }
  /** `into` at `o`: `whole` with the turn by `yaw` about the upright taken off its left. */
  const without = (into: Float64Array, o: number, whole: Float64Array, at: number, yaw: number): void => {
    upright[1] = -Math.sin(yaw / 2)
    upright[3] = Math.cos(yaw / 2)
    multiply(into, upright, 0, whole, at, o)
  }
  /** `base.orientation` at `at`: `left` of what was found besides the yaw, turned by `yaw`. */
  const layTurn = (at: number, yaw: number, besides: Float64Array, o: number, left: number): void => {
    const way = besides[o + 3]! < 0 ? -1 : 1
    for (let i = 0; i < 4; i++) part[i] = besides[o + i]! * way * left + (i === 3 ? 1 - left : 0)
    const long = Math.sqrt(part[0]! ** 2 + part[1]! ** 2 + part[2]! ** 2 + part[3]! ** 2)
    for (let i = 0; i < 4; i++) part[i] = part[i]! / long
    upright[1] = Math.sin(yaw / 2)
    upright[3] = Math.cos(yaw / 2)
    multiply(base.orientation, upright, 0, part, 0, at)
  }
  const standsAt = (): number => {
    const rest = reference[pelvis * 3 + 1]!
    return isCrouched ? Math.max(height, WALKS.crouched.height * rest) : rest
  }

  const find = (drawn: Float64Array): void => {
    base.clamped.fill(0)
    poseSkeleton(skeleton, drawn, base, false)
    height = base.position[pelvis * 3 + 1]!
    foundX = drawn[0]!
    foundZ = drawn[2]!
    for (let k = 0; k < 2; k++) {
      const at = toes[k]! * 3, q = ankles[k]! * 4, o = base.orientation, f = k * FIELDS
      found[f + BALL_X] = base.position[at]!
      found[f + BALL_UP] = base.position[at + 1]! - reference[at + 1]!
      found[f + BALL_Z] = base.position[at + 2]!
      // the turn about the upright nearest to the foot's own: a foot on its toes behind a knee has no way ahead to read one from
      found[f + YAW] = 2 * Math.atan2(o[q + 1]!, o[q + 3]!)
      if (Math.abs(found[f + YAW]!) > Math.PI) found[f + YAW] = found[f + YAW]! - 2 * Math.PI * Math.sign(found[f + YAW]!)
      without(tipped, k * 4, o, q, found[f + YAW]!)
      without(out, k * 4, o, knees[k]! * 4, found[f + YAW]!)
      found[f + TOES] = base.angles[slot[toes[k]!]!]!
      const heel = ankles[k]! * 3 + 1
      found[f + ON_HEEL] = found[f + BALL_UP]! - (base.position[heel]! - reference[heel]!)
      found[f + ANKLE_A] = base.angles[slot[ankles[k]!]!]!
      found[f + ANKLE_B] = base.angles[slot[ankles[k]!]! + 1]!
    }
  }

  return {
    begin(drawn, side, crouched, velocity) {
      isFresh = true
      isCrouched = crouched
      find(drawn)
      goingX = velocity?.x ?? 0
      goingZ = velocity?.z ?? 0
      const away = (crouched ? WALKS.crouched : WALKS.standing).ahead * scale
      const farOf = (k: number): number => Math.hypot(found[k * FIELDS + BALL_X]! - reference[toes[k]! * 3]!, found[k * FIELDS + BALL_Z]! - reference[toes[k]! * 3 + 2]! - away)
      const secondsOf = (k: number): number => {
        const far = farOf(k)
        if (k === outer) lands = far > LANDS_WITHIN * scale ? 1 - (LANDS_WITHIN * scale) / far : 0
        return (EASED_PEAK * far * (k === outer ? lands : 1)) / GATHER_AT.foot
      }
      raise.fill(0)
      farAsFound = tooFar(base)
      const inner = side > 0 ? 0 : 1, outer = 1 - inner
      /** The lowest of its ball, its toes' end and its ankle, over where they are at rest. */
      const heightOf = (k: number): number => {
        const tip = toes[k]! * 3 + 1, heel = ankles[k]! * 3 + 1
        return Math.min(base.position[tip]! - reference[tip]!, base.end[tip]! - skeleton.endOffset[tip]! - reference[tip]!, base.position[heel]! - reference[heel]!)
      }
      speed = Math.hypot(goingX, goingZ)
      const isLeft = (k: number): boolean => {
        const at = k * FIELDS
        const along = (found[at + BALL_X]! - foundX) * goingX + (found[at + BALL_Z]! - away - reference[toes[k]! * 3 + 2]! - foundZ) * goingZ
        return along < -LEFT_BEHIND * scale * speed && heightOf(1 - k) < LANDING
      }
      const isFirst = isLeft(outer) || farOf(outer) > KNELT * scale || (heightOf(outer) > IN_THE_AIR && !isLeft(inner))
      const landing = isFirst ? Math.max(LEAST_LANDING, secondsOf(outer)) : 0, coming = secondsOf(inner)
      landsBy = isFirst ? landing / (landing + coming) : 0
      return Math.max(landing + coming, (EASED_PEAK * Math.abs(standsAt() - height)) / GATHER_AT.pelvis)
    },
    lay(pose, face) {
      if (isFresh) for (let i = 0; i < trunk.length; i++) kept[i] = pose[trunk[i]!]!
      isFresh = false
      // each read once: a number a getter answers is made anew every time
      const { share, side, elapsed, gathered, trunk: trunkNow, hips: hipsTurned, view: viewNow } = face
      const settled = eased(gathered), left = 1 - settled
      const first = rules.steps[0], second = rules.steps[1], third = rules.steps[2], last = rules.steps[3]
      if (isCrouched) for (let i = 0; i < trunk.length; i++) pose[trunk[i]!] = pose[trunk[i]!]! + (kept[i]! - pose[trunk[i]!]!) * left
      // the root goes with the trunk: the hips are behind it, the head ahead
      const behind = (hipsTurned - trunkNow) / DEG
      const most = rules.headMost
      const lead = (viewNow - trunkNow) / DEG
      // slows into the most it is turned: cut there, the head would lose its speed in one frame
      const ahead = lead / (1 + (lead / most) ** 4) ** 0.25
      for (let i = 0; i < 3; i++) pose[twist[i]!] = pose[twist[i]!]! * (isCrouched ? 1 - settled : 1) + behind * (i === 0 ? 1 : i === 1 ? CHEST_SHARE - 1 : -CHEST_SHARE) * ways[i]!
      pose[twist[3]!] = pose[twist[3]!]! + ahead * NECK_SHARE * ways[3]!
      pose[twist[4]!] = pose[twist[4]!]! + ahead * (1 - NECK_SHARE) * ways[4]!

      // everything of the feet in the frame the body stood in when it started, `side` to the left, then into the body's own
      const inner = side > 0 ? 0 : 1
      const walk = isCrouched ? WALKS.crouched : WALKS.standing
      const away = walk.ahead * scale, landsAhead = walk.landsAhead * DEG, leavesBehind = walk.leavesBehind * DEG
      const u1 = eased((share - first) / (second - first)), u2 = eased((share - second) / (third - second)), u3 = eased((share - third) / (last - third))
      const landing = landsBy > 0 ? eased(gathered / landsBy) : 1, comes = landsBy < 1 ? (gathered - landsBy) / (1 - landsBy) : 1, come = eased(comes)
      const innerAt = toes[inner]! * 3, i = inner * FIELDS
      const innerX = found[i + BALL_X]! + (reference[innerAt]! - found[i + BALL_X]!) * come, innerZ = found[i + BALL_Z]! + (reference[innerAt + 2]! + away - found[i + BALL_Z]!) * come
      const cos = Math.cos(trunkNow), sin = Math.sin(trunkNow)
      const landed = partOf(rules.hips, second) * Math.PI, passed = partOf(rules.hips, third) * Math.PI
      const hipsNow = hipsTurned * side
      for (let k = 0; k < 2; k++) {
        const f = k * FIELDS, at = toes[k]! * 3
        const placeX = reference[at]!, placeZ = reference[at + 2]! + away
        let x = found[f + BALL_X]!, z = found[f + BALL_Z]!
        // how far it has turned to the side the body turns to, and how high its step has it, 0..1
        let turned = found[f + YAW]! * side, up: number
        const strides = Math.min(1, Math.sqrt((placeX - x) ** 2 + (placeZ - z) ** 2) / (STRIDES_FROM * scale))
        // a foot on its toes far behind stays as it was found until it leaves the floor; one on its heel comes down flat
        const off = k === inner ? 1 - come : landsBy > 0 ? 1 - landing : 1 - u1, flat = found[f + ON_HEEL]! > 0 ? Math.min(off, left) : off
        if (k === inner) {
          up = strides * hop(comes, 0, 1)
          x += (placeX - x) * come
          z += (placeZ - z) * come
          turned += (landed - leavesBehind - turned) * u1
          turned += (hipsNow + landsAhead * u2 - turned) * u2
          turned += (Math.min(Math.PI, passed + landsAhead) - turned) * (share >= third ? 1 : 0)
          turned += (Math.PI - turned) * u3
          x += (-placeX - x) * eased(((share - second) / (third - second) - walk.round.across) / (1 - walk.round.across))
          z += (-placeZ - z) * eased((share - second) / (third - second) / walk.round.back)
          up += hop(share, second, third)
          raise[k] = HEEL_UP * (Math.sin(Math.PI * u1) + Math.sin(Math.PI * u3)) + TOE_OFF.up * hop(share, second - TOE_OFF.within, second + TOE_OFF.within)
        } else {
          if (landsBy > 0) {
            x += (placeX - x) * lands * landing
            z += (placeZ - z) * lands * landing
          }
          // from where the inner foot stands: round its toes, never through them
          const overX = innerX + walk.across.aside * side * scale, overZ = innerZ + walk.across.ahead * scale
          // one far behind goes ahead first and across after: straight, it would go through the other
          const late = walk.across.late * Math.min(1, Math.max(0, (placeZ - z) / (LEFT_BEHIND * scale)))
          x += (overX - x) * eased(((share - first) / (second - first) - late) / (1 - late))
          z += (overZ - z) * u1 + walk.across.round * scale * Math.sin(Math.PI * u1)
          x += (-placeX - x) * u3
          z += (-placeZ - z) * u3
          turned += (hipsNow + landsAhead - turned) * u1
          turned += (landed + landsAhead + (passed - leavesBehind - landed - landsAhead) * u2 - turned) * (share >= second ? 1 : 0)
          turned += (Math.PI - turned) * u3
          up = strides * hop(gathered, 0, landsBy) + hop(share, first, second) + hop(share, third, last)
          raise[k] = HEEL_UP * Math.sin(Math.PI * u2) + TOE_OFF.up * hop(share, third - TOE_OFF.within, third + TOE_OFF.within)
        }
        const yaw = turned * side
        base.position[at] = x * cos - z * sin
        base.position[at + 1] = reference[at + 1]! + found[f + BALL_UP]! * flat + rules.lift * scale * up
        base.position[at + 2] = x * sin + z * cos
        layTurn(ankles[k]! * 4, yaw - trunkNow, tipped, k * 4, flat)
        layTurn(knees[k]! * 4, yaw - trunkNow, out, k * 4, off)
        base.angles[slot[toes[k]!]!] = found[f + TOES]! * flat
        base.angles[slot[ankles[k]!]!] = found[f + ANKLE_A]! * flat
        base.angles[slot[ankles[k]!]! + 1] = found[f + ANKLE_B]! * flat
      }
      const rest = reference[pelvis * 3 + 1]!
      const low = height + (standsAt() - height) * settled
      const open = isCrouched ? 0 : rules.dip * eased(share / second) * (1 - eased((share - third) / (last - SINKS.within / 2 - third)))
      // each foot that lands takes the weight on a knee that gives, the last one too
      let sinks = 0
      for (let step = 1; step < rules.steps.length; step++) {
        const at = Math.min(1 - SINKS.within, rules.steps[step]! + SINKS.after)
        sinks += hop(share, at - SINKS.within, at + SINKS.within)
      }
      const brakes = isCrouched ? 0 : BRAKES.down * scale * Math.min(1, speed / BRAKES.from) * eased(elapsed / BRAKES.within) * (1 - eased((share - first) / (second - first)))
      const dips = (open + rules.sink * sinks) * rest + brakes
      // over the foot that stands: ahead and to the inner side until the inner foot is in its place, then over that one
      const over = scale * Math.sin(Math.PI * Math.min(1, share / last)) * (1 - 2 * eased((share - third + CROSSES_IN / 2) / CROSSES_IN))
      const swayX = over * side * walk.sway.aside, swayZ = over * walk.sway.ahead
      const carried = elapsed < CARRIED_FOR ? elapsed * (1 - elapsed / CARRIED_FOR) ** 2 : 0
      const pelvisX = foundX * left + goingX * carried + swayX, pelvisZ = foundZ * left + goingZ * carried + swayZ
      pose[0] = pelvisX * cos - pelvisZ * sin
      pose[2] = pelvisX * sin + pelvisZ * cos
      pose[1] = low - dips - rest
      poseJoints(skeleton, pose, now, hips, 0, hips.length)
      // straight again by the end, as the body stands
      for (let k = 0; k < 2; k++) {
        const h = hips[k + 1]! * 3, at = toes[k]! * 3
        turn(ankleAt, 0, base.orientation, ankles[k]! * 4, skeleton.offset, at)
        const x = base.position[at]! - ankleAt[0]! - now.position[h]!, z = base.position[at + 2]! - ankleAt[2]! - now.position[h + 2]!
        const behind = -(x * ankleAt[0]! + z * ankleAt[2]!) / Math.sqrt(ankleAt[0]! ** 2 + ankleAt[2]! ** 2)
        // one as it was found is up by its own
        const isLaid = k === inner ? settled : landsBy > 0 ? landing : u1
        raise[k] = raise[k]! + TRAILS.up * isLaid * eased(behind / (TRAILS.far * scale)) * (1 - eased((share - last) / (1 - last)))
      }
      const less = Math.max(0, tooFar(now) - farAsFound * left) * (1 - eased((share - last) / (1 - last)))
      pose[1] = pose[1]! - less
      for (let k = 0; k < hips.length; k++) now.position[hips[k]! * 3 + 1] = now.position[hips[k]! * 3 + 1]! - less
      plantLegs(pose, base, now, raise, pivot)
    },
  }
}
