import { createFloorContact } from './floor-contact'
import { groundOf } from './ground/clips'
import { lowestOf } from './ground/volume'
import { curveThrough } from './keyed-poses'
import { limitsOf, mixablePoseOf } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/** A move of a few steps told by where each foot goes and how the trunk, the head and the arms go meanwhile; the crowd moves the body by `alongAt`, and the foot that carries it stays where it was set down. */
export type StepMove = {
  readonly seconds: number
  /** Metres ahead of where it began, by the second. */
  readonly alongAt: (seconds: number) => number
  /** How high the hips are, of what they are standing. */
  readonly hips: readonly (readonly [at: number, share: number])[]
  readonly left: Track
  readonly right: Track
  readonly keys: readonly StepKey[]
  /** Goes round and round: what comes behind the hips goes on from the end of the last one. */
  readonly isCyclic?: boolean
  /** The edge both hands hold on to from above, palms down on it: how far ahead of the hips and how high over the floor its feet were on (m), by the second; left out, the arms go by the keys. */
  readonly holdsAt?: (seconds: number) => readonly [ahead: number, high: number]
  /** A heel that is up leaves the ball of the foot and the toes flat on the floor, and comes up by itself before the ankle is at its end; left out, the foot goes up on its tip. */
  readonly isOnBall?: boolean
  /** The forearm goes after the upper arm, and the hand after both; left out, the arm goes as one. */
  readonly isLooseArmed?: boolean
}
type Angles = Readonly<Record<string, number>>
/** Each foot: where its ankle is ahead, how high over standing, and how far its heel is up (degrees), by the second. */
export type Track = readonly (readonly [at: number, ahead: number, up: number, heel: number])[]
type Part = 'trunk' | 'head' | 'arms'
/** Seconds each part comes behind the hips. */
const BEHIND: Readonly<Record<Part, number>> = { trunk: 0, arms: 0.03, head: 0.05 }
/** And what of a loose arm comes behind its shoulder. */
const FOREARM = 0.05
const HAND = 0.1
const looseOf = (joint: string): number => (/^(elbow|forearm)/.test(joint) ? FOREARM : /^wrist/.test(joint) ? HAND : 0)
export type StepKey = { readonly at: number; readonly part: Part; readonly angles: Angles }
/** A leg of this length lifts its feet as high as the keys say; another's by its own. */
const LEG = 0.86
const STRADDLE = 5
/** How many times a leg is solved again for the heel its ankle had to lift. */
const ANKLE_PASSES = 6
/** Degrees short of its end at which an ankle has the heel come up. */
const ANKLE_EASE = 5
/** Metres from the ball of the foot to the tip of the toes, and how high a foot is (m) once they are in line with it. */
const [TOES, TOES_LEAVE] = [0.07, 0.1]
/** Metres from the ankle to the tip of the foot, which stays on the floor as the heel goes up. */
const BALL = 0.17
const DEG = 180 / Math.PI
/** How many times an arm is solved for where its hand holds, and what bends the trunk it hangs from. */
const HOLD_PASSES = 7
/** And its wrist for how the hand lies there. */
const LAY_PASSES = 4
/** A hand on an edge: how far the wrist is over it and past it (m; less than 0: short of it, the forearm down the face and only the hand over), the forearm's turn that lays the palm down, how the fingers close on it (degrees), and the flesh under them (m). */
const GRIP = { over: 0.045, past: -0.02, pronation: 78, knuckle: 14, finger: 22, flesh: 0.018 } as const
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const TRUNK_BENDS = ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion'] as const
/** Shares of a leg's length: from which on it straightens ever less, and what it never goes past. A foot asked for out of reach leaves the floor, it does not lock the knee and snap it loose. */
const [EASES, STRAIGHT] = [0.985, 0.998]
const reachOf = (far: number, length: number): number => {
  const [free, left] = [EASES * length, (STRAIGHT - EASES) * length]
  return far <= free ? far : free + left * (1 - Math.exp((free - far) / left))
}

/** The frames of `move`, the hips over the body's place. `isMirrored`: its left is its right. */
export const stepMoveOf = (skeleton: Skeleton, { seconds, alongAt, hips, left, right, keys, holdsAt, isCyclic = false, isOnBall = false, isLooseArmed = false }: StepMove, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const count = Math.ceil(seconds * samplesPerSecond) + 1
  const { min, max } = limitsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const liftOf = createFloorContact(skeleton)
  const placeOf = (joint: string): readonly [number, number, number] => {
    const at = skeleton.index.get(joint)! * 3
    return [posed.position[at]!, posed.position[at + 1]!, posed.position[at + 2]!]
  }
  poseSkeleton(skeleton, createPose(skeleton), posed, false)
  const [hip, knee, ankle, root] = [placeOf('hipL'), placeOf('kneeL'), placeOf('ankleL'), placeOf('pelvis')]
  const [thigh, shank] = [hip[1] - knee[1], knee[1] - ankle[1]]
  const scale = (thigh + shank) / LEG
  // how high the ankle goes over standing as the heel lifts by an angle, the ball of the foot on the floor
  const [ball, instep] = isOnBall ? [placeOf('toesL')[2] - ankle[2], ankle[1] - placeOf('toesL')[1]] : [BALL * scale, 0]
  const tipped = (heel: number): number => ball * Math.sin(heel / DEG) - instep * (1 - Math.cos(heel / DEG))
  const sideOf = (joint: string): string => (isMirrored && /[LR]$/.test(joint) ? `${joint.slice(0, -1)}${joint.endsWith('L') ? 'R' : 'L'}` : joint)
  const slotOf = (name: string): number => {
    const [joint, axis] = name.split('.') as [string, string]
    return poseSlot(skeleton, sideOf(joint), axis)
  }
  const tracks = (['trunk', 'head', 'arms'] as const).flatMap((part) => {
    const own = keys.filter((key) => key.part === part)
    return Object.keys(own[0]!.angles).map((name) => ({
      slot: slotOf(name),
      behind: BEHIND[part] + (isLooseArmed ? looseOf(name) : 0),
      valueAt: curveThrough(own.map(({ at }) => at), own.map(({ angles }) => angles[name]! * (isMirrored && /\.(twist|lateralFlexion)$/.test(name) ? -1 : 1))),
    }))
  })
  const hipsAt = curveThrough(hips.map(([at]) => at), hips.map(([, share]) => share))
  const feet = ([['L', left], ['R', right]] as const).map(([side, track]) => {
    const curve = (n: 1 | 2 | 3) => curveThrough(track.map(([at]) => at), track.map((key) => key[n]))
    return { joint: sideOf(`hip${side}`), ahead: curve(1), up: curve(2), heel: curve(3), hip: slotOf(`hip${side}.flexion`), spread: slotOf(`hip${side}.abduction`), knee: slotOf(`knee${side}.flexion`), ankle: slotOf(`ankle${side}.dorsiflexion`), toes: slotOf(`toes${side}.extension`) }
  })
  const pelvis = slotOf('pelvis.flexion')
  const arms = (['L', 'R'] as const).map((side) => {
    const [shoulder, elbow, wrist] = [placeOf(`shoulder${side}`), placeOf(`elbow${side}`), placeOf(`wrist${side}`)]
    return { joint: `shoulder${side}`, wrist: `wrist${side}`, swing: slotOf(`shoulder${side}.flexion`), bend: slotOf(`elbow${side}.flexion`), upper: shoulder[1] - elbow[1], fore: Math.hypot(...elbow.map((v, c) => v - wrist[c]!)),
      finger: `middleDIP${side}`, turn: slotOf(`forearm${side}.pronation`), hand: slotOf(`wrist${side}.flexion`), knuckles: FINGERS.map((finger) => slotOf(`${finger}MCP${side}.flexion`)), fingers: FINGERS.map((finger) => slotOf(`${finger}PIP${side}.flexion`)) }
  })
  /** Puts both wrists of `angles` where they hold on, the elbows under them. */
  const holdOn = (angles: Float64Array, edge: number, top: number): void => {
    const [ahead, over] = [edge + GRIP.past, top + GRIP.over]
    for (const { joint, finger, wrist, swing, bend, upper, fore, turn, hand, knuckles, fingers } of arms) {
      angles[turn] = fitted(turn, GRIP.pronation)
      for (const slot of knuckles) angles[slot] = fitted(slot, GRIP.knuckle)
      for (const slot of fingers) angles[slot] = fitted(slot, GRIP.finger)
      const [shoulderAt, wristAt] = [sideOf(joint), sideOf(wrist)]
      // what the shoulder is off the plane it is solved in is made up for by asking past the place
      let [moreAhead, moreUp] = [0, 0]
      for (let pass = 0; pass < HOLD_PASSES; pass++) {
        poseSkeleton(skeleton, angles, posed, false)
        const [from, at, hipsAt] = [placeOf(shoulderAt), placeOf(wristAt), placeOf('pelvis')]
        if (pass > 0) {
          moreAhead += ahead - (at[2] - hipsAt[2])
          moreUp += over - (at[1] - hipsAt[1])
        }
        const [z, down] = [ahead + moreAhead - (from[2] - hipsAt[2]), from[1] - hipsAt[1] - over - moreUp]
        const far = Math.min((upper + fore) * STRAIGHT, Math.max(Math.abs(upper - fore) + 0.02, Math.hypot(z, down)))
        const folds = Math.PI - Math.acos(Math.max(-1, Math.min(1, (upper * upper + fore * fore - far * far) / (2 * upper * fore))))
        const world = Math.atan2(z, down) - Math.asin(Math.min(1, (fore * Math.sin(folds)) / far))
        angles[swing] = fitted(swing, world * DEG + TRUNK_BENDS.reduce((sum, slot) => sum + angles[slotOf(slot)]!, 0))
        angles[bend] = fitted(bend, folds * DEG)
      }
      // the hand lies on the top, however steep and from whichever side the forearm comes to it
      for (let pass = 0; pass < LAY_PASSES; pass++) {
        poseSkeleton(skeleton, angles, posed, false)
        const [at, tip, hipsAt] = [placeOf(wristAt), placeOf(sideOf(finger)), placeOf('pelvis')]
        const long = Math.hypot(tip[0] - at[0], tip[1] - at[1], tip[2] - at[2])
        const falls = Math.max(-0.5, Math.min(0.5, (at[1] - hipsAt[1] - top - GRIP.flesh) / long))
        angles[hand] = fitted(hand, angles[hand]! + (Math.asin(Math.max(-1, Math.min(1, (tip[1] - at[1]) / long))) + Math.asin(falls)) * DEG)
      }
    }
  }
  const fitted = (slot: number, value: number): number => (max[slot]! > min[slot]! ? Math.min(max[slot]!, Math.max(min[slot]!, value)) : value)
  const frames = Array.from({ length: count }, (_, k): MixablePose => {
    const t = Math.min(seconds, k / samplesPerSecond)
    const angles = createPose(skeleton)
    for (const { slot, behind, valueAt } of tracks) angles[slot] = fitted(slot, valueAt(isCyclic ? (t - behind + seconds) % seconds : Math.max(0, t - behind)))
    for (const { spread } of feet) angles[spread] = STRADDLE
    // the trunk alone first, for where it leaves the hips
    poseSkeleton(skeleton, angles, posed, false)
    const pelvisAt = placeOf('pelvis')
    const high = ankle[1] + (root[1] - ankle[1]) * hipsAt(t)
    for (const foot of feet) {
      const from = placeOf(foot.joint)
      // an ankle that bends no farther lifts the heel, the ball of the foot stays where it is
      let heel = foot.heel(t)
      // the toes are flat under a heel that is up, and go back in line as the foot leaves the floor or is laid on its back: by then they hang under it
      const flatOf = (at: number, tip: number): number => (tip > 90 ? 0 : Math.max(0, tip) * Math.max(0, 1 - foot.up(at) / TOES_LEAVE))
      const hangs = (at: number, tip: number): number => (isOnBall ? TOES * scale * Math.sin(Math.max(0, tip - Math.min(max[foot.toes]!, flatOf(at, tip))) / DEG) : 0)
      for (let pass = 0; pass < ANKLE_PASSES; pass++) {
        const down = high + from[1] - pelvisAt[1] - ankle[1] - (heel > 90 ? tipped(heel) + foot.up(t) * scale : Math.max(foot.up(t) * scale, tipped(Math.max(0, heel)) + hangs(t, heel)))
        const ahead = foot.ahead(t) - alongAt(t) - (from[2] - pelvisAt[2])
        const reach = reachOf(Math.hypot(down, ahead), thigh + shank)
        const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + shank * shank - reach * reach) / (2 * thigh * shank))))
        const forward = Math.atan2(ahead, down) + Math.asin((shank * Math.sin(bend)) / reach)
        angles[foot.hip] = fitted(foot.hip, forward * DEG + angles[pelvis]!)
        angles[foot.knee] = fitted(foot.knee, bend * DEG)
        const asks = (bend - forward) * DEG - heel
        angles[foot.ankle] = fitted(foot.ankle, asks)
        const over = asks - (isOnBall ? max[foot.ankle]! - ANKLE_EASE : angles[foot.ankle]!)
        if (over < 0.2) break
        heel += over
      }
      if (isOnBall) angles[foot.toes] = fitted(foot.toes, flatOf(t, heel))
    }
    const hold = holdsAt?.(t)
    if (hold) holdOn(angles, hold[0], hold[1] - high)
    poseSkeleton(skeleton, angles, posed, false)
    const frame = mixablePoseOf(skeleton, posed)
    const now = skeleton.index.get('pelvis')! * 3
    const [x, z] = [frame.position[now]!, frame.position[now + 2]!]
    const y = frame.position[now + 1]! - high
    for (let n = 0; n < frame.position.length; n += 3) {
      frame.position[n] = frame.position[n]! - x
      frame.position[n + 1] = frame.position[n + 1]! - y
      frame.position[n + 2] = frame.position[n + 2]! - z
    }
    // an ankle that bends no farther leaves the toes in the floor: up by that much, never down
    const lift = Math.max(0, liftOf(frame, { armL: false, armR: false, legL: false, legR: false }))
    for (let n = 1; n < frame.position.length; n += 3) frame.position[n] = frame.position[n]! + lift
    // a stride has a moment in the air, and hung by its hands it has nothing on the floor
    frame.low = lowestOf(groundOf(skeleton).volume, frame)
    return frame
  })
  return { frames, duration: seconds }
}
