import type { Skeleton } from './skeleton'
import { createPosedSkeleton, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import { PRONE_RULES } from './prone-stance'
import { createPlantedLegs } from './strike-stoop'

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
  /** How far the pelvis goes down over the open legs, a share of its height standing; how high a foot goes, metres of a body whose hips are at `HIPS_AT`. */
  readonly dip: number
  readonly lift: number
}

export const ABOUT_FACE: AboutFaceRules = {
  doubleTap: PRONE_RULES.doubleTap,
  seconds: 1.05,
  view: { from: 0.03, to: 0.68 },
  trunk: { from: 0.15, to: 0.8 },
  hips: { from: 0.18, to: 0.85 },
  guardUntil: 0.78,
  headMost: 55,
  steps: [0.15, 0.4, 0.65, 0.9],
  dip: 0.06,
  lift: 0.055,
}

/** 0 to 1 with no speed and no push at either end. */
const eased = (share: number): number => {
  const u = Math.min(1, Math.max(0, share))
  return u * u * u * (u * (u * 6 - 15) + 10)
}
/** How high a step from `from` to `to` has a foot, 0 to 1. */
const hop = (share: number, from: number, to: number): number => {
  const u = Math.min(1, Math.max(0, (share - from) / (to - from)))
  return Math.sin(Math.PI * u) ** 2
}
const partOf = (span: AboutFaceSpan, share: number): number => eased((share - span.from) / (span.to - span.from))

export type AboutFace = {
  /** Back is pressed at `now` (seconds, any clock); `allowed`: the body could turn now (both presses of a pair ask for it). True: the turn starts, to `side` (1 left, -1 right). One going on is not started over. */
  press(now: number, allowed: boolean, side: 1 | -1): boolean
  /** One step; answers how much to turn the view by, radians: half a turn in all, whatever the frames. */
  step(dt: number): number
  cancel(): void
  readonly active: boolean
  /** The share of the turn gone. */
  readonly share: number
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
  let pressedAt = -Infinity
  const turned = (span: AboutFaceSpan): number => side * Math.PI * partOf(span, share)
  return {
    press(now, allowed, toward) {
      if (share < 1) return false
      const isPair = now - pressedAt <= rules.doubleTap
      pressedAt = allowed && !isPair ? now : -Infinity
      if (!isPair || !allowed) return false
      share = 0
      side = toward
      return true
    },
    step(dt) {
      if (share >= 1) return 0
      const before = turned(rules.view)
      share = Math.min(1, share + dt / rules.seconds)
      return turned(rules.view) - before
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
    get side() {
      return side
    },
    get guarding() {
      return share < rules.guardUntil
    },
    get view() {
      return turned(rules.view)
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
  standing: { across: { aside: 0.005, ahead: 0.159, round: 0.075 }, landsAhead: 22.6, leavesBehind: 4.8, sway: { aside: 0.06, ahead: 0.014 }, round: { back: 0.865, across: 0.42 }, ahead: 0, height: 1 },
  crouched: { across: { aside: -0.114, ahead: 0.058, round: 0.062 }, landsAhead: 13.3, leavesBehind: 0, sway: { aside: 0.004, ahead: 0.047 }, round: { back: 0.606, across: 0.17 }, ahead: 0.041, height: 0.84 },
} as const
/** The inner foot is brought to its place under the body first (a stride was going on), between these shares of the turn; from this far off, metres, it is lifted as high as in a step, nearer less. */
const STRIDES_FROM = 0.06
const GATHER = { from: 0.01, to: 0.15 } as const
/** The share of the turn over which the pelvis goes from over one foot to over the other. */
const CROSSES_IN = 0.2
/** By this share of the turn a foot caught in the air by its start is down, and the body as high as it goes. */
const SETTLED = 0.13
/** A foot turning on its ball has its heel up by this much, radians. */
const HEEL_UP = 0.12
/** The neck's share of the head's turn. */
const NECK_SHARE = 0.64
/** The chest's share of what the trunk turns from the hips. */
const CHEST_SHARE = 0.8

export type AboutFaceBody = {
  /** A turn starts: the feet are taken from the next pose laid. `crouched`: the body turns as low as it is. */
  begin(crouched: boolean): void
  /** Lays the turn on `pose`, the body's root turned as the trunk is. No allocation. */
  lay(pose: Float64Array, face: Pick<AboutFace, 'share' | 'side' | 'view' | 'trunk' | 'hips'>, stand: boolean): void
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
  /** What the trunk of a crouched body keeps through the turn: the slots from the pelvis to the chest. */
  const trunk = ['pelvis', 'lumbar', 'thoracic'].flatMap((id) => Array.from({ length: skeleton.slotCount[joint(id)]! }, (_, k) => slot[joint(id)]! + k))
  const kept = new Float64Array(trunk.length)
  const scale = skeleton.measures.hipHeight / HIPS_AT
  const raise = new Float64Array(2), pivot = new Float64Array(2)
  /** Each foot as the turn found it: its ball (x, height over its rest, z), its yaw, its pitch and its toes' bend; and the pelvis' height and place. */
  const BALL_X = 0, BALL_UP = 1, BALL_Z = 2, YAW = 3, PITCH = 4, TOES = 5, FIELDS = 6
  const found = new Float64Array(FIELDS * 2)
  let height = 0, foundX = 0, foundZ = 0
  let isFresh = false, isCrouched = false

  const find = (pose: Float64Array, stand: boolean): void => {
    base.clamped.fill(0)
    poseSkeleton(skeleton, pose, base, stand)
    height = base.position[pelvis * 3 + 1]!
    foundX = pose[0]!
    foundZ = pose[2]!
    for (let k = 0; k < 2; k++) {
      const at = toes[k]! * 3, q = ankles[k]! * 4, o = base.orientation
      const x = o[q]!, y = o[q + 1]!, z = o[q + 2]!, w = o[q + 3]!
      const f = k * FIELDS
      found[f + BALL_X] = base.position[at]!
      found[f + BALL_UP] = base.position[at + 1]! - reference[at + 1]!
      found[f + BALL_Z] = base.position[at + 2]!
      found[f + YAW] = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))
      found[f + PITCH] = Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z))))
      found[f + TOES] = base.angles[slot[toes[k]!]!]!
    }
    for (let i = 0; i < trunk.length; i++) kept[i] = pose[trunk[i]!]!
  }

  return {
    begin(crouched) {
      isFresh = true
      isCrouched = crouched
    },
    lay(pose, face, stand) {
      if (isFresh) find(pose, stand)
      isFresh = false
      const { share, side } = face
      const settled = eased(share / SETTLED)
      const [first, second, third, last] = rules.steps
      if (isCrouched) for (let i = 0; i < trunk.length; i++) pose[trunk[i]!] = kept[i]!
      // the root goes with the trunk: the hips are behind it, the head ahead
      const behind = (face.hips - face.trunk) / DEG
      const most = rules.headMost
      const ahead = Math.max(-most, Math.min(most, (face.view - face.trunk) / DEG))
      for (let i = 0; i < 3; i++) pose[twist[i]!] = pose[twist[i]!]! * (isCrouched ? 1 - settled : 1) + behind * (i === 0 ? 1 : i === 1 ? CHEST_SHARE - 1 : -CHEST_SHARE) * ways[i]!
      pose[twist[3]!] = pose[twist[3]!]! + ahead * NECK_SHARE * ways[3]!
      pose[twist[4]!] = pose[twist[4]!]! + ahead * (1 - NECK_SHARE) * ways[4]!

      // everything of the feet in the frame the body stood in when it started, `side` to the left, then into the body's own
      const inner = side > 0 ? 0 : 1
      const walk = isCrouched ? WALKS.crouched : WALKS.standing
      const away = walk.ahead * scale, landsAhead = walk.landsAhead * DEG, leavesBehind = walk.leavesBehind * DEG
      const u1 = eased((share - first) / (second - first)), u2 = eased((share - second) / (third - second)), u3 = eased((share - third) / (last - third))
      const innerAt = toes[inner]! * 3, i = inner * FIELDS
      const strides = Math.min(1, Math.hypot(found[i + BALL_X]! - reference[innerAt]!, found[i + BALL_Z]! - reference[innerAt + 2]! - away) / (STRIDES_FROM * scale))
      const gathered = eased((share - GATHER.from) / (GATHER.to - GATHER.from))
      const innerX = found[i + BALL_X]! + (reference[innerAt]! - found[i + BALL_X]!) * gathered, innerZ = found[i + BALL_Z]! + (reference[innerAt + 2]! + away - found[i + BALL_Z]!) * gathered
      const cos = Math.cos(face.trunk), sin = Math.sin(face.trunk)
      const landed = partOf(rules.hips, second) * Math.PI, passed = partOf(rules.hips, third) * Math.PI
      const hipsNow = face.hips * side
      for (let k = 0; k < 2; k++) {
        const f = k * FIELDS, at = toes[k]! * 3
        const placeX = reference[at]!, placeZ = reference[at + 2]! + away
        let x = found[f + BALL_X]!, z = found[f + BALL_Z]!
        // how far it has turned to the side the body turns to, and how high its step has it, 0..1
        let turned = found[f + YAW]! * side, up: number
        if (k === inner) {
          up = strides * hop(share, GATHER.from, GATHER.to)
          x += (placeX - x) * gathered
          z += (placeZ - z) * gathered
          turned += (landed - leavesBehind - turned) * u1
          turned += (hipsNow + landsAhead * u2 - turned) * u2
          turned += (Math.min(Math.PI, passed + landsAhead) - turned) * (share >= third ? 1 : 0)
          turned += (Math.PI - turned) * u3
          x += (-placeX - x) * eased(((share - second) / (third - second) - walk.round.across) / (1 - walk.round.across))
          z += (-placeZ - z) * eased((share - second) / (third - second) / walk.round.back)
          up += hop(share, second, third)
          raise[k] = HEEL_UP * (Math.sin(Math.PI * u1) + Math.sin(Math.PI * u3))
        } else {
          // from where the inner foot stands: round its toes, never through them
          const overX = innerX + walk.across.aside * side * scale, overZ = innerZ + walk.across.ahead * scale
          x += (overX - x) * u1
          z += (overZ - z) * u1 + walk.across.round * scale * Math.sin(Math.PI * u1)
          x += (-placeX - x) * u3
          z += (-placeZ - z) * u3
          turned += (hipsNow + landsAhead - turned) * u1
          turned += (landed + landsAhead + (passed - leavesBehind - landed - landsAhead) * u2 - turned) * (share >= second ? 1 : 0)
          turned += (Math.PI - turned) * u3
          up = hop(share, first, second) + hop(share, third, last)
          raise[k] = HEEL_UP * Math.sin(Math.PI * u2)
        }
        const yaw = turned * side
        base.position[at] = x * cos - z * sin
        base.position[at + 1] = reference[at + 1]! + found[f + BALL_UP]! * (1 - settled) + rules.lift * scale * up
        base.position[at + 2] = x * sin + z * cos
        const facing = yaw - face.trunk
        const pitch = found[f + PITCH]! * (1 - settled)
        const a = ankles[k]! * 4, n = knees[k]! * 4
        // the foot turned about the upright, then tipped as it was found; the knee's hinge goes with it
        const sy = Math.sin(facing / 2), cy = Math.cos(facing / 2), sx = Math.sin(pitch / 2), cx = Math.cos(pitch / 2)
        base.orientation[a] = cy * sx
        base.orientation[a + 1] = sy * cx
        base.orientation[a + 2] = -sy * sx
        base.orientation[a + 3] = cy * cx
        base.orientation[n] = 0
        base.orientation[n + 1] = sy
        base.orientation[n + 2] = 0
        base.orientation[n + 3] = cy
        base.angles[slot[toes[k]!]!] = found[f + TOES]! * (1 - settled)
        base.angles[slot[ankles[k]!]!] = 0
        base.angles[slot[ankles[k]!]! + 1] = 0
      }
      const rest = reference[pelvis * 3 + 1]!
      const stands = isCrouched ? Math.max(height, walk.height * rest) : rest
      const low = height + (stands - height) * settled
      const dips = isCrouched ? 0 : rules.dip * rest * eased(share / second) * (1 - eased((share - third) / (1 - third)))
      // over the foot that stands: ahead and to the inner side until the inner foot is in its place, then over that one
      const over = scale * Math.sin(Math.PI * Math.min(1, share / last)) * (1 - 2 * eased((share - third + CROSSES_IN / 2) / CROSSES_IN))
      const swayX = over * side * walk.sway.aside, swayZ = over * walk.sway.ahead
      const left = 1 - settled
      pose[0] = foundX * left + swayX * cos - swayZ * sin
      pose[2] = foundZ * left + swayX * sin + swayZ * cos
      pose[1] = low - dips - rest
      poseJoints(skeleton, pose, now, hips, 0, hips.length)
      plantLegs(pose, base, now, raise, pivot)
    },
  }
}
