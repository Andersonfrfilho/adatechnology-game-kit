import { createArmIk } from './arm-ik'
import type { ArmIk } from './arm-ik'
import { EMPTY_HAND_ULNAR, steadyWrist } from './empty-hand'
import type { Side } from './joints'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The arm of a strike taken from its clip's way to an aim (any body that throws a blow: the player's and the bodies standing about, one implementation): the knuckles go where the clip has
 * them plus `weight` of the way from the clip's knuckles at the contact to the aim, never farther from the shoulder than the arm reaches, and the arm's inverse kinematics (`createArmIk`) finds
 * the arm that puts them there, the clip's fist turned onto the line it is now thrown along. Past the arm's reach the arm points there, straight, and stops short. Made once per arm.
 */

/** The solves a frame, and the miss of the knuckles (metres) that ends them sooner. */
const AIM_PASSES = 4
const AIM_TOLERANCE = 0.002
const RAD = 180 / Math.PI
/** A short blow is all drawn back once its weight is a share of one over this. */
const LOAD_RISE = 4

/** How far to the side of the chest's front an aim is taken (degrees, either way, in the floor plane): past it the blow goes straight ahead, never round the body. */
export const STRIKE_AIM_CONE = 60

/** The same on the side the arm crosses its own chest to (a right fist aimed to the left): the forearm and hand reach the trunk's shell at about 45 degrees from the chest's front, 5 cm into it at 55. */
export const STRIKE_AIM_CONE_ACROSS = 45

/**
 * The aim kept inside the cone in front of the chest (`cone` degrees either side of the chest's front `centre`, the body's frame, +z forward): inside it, the aim itself; outside, held at the
 * cone's edge on the side it lies (the same height and distance), so the fist never jumps as the aim crosses the edge. `across` (-1 right, 1 left, 0 none) is the side the arm crosses its own chest to,
 * where the cone is `acrossCone`. Written to `out`; answers whether the aim was moved.
 */
export const aimInConeOf = (aim: ArrayLike<number>, out: Float64Array, cone: number = STRIKE_AIM_CONE, centre = 0, across = 0, acrossCone: number = cone): boolean => {
  const x = aim[0]!
  const z = aim[2]!
  out[0] = x
  out[1] = aim[1]!
  out[2] = z
  let beside = Math.atan2(x, z) * RAD - centre
  beside -= 360 * Math.round(beside / 360)
  const limit = Math.sign(beside) === across ? acrossCone : cone
  if (Math.abs(beside) <= limit) return false
  const edge = (centre + Math.sign(beside) * limit) / RAD
  const length = Math.hypot(x, z)
  out[0] = length * Math.sin(edge)
  out[2] = length * Math.cos(edge)
  return true
}

/** The most the trunk turns toward an aim past the cone (degrees): the chest comes round to an aim at 60 to 90 degrees before the blow, a little, the arm does not go there alone. */
export const STRIKE_TRUNK_MAX = 30

/**
 * How far the trunk turns for an aim (the body's frame, +z forward, +x left): 0 inside the cone round the chest's front `centre` (degrees, the trunk's own twist as the clip has it), then the aim's
 * angle past the cone's edge up to `STRIKE_TRUNK_MAX`, degrees, positive to the left.
 */
export const strikeTrunkTurnOf = (aim: ArrayLike<number>, cone: number = STRIKE_AIM_CONE, centre = 0, across = 0, acrossCone: number = cone): number => {
  let beside = Math.atan2(aim[0]!, aim[2]!) * RAD - centre
  beside -= 360 * Math.round(beside / 360)
  const past = Math.abs(beside) - (Math.sign(beside) === across ? acrossCone : cone)
  return past <= 0 ? 0 : Math.sign(beside) * Math.min(past, STRIKE_TRUNK_MAX)
}

/** How far ahead of the plane of the shoulders (metres) the wrist and the knuckles of a blow stay: a hand never crosses back behind the chest. The clips' own blows keep 0.18 m or more. */
export const STRIKE_AHEAD = 0.1
/** The solves of the shoulder blade's slide toward an aim past the arm: each closes most of what the last left. */
const SLIDE_PASSES = 3
/** Below this much nearer a radian of the slide (metres) it gains little on the aim (one to the arm's own side), and the blade is let slide less: it grows from nothing there too. */
const SLIDE_DAMPING = 0.05
/** Below this far out to the arm's side (metres) a turn of the trunk gains little on the fist, and it is let turn less. */
const ROUND_DAMPING = 0.15

/**
 * A blow thrown short (`shortShareOf`): `share` of the way to the aim follows where the clip has the fist between its guard (`guard`, the knuckles at the set-up, the body's frame) and its contact, not
 * the seconds: the clip's whole arc shrinks between the guard and the aim, so the fist never runs past it and comes back from it. `weight` is how much of the blow the body takes (the fighting layer's);
 * `load` is the way the fist keeps to the aim at least (metres): with its guard nearer than that, it is drawn back toward its own shoulder before it goes (0: not drawn back).
 * `turn` is how far the trunk was turned for it already (`StrikeArm.turn`, degrees, left positive).
 * `along` is written by `aim`: how far along from its guard (0) to its contact (1) the clip has the fist. `settled` is how much of the contact is read off the pose itself, its trunk turned (0 to 1): the turn is
 * about the vertical for a body standing, but a trunk folded over a low blow turns about its own axis, and the fist is up to half a metre from there.
 * `still`: the trunk is not turned for this hand (the other hand of the same blow is on its aim already, and would be taken off it).
 */
export type StrikeShort = { guard: ArrayLike<number>; share: number; weight: number; load: number; turn: number; along: number; settled?: number; still?: boolean }

/** Across its own way ahead by more than this many times, a blow comes round (a hook, 2; a jab, 1). */
const ROUND_BLOW = 1.5
/** Whether a blow goes straight ahead from its guard to its contact: not up from under (an uppercut), nor round (a hook). */
const isStraight = (guard: ArrayLike<number>, contact: ArrayLike<number>): boolean => contact[1]! < guard[1]! && Math.abs(contact[0]! - guard[0]!) < ROUND_BLOW * (contact[2]! - guard[2]!)

export type StrikeArm = {
  readonly side: Side
  /** How far the knuckles go from the shoulder at most (metres): the arm straight, as the reference pose holds it, a hair short so the elbow keeps a trace of its bend. */
  readonly reach: number
  /**
   * Takes the arm of `pose` (the clip's, the body stood by `stand`) toward `aim` (the body's own frame as it stands: its root's place and turn taken off), `weight` of the way from the clip's
   * knuckles at the contact (`contactKnuckle`, the same frame) to it. Answers how far the knuckles stopped from where they were asked to go (metres): 0 within reach and range. `short`
   * throws it short (`StrikeShort`). `nearest` keeps the pass that took the knuckles nearest: for a palm bent back on its wrist (the shove), where a pass may end farther off than the one before; a fist keeps the last.
   */
  aim(pose: Float64Array, stand: boolean | 'airborne', aim: ArrayLike<number>, weight: number, contactKnuckle: ArrayLike<number>, short?: StrikeShort, nearest?: boolean): number
  /**
   * Keeps the wrist and the knuckles of `pose`'s arm at least `STRIKE_AHEAD` ahead of the plane of the shoulders (the arm solved again for a wrist pushed forward). For a blow the clip alone throws, which
   * `aim` does not take; `aim` does it itself. Answers whether the arm was moved.
   */
  lock(pose: Float64Array, stand: boolean | 'airborne'): boolean
  /** Turns the trunk of `pose` by `degrees` (left positive), the two spine joints by their ranges; answers what they could. */
  turn(pose: Float64Array, degrees: number): number
  /** Where the knuckles are after the last `aim` (the body's frame as it stands). */
  readonly knuckle: Float64Array
  /** Forgets the last solution (a new strike). */
  reset(): void
}

export const createStrikeArm = (skeleton: Skeleton, side: Side): StrikeArm => {
  const posed: PosedSkeleton = createPosedSkeleton(skeleton)
  const free: PosedSkeleton = createPosedSkeleton(skeleton)
  // the wrist of an empty hand: with the range a tool's grip has, a fist lands folded aside and the elbow goes elsewhere
  const ik: ArmIk = createArmIk(steadyWrist(skeleton, EMPTY_HAND_ULNAR), side)
  /** The blow is a straight one (`isStraight`), told at its first aim. */
  let straightBlow: boolean | null = null
  const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
  const wrist = skeleton.index.get(`wrist${side}`)! * 3
  const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
  const r = skeleton.reference
  const reach = 0.99 * Math.hypot(r[knuckle]! - r[shoulder]!, r[knuckle + 1]! - r[shoulder + 1]!, r[knuckle + 2]! - r[shoulder + 2]!)
  const blade = skeleton.index.get(`clavicle${side}`)!
  const bladeAxis = skeleton.defs[blade]!.axes.findIndex((a) => a.name === 'protraction')
  const bladeSlot = skeleton.slot[blade]! + bladeAxis
  const bladeMost = skeleton.max[blade * 3 + bladeAxis]!
  /** Which way about the vertical the shoulder of this side goes round the blade's joint as it slides forward. */
  const bladeWay = skeleton.axis[(blade * 3 + bladeAxis) * 3 + 1]!
  const wanted = new Float64Array(3)
  /** The pose of the pass that took the knuckles nearest (`nearest`). */
  const best = createPose(skeleton)
  const asked = new Float64Array(3)
  const wristAt = new Float64Array(3)
  const wristTurn = new Float64Array(4)
  const at = new Float64Array(3)
  const inCone = new Float64Array(3)
  const turnedContact = new Float64Array(3)
  // the side this arm crosses its own chest to: a right arm to the left (+), a left arm to the right (-)
  const across = side === 'R' ? 1 : -1
  // the arm's own side: +1 left, -1 right
  const own = -across
  const otherShoulder = skeleton.index.get(`shoulder${side === 'L' ? 'R' : 'L'}`)! * 3
  const wristPlace = new Float64Array(3)
  const wristNow = new Float64Array(4)
  const trunkRange = (joint: string): { lo: number; hi: number; slot: number } => {
    const i = skeleton.index.get(joint)!
    const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === 'twist')
    return { lo: skeleton.min[i * 3 + k]!, hi: skeleton.max[i * 3 + k]!, slot: skeleton.slot[i]! + k }
  }
  const thoracic = trunkRange('thoracic')
  const lumbar = trunkRange('lumbar')
  const trunk = [thoracic, lumbar] as const
  const to = new Float64Array(2)
  /** Adds `turn` degrees (left positive) of twist to the trunk of `pose`, the upper joint and the lower by their ranges; answers what the joints could turn of it (`apply` false: only the answer). */
  const twistTrunk = (pose: Float64Array, turn: number, apply = true): number => {
    const upper = turn > 0 ? thoracic.hi / (thoracic.hi + lumbar.hi) : thoracic.lo / (thoracic.lo + lumbar.lo)
    let given = 0
    to.fill(0)
    // each joint its share of its range; what one joint's range cannot take goes to the other
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < 2; k++) {
        const joint = trunk[k]!
        const want = pass === 0 ? turn * (k === 0 ? upper : 1 - upper) : turn - given
        const now = Math.max(joint.lo, Math.min(joint.hi, pose[joint.slot]! + to[k]! + want))
        const step = now - pose[joint.slot]! - to[k]!
        to[k] = to[k]! + step
        given += step
      }
    }
    if (apply) {
      pose[thoracic.slot] = pose[thoracic.slot]! + to[0]!
      pose[lumbar.slot] = pose[lumbar.slot]! + to[1]!
    }
    return given
  }
  /** The chest's front in the floor plane, off the shoulders of `posed`: the line from the other shoulder to this one turned a quarter (+x left, +z forward; the right arm's line points the other way). */
  const facing = new Float64Array(2)
  const readFacing = (): boolean => {
    const p = posed.position
    const lx = p[shoulder]! - p[otherShoulder]!
    const lz = p[shoulder + 2]! - p[otherShoulder + 2]!
    const length = Math.hypot(lx, lz)
    if (length < 1e-9) return false
    facing[0] = (lz / length) * -own
    facing[1] = (lx / length) * own
    return true
  }
  /**
   * How far the trunk turns to its own arm's side (degrees) for a joint of the hand asked at `at` with the chest of `posed`: the hips of a blow (a hook's pivot) turn the chest past what the twist joints tell the
   * cone, and the place asked is then behind the chest's plane. Turned about its middle the chest gains `beside` metres a radian on a point that far out: the least turn that gives what lacks, damped, so
   * it grows from nothing with what lacks and never leaps.
   */
  const comeRoundOf = (at: Float64Array): number => {
    if (!readFacing()) return 0
    const x = at[0]!
    const z = at[2]!
    const p = posed.position
    const lack = STRIKE_AHEAD - ((x - p[shoulder]!) * facing[0]! + (z - p[shoulder + 2]!) * facing[1]!)
    const beside = ((x - (p[shoulder]! + p[otherShoulder]!) / 2) * facing[1]! - (z - (p[shoulder + 2]! + p[otherShoulder + 2]!) / 2) * facing[0]!) * own
    return lack <= 0 || beside <= 0 ? 0 : ((lack * beside) / (beside * beside + ROUND_DAMPING * ROUND_DAMPING)) * RAD
  }
  /**
   * The shoulder blade of `pose` slid forward for a `wanted` past the arm's reach, as far as it brings the shoulder within it (the rule of the arm chain, `ARM_REACH.protraction`: the blade slides before the
   * elbow locks): without it the arm stopped straight, short of its aim, whenever the hips of the gait kept that shoulder back. Within reach it is left as the clip has it, so it grows from nothing. Answers whether it slid.
   */
  const slideBlade = (pose: Float64Array, stand: boolean | 'airborne', weight: number): boolean => {
    const p = posed.position
    const from = pose[bladeSlot]!
    let slid = 0
    // what the slide leaves of the way past the arm: all of it as the blow begins, nothing at its contact
    let left = -1
    for (let pass = 0; pass < SLIDE_PASSES; pass++) {
      const x = wanted[0]! - p[shoulder]!, y = wanted[1]! - p[shoulder + 1]!, z = wanted[2]! - p[shoulder + 2]!
      const out = Math.hypot(x, y, z)
      // what a radian of the slide brings the shoulder nearer: the turn about the vertical through the blade's joint, along the line to the aim
      const armX = p[shoulder]! - p[blade * 3]!, armZ = p[shoulder + 2]! - p[blade * 3 + 2]!
      const gain = (bladeWay * (armZ * x - armX * z)) / out
      if (gain <= 0 || from >= bladeMost) break
      if (left < 0) {
        // an aim the whole slide would not bring near stays out of reach: the arm points at it as the clip has the shoulder (none of it from twice what the slide gives)
        const lack = Math.max(0, out - reach)
        left = lack * (1 - weight * Math.min(1, Math.max(0, 2 - (lack * RAD) / (gain * (bladeMost - from)))))
      }
      const past = out - reach - left
      if (past <= 0) break
      slid = Math.min(bladeMost - from, slid + ((past * gain) / (gain * gain + SLIDE_DAMPING * SLIDE_DAMPING)) * RAD)
      if (slid <= 0) break
      pose[bladeSlot] = from + slid
      poseSkeleton(skeleton, pose, posed, stand)
    }
    return pose[bladeSlot]! !== from
  }
  /** Where the wrist goes and how the hand is turned (`wristAt`, `wristTurn`, the solve's frame, `lift` below the posed one) for the knuckles to be at `wanted`, off the arm of `posed`; the place within the arm's reach goes to `asked`. */
  const askWrist = (lift: number): void => {
    const p = posed.position
    let kx = wanted[0]!, ky = wanted[1]!, kz = wanted[2]!
    // never past the arm's reach: an aim out of it is pointed at, the arm straight
    const ox = kx - p[shoulder]!, oy = ky - p[shoulder + 1]!, oz = kz - p[shoulder + 2]!
    const out = Math.hypot(ox, oy, oz)
    if (out > reach) {
      kx = p[shoulder]! + (ox * reach) / out
      ky = p[shoulder + 1]! + (oy * reach) / out
      kz = p[shoulder + 2]! + (oz * reach) / out
    }
    // the fist turned with the line it is thrown along: the turn that takes the clip's shoulder-to-knuckles line onto the aimed one, laid on the clip's hand (a fist aimed higher or lower
    // keeps its knuckles first; the clip's turn alone would bend the wrist past its range and the arm would stop short to spare it)
    const ux = p[knuckle]! - p[shoulder]!, uy = p[knuckle + 1]! - p[shoulder + 1]!, uz = p[knuckle + 2]! - p[shoulder + 2]!
    const vx = kx - p[shoulder]!, vy = ky - p[shoulder + 1]!, vz = kz - p[shoulder + 2]!
    const lu = Math.hypot(ux, uy, uz)
    const lv = Math.hypot(vx, vy, vz)
    // the shortest turn from u to v as a unit quaternion: (u x v, |u||v| + u.v), normalised
    let qx = uy * vz - uz * vy, qy = uz * vx - ux * vz, qz = ux * vy - uy * vx
    let qw = lu * lv + ux * vx + uy * vy + uz * vz
    const lq = Math.hypot(qx, qy, qz, qw)
    if (lq > 1e-9) {
      qx /= lq; qy /= lq; qz /= lq; qw /= lq
    } else {
      qx = 0; qy = 0; qz = 0; qw = 1
    }
    // the hand's offset from the wrist to the knuckles, turned the same way: the wrist goes where it puts the knuckles there, in the solve's frame
    const hx = p[knuckle]! - p[wrist]!, hy = p[knuckle + 1]! - p[wrist + 1]!, hz = p[knuckle + 2]! - p[wrist + 2]!
    const tx = 2 * (qy * hz - qz * hy), ty = 2 * (qz * hx - qx * hz), tz = 2 * (qx * hy - qy * hx)
    wristAt[0] = kx - (hx + qw * tx + qy * tz - qz * ty)
    wristAt[1] = ky - (hy + qw * ty + qz * tx - qx * tz) - lift
    wristAt[2] = kz - (hz + qw * tz + qx * ty - qy * tx)
    const w4 = (wrist / 3) * 4
    const cx = posed.orientation[w4]!, cy = posed.orientation[w4 + 1]!, cz = posed.orientation[w4 + 2]!, cw = posed.orientation[w4 + 3]!
    wristTurn[0] = qw * cx + qx * cw + qy * cz - qz * cy
    wristTurn[1] = qw * cy - qx * cz + qy * cw + qz * cx
    wristTurn[2] = qw * cz + qx * cy - qy * cx + qz * cw
    wristTurn[3] = qw * cw - qx * cx - qy * cy - qz * cz
    asked[0] = kx
    asked[1] = ky
    asked[2] = kz
  }
  /** The wrist and the knuckles ahead of the shoulders' plane by `STRIKE_AHEAD`: the arm of `pose` solved again for a wrist pushed forward by what they lack; answers whether it moved. */
  const lock = (pose: Float64Array, stand: boolean | 'airborne'): boolean => {
    poseSkeleton(skeleton, pose, posed, stand)
    if (!readFacing()) return false
    const p = posed.position
    const fx = facing[0]!
    const fz = facing[1]!
    const ahead = (joint: number): number => (p[joint]! - p[shoulder]!) * fx + (p[joint + 2]! - p[shoulder + 2]!) * fz
    const lack = STRIKE_AHEAD - Math.min(ahead(wrist), ahead(knuckle))
    if (lack <= 0) return false
    poseSkeleton(skeleton, pose, free, false)
    const lift = p[1]! - free.position[1]!
    wristPlace[0] = p[wrist]! + fx * lack
    wristPlace[1] = p[wrist + 1]! - lift
    wristPlace[2] = p[wrist + 2]! + fz * lack
    const w4 = (wrist / 3) * 4
    for (let k = 0; k < 4; k++) wristNow[k] = posed.orientation[w4 + k]!
    ik.solve(pose, wristPlace, wristNow)
    poseSkeleton(skeleton, pose, posed, stand)
    return true
  }
  return {
    side,
    reach,
    knuckle: at,
    reset: () => {
      ik.reset()
      ik.kept = false
      straightBlow = null
    },
    lock,
    turn: (pose, degrees) => (degrees === 0 ? 0 : twistTrunk(pose, degrees)),
    aim(pose, stand, wide, weight, contactKnuckle, short, nearest = false) {
      // an aim past the cone is not followed by the arm alone (it would cross the body's own trunk): the trunk turns toward it, a little, as far as the blow's weight, and the arm goes where the chest now
      // points (the cone taken round the chest's turn); what is still past it goes straight ahead of the chest
      // the cone is the chest's real front (the clip's own twist, the guard may have turned it already) and the whole turn the joints can give, not the weighted one: the cone does not move with the
      // weight, and an aim past it is held at its edge, never thrown straight ahead (the fist would jump as the aim crosses the edge)
      const front = pose[thoracic.slot]! + pose[lumbar.slot]!
      const demand = strikeTrunkTurnOf(wide, STRIKE_AIM_CONE, front, across, STRIKE_AIM_CONE_ACROSS)
      const whole = twistTrunk(pose, demand, false)
      const turned = (short ? short.turn : 0) + twistTrunk(pose, demand * weight)
      aimInConeOf(wide, inCone, STRIKE_AIM_CONE, front + whole, across, STRIKE_AIM_CONE_ACROSS)
      const aim = inCone
      // a jab or a cross keeps its posture: with the wrist at the end of an empty hand's range the solve stopped short of a high aim and took up another posture, to and fro, the fist 0.55 m away in one frame
      straightBlow ??= short !== undefined && (nearest || isStraight(short.guard, contactKnuckle))
      ik.kept = straightBlow
      // the clip's knuckles at the contact turned with the trunk (about the body's vertical)
      const sin = Math.sin(turned / RAD)
      const cos = Math.cos(turned / RAD)
      turnedContact[0] = contactKnuckle[0]! * cos + contactKnuckle[2]! * sin
      turnedContact[1] = contactKnuckle[1]!
      turnedContact[2] = -contactKnuckle[0]! * sin + contactKnuckle[2]! * cos
      contactKnuckle = turnedContact
      poseSkeleton(skeleton, pose, posed, stand)
      poseSkeleton(skeleton, pose, free, false)
      // the solve is the skeleton's own frame, its root where the pose puts it: the two differ by a lift
      const lift = posed.position[1]! - free.position[1]!
      const p = posed.position
      const settled = short?.settled ?? 0
      if (settled > 0) for (let k = 0; k < 3; k++) turnedContact[k] = turnedContact[k]! + settled * (p[knuckle + k]! - turnedContact[k]!)
      let part = weight
      let drawn = 0
      let straight = 0
      let strayX = 0, strayY = 0, strayZ = 0
      if (short && short.share > 0) {
        // how far along from its guard to its contact the clip has the fist
        const gx = short.guard[0]! * cos + short.guard[2]! * sin, gy = short.guard[1]!, gz = -short.guard[0]! * sin + short.guard[2]! * cos
        const wx = contactKnuckle[0]! - gx, wy = contactKnuckle[1]! - gy, wz = contactKnuckle[2]! - gz
        const along = ((p[knuckle]! - gx) * wx + (p[knuckle + 1]! - gy) * wy + (p[knuckle + 2]! - gz) * wz) / Math.max(1e-9, wx * wx + wy * wy + wz * wz)
        short.along = Math.min(1, Math.max(0, along))
        part = weight + short.share * (short.weight * short.along - weight)
        // where the clip strays from that line (its arc, the trunk's turn), taken out as the fist comes to the contact: it ends on the aim
        straight = short.share * short.weight * short.along ** 4
        strayX = p[knuckle]! - gx - short.along * wx
        strayY = p[knuckle + 1]! - gy - short.along * wy
        strayZ = p[knuckle + 2]! - gz - short.along * wz
        // drawn back as far as its guard is too near the aim, from the blow's first part until the clip takes it forward
        const near = short.load - Math.hypot(aim[0]! - gx, aim[1]! - gy, aim[2]! - gz)
        if (near > 0) drawn = near * short.share * short.weight * (1 - short.along) * Math.min(1, weight * LOAD_RISE)
      }
      // where the clip has the knuckles now, moved by the share of the way from the clip's knuckles at the contact to the aim
      let kx = p[knuckle]! + part * (aim[0]! - contactKnuckle[0]!) - straight * strayX
      let ky = p[knuckle + 1]! + part * (aim[1]! - contactKnuckle[1]!) - straight * strayY
      let kz = p[knuckle + 2]! + part * (aim[2]! - contactKnuckle[2]!) - straight * strayZ
      if (drawn > 0) {
        const bx = p[shoulder]! - aim[0]!, by = p[shoulder + 1]! - aim[1]!, bz = p[shoulder + 2]! - aim[2]!
        const share = drawn / Math.max(1e-6, Math.hypot(bx, by, bz))
        kx += bx * share
        ky += by * share
        kz += bz * share
      }
      wanted[0] = kx
      wanted[1] = ky
      wanted[2] = kz
      askWrist(lift)
      // the trunk comes round first, as far as the blow's weight: the arm alone pushed forward (`lock`) would take the fist off the aim
      if (weight > 0 && !short?.still) {
        const left = STRIKE_TRUNK_MAX - own * (turned - (short ? short.turn : 0))
        const round = weight * Math.max(0, Math.min(left, Math.max(comeRoundOf(asked), comeRoundOf(wristAt))))
        if (round > 0 && twistTrunk(pose, own * round) !== 0) {
          poseSkeleton(skeleton, pose, posed, stand)
          askWrist(lift)
        }
      }
      // (of a jab or a cross: a hook ends on a bent elbow, and the palms of a shove are held by their wrists, not by the arm's length)
      if (straightBlow && !nearest && slideBlade(pose, stand, weight)) askWrist(lift)
      // the wrist's turn binds before its place (its ranges): where the hand then ends the knuckles miss by its turn's error, so the wrist is moved by the miss and solved again
      let bestMiss = Infinity
      for (let pass = 0; pass < AIM_PASSES; pass++) {
        ik.solve(pose, wristAt, wristTurn)
        poseSkeleton(skeleton, pose, posed, stand)
        const ex = asked[0]! - posed.position[knuckle]!, ey = asked[1]! - posed.position[knuckle + 1]!, ez = asked[2]! - posed.position[knuckle + 2]!
        const miss = Math.hypot(ex, ey, ez)
        if (nearest && miss < bestMiss) {
          bestMiss = miss
          best.set(pose)
        }
        if (miss < AIM_TOLERANCE) break
        wristAt[0] = wristAt[0]! + ex
        wristAt[1] = wristAt[1]! + ey
        wristAt[2] = wristAt[2]! + ez
      }
      if (nearest) pose.set(best)
      // never back behind the plane of the chest
      lock(pose, stand)
      at[0] = posed.position[knuckle]!
      at[1] = posed.position[knuckle + 1]!
      at[2] = posed.position[knuckle + 2]!
      return Math.hypot(at[0] - wanted[0]!, at[1] - wanted[1]!, at[2] - wanted[2]!)
    },
  }
}
