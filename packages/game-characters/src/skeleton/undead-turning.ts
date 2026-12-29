import { declaredPose } from './ground/solve'
import { groundOf } from './ground/clips'
import { GROUND_PARTS, lowestOf, partHeights } from './ground/volume'
import { bodyShellOf, depthIn } from './interaction/shell'
import { limitsOf, turnBody } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { settleByWeight } from './undead-weight'

/**
 * What a bite does to a person: the sickness on its feet (`sickPosesOf`), and the change on the floor once it has died of it (`undeadTurningOf`). How long each takes is the infection's
 * (`UNDEAD_INFECTION.accelerated` of game-characters-undead); how it looks is design, no source.
 */

type Angles = Readonly<Record<string, number>>
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t))
const smooth = (t: number): number => {
  const u = clamp01(t)
  return u * u * (3 - 2 * u)
}
const slotOf = (skeleton: Skeleton, name: string): number => poseSlot(skeleton, ...(name.split('.') as [string, string]))

// ---- on the floor

const LIMB = /^(upperArm|elbow|forearm|hand|fingers|knee|shank|heel|arch|ball|toes)/
const OF_ARM = /^(upperArm|elbow|forearm|hand|fingers)/
const TRUNK_PARTS = GROUND_PARTS.flatMap((part, n) => (LIMB.test(part) ? [] : [n]))
/** The four limbs: the parts of each, and what turns it. */
const LIMBS = (['L', 'R'] as const).flatMap((side) => [true, false].map((isArm) => ({
  parts: GROUND_PARTS.flatMap((part, n) => (LIMB.test(part) && OF_ARM.test(part) === isArm && part.endsWith(side) ? [n] : [])),
  turns: (isArm ? ['shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion'] : ['hip.flexion', 'hip.abduction', 'knee.flexion']).map((name) => name.replace('.', `${side}.`)),
})))
/** A limb in the way of the trunk that comes down on it is turned out of its way, this much at a time (degrees). */
const AWAY = { step: 3, most: 40, sinks: 0.004 } as const
/** The seconds the change is drawn for; asked for others, its moments keep their shares. */
const WHOLE = 8
/** One jolt of a muscle: when (s), how long it lasts, and what it throws. */
const JOLTS: readonly { readonly at: number; readonly lasts: number; readonly throws: Angles }[] = [
  { at: 1.5, lasts: 0.35, throws: { 'wristR.flexion': 34, 'elbowR.flexion': 10 } },
  { at: 1.95, lasts: 0.4, throws: { 'kneeL.flexion': 16, 'hipL.flexion': 8 } },
  { at: 2.3, lasts: 0.45, throws: { 'neck.twist': -30, 'head.lateralFlexion': 9, 'wristL.flexion': 38, 'elbowL.flexion': 20 } },
  { at: 2.6, lasts: 0.4, throws: { 'hipR.flexion': 24, 'kneeR.flexion': 38, 'elbowR.flexion': 18 } },
  { at: 2.85, lasts: 0.45, throws: { 'thoracic.twist': 9, 'neck.twist': 22, 'shoulderL.flexion': 22, 'elbowL.flexion': 44, 'kneeL.flexion': 24, 'hipL.flexion': 14 } },
  { at: 3.05, lasts: 0.4, throws: { 'thoracic.twist': -8, 'neck.twist': -26, 'shoulderR.abduction': 16, 'elbowR.flexion': 30, 'kneeR.flexion': 22, 'hipR.flexion': 14 } },
  { at: 7.35, lasts: 0.4, throws: { 'neck.twist': -20, 'wristR.flexion': 30, 'kneeL.flexion': 10 } },
]
/** The back bent off the floor: it stands on its head and its heels, its arms drawn up hard and its hands shut in. Up over `rises`, held, and dropped at once. */
const ARCH = { from: 5.45, rises: 0.5, until: 6.6, falls: 0.24 } as const
const ARCHED: Angles = {
  'lumbar.flexion': -26, 'thoracic.flexion': -24, 'neck.flexion': -38, 'neck.twist': 0, 'neck.lateralFlexion': 0, 'head.flexion': -16, 'jaw.opening': 34,
  'hipL.flexion': -16, 'hipL.abduction': 8, 'kneeL.flexion': 12, 'ankleL.dorsiflexion': -28, 'hipR.flexion': -16, 'hipR.abduction': 8, 'kneeR.flexion': 6, 'ankleR.dorsiflexion': -28,
  'shoulderL.flexion': 22, 'shoulderL.abduction': 24, 'elbowL.flexion': 122, 'wristL.flexion': 62, 'shoulderR.flexion': 30, 'shoulderR.abduction': 20, 'elbowR.flexion': 128, 'wristR.flexion': 66,
}
/** It throws itself from side to side: how far its trunk rolls (degrees) at each throw, to its left over 0, and when. No two are the same. */
const THROWS: readonly (readonly [at: number, degrees: number])[] = [[3.1, 0], [3.42, 34], [3.8, -46], [4.2, 52], [4.56, -40], [4.95, 44], [5.25, -20], [5.6, 0]]
/** Seconds each part comes behind the trunk: what is loose is whipped after it. */
const BEHIND = { head: 0.1, arms: 0.07, legs: 0.13 } as const
/** At a full throw (1: to its left): the head whips over, the arm of the other side flies across, the legs kick by turns. */
const WHIPS: readonly (readonly [part: keyof typeof BEHIND, name: string, degrees: number])[] = [
  ['head', 'neck.twist', 38], ['head', 'neck.lateralFlexion', 12], ['head', 'head.lateralFlexion', 8], ['head', 'thoracic.twist', 13], ['head', 'lumbar.twist', 7],
]
/** The same of the limb on the side it turns to, and on the one it turns from. */
const FLUNG: readonly (readonly [part: keyof typeof BEHIND, joint: string, to: number, from: number])[] = [
  ['arms', 'shoulder.flexion', 14, 62], ['arms', 'shoulder.abduction', 34, 6], ['arms', 'elbow.flexion', 58, 26], ['arms', 'wrist.flexion', 30, 12],
  ['legs', 'hip.flexion', 12, 46], ['legs', 'hip.abduction', 10, 2], ['legs', 'knee.flexion', 22, 68], ['legs', 'ankle.dorsiflexion', -14, -4],
]
const THROWN_MOST = 52
/** How far over it is `t` seconds in (-1 to 1, to its left over 0). */
const throwAt = (t: number): number => {
  const next = THROWS.findIndex(([at]) => at > t)
  if (next <= 0) return 0
  const [[from, was], [to, will]] = [THROWS[next - 1]!, THROWS[next]!]
  return (was + (will - was) * smooth((t - from) / (to - from))) / THROWN_MOST
}
/** What shakes while its muscles pull against each other: degrees and beats a second. */
const SHAKES: readonly (readonly [name: string, degrees: number, beats: number])[] = [
  ['elbowL.flexion', 4, 7.3], ['elbowR.flexion', 4, 8.1], ['wristL.flexion', 7, 9.2], ['wristR.flexion', 7, 8.6], ['neck.twist', 3.5, 6.7], ['head.lateralFlexion', 2.5, 7.9], ['jaw.opening', 5, 9.7], ['ankleL.dorsiflexion', 5, 8.3], ['ankleR.dorsiflexion', 5, 7.1],
]
/** How much of the arch, and of the shaking, there is `t` seconds into it. */
const archAt = (t: number): number => smooth((t - ARCH.from) / ARCH.rises) * (1 - clamp01((t - ARCH.until) / ARCH.falls) ** 2)
const shakeAt = (t: number): number => 0.35 * smooth((t - 2.6) / 1.2) * (1 - smooth((t - 6.6) / 0.6)) + 0.65 * archAt(t)

/**
 * A dead person on its back (`back`: where the fall leaves it) becoming one of them: it lies still, a hand and a foot jolt, then all of it in turn, it throws itself from side to side, its back bends off the floor, it drops, and lies as
 * it did: its way up goes on from there. A frame every `1 / samplesPerSecond` s.
 */
export const undeadTurningOf = (skeleton: Skeleton, back: MixablePose, seconds: number = WHOLE, samplesPerSecond = 30): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const count = Math.max(2, Math.round(seconds * samplesPerSecond))
  const { min, max } = limitsOf(skeleton)
  const { volume } = groundOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const angles = createPose(skeleton)
  const jolts = JOLTS.map(({ at, lasts, throws }) => ({ at, lasts, throws: Object.entries(throws).map(([name, value]) => [slotOf(skeleton, name), value] as const) }))
  const arched = Object.entries(ARCHED).map(([name, value]) => [slotOf(skeleton, name), value] as const)
  const shakes = SHAKES.map(([name, degrees, beats]) => [slotOf(skeleton, name), degrees, beats] as const)
  const whips = WHIPS.map(([part, name, degrees]) => [BEHIND[part], slotOf(skeleton, name), degrees] as const)
  const flung = FLUNG.flatMap(([part, name, to, from]) => (['L', 'R'] as const).map((side) => [BEHIND[part], slotOf(skeleton, name.replace('.', `${side}.`)), side === 'L' ? to : from, side === 'L' ? from : to] as const))
  // over which way it rolls: along its back, on the floor
  const [pelvis, neck] = [skeleton.index.get('pelvis')! * 3, skeleton.index.get('neck')! * 3]
  const [alongX, alongZ] = [back.position[neck]! - back.position[pelvis]!, back.position[neck + 2]! - back.position[pelvis + 2]!]
  const along = Math.hypot(alongX, alongZ) || 1
  /** Rolls the frame's trunk by `degrees`, to its left over 0: what `write` takes the rest of it from. */
  const roll = (frame: MixablePose, degrees: number): void => {
    const half = (degrees * Math.PI) / 360
    const [ax, az, c] = [(alongX / along) * Math.sin(half), (alongZ / along) * Math.sin(half), Math.cos(half)]
    const o = frame.orientation
    const [x, y, z, w] = [o[0]!, o[1]!, o[2]!, o[3]!]
    o[0] = c * x + ax * w - az * y
    o[1] = c * y + az * x - ax * z
    o[2] = c * z + az * w + ax * y
    o[3] = c * w - ax * x - az * z
  }
  const rootFrom = skeleton.slot[0]!
  const isRoot = (slot: number): boolean => slot < 3 || (slot >= rootFrom && slot < rootFrom + skeleton.slotCount[0]!)
  const heights = new Float64Array(GROUND_PARTS.length)
  const limbs = LIMBS.map(({ parts, turns }) => ({ parts, slots: turns.map((name) => slotOf(skeleton, name)) }))
  /** What is thrown from side to side comes down on its trunk: its arms and its legs are out from under it. */
  const clearLimbs = (frame: MixablePose): void => {
    const pose = (): number => {
      poseSkeleton(skeleton, angles, posed, false)
      const o = frame.orientation
      turnBody(posed, skeleton.count, o[0]!, o[1]!, o[2]!, o[3]!, frame.position[0]!, frame.position[1]!, frame.position[2]!)
      partHeights(volume, posed, heights)
      return TRUNK_PARTS.reduce((least, n) => Math.min(least, heights[n]!), Infinity)
    }
    for (let k = 0; k < angles.length; k++) if (isRoot(k)) angles[k] = 0
    limbs.forEach(({ parts, slots }) => {
      const under = (): number => {
        const floor = pose()
        return floor - Math.min(...parts.map((part) => heights[part]!))
      }
      let deep = under()
      for (let n = 0; n < AWAY.most && deep > AWAY.sinks; n++) {
        // the turn of it that brings it up the most
        let best: readonly [slot: number, value: number] | null = null
        for (const slot of slots) {
          const was = angles[slot]!
          for (const way of [AWAY.step, -AWAY.step]) {
            const value = Math.min(max[slot]!, Math.max(min[slot]!, was + way))
            angles[slot] = value
            const left = under()
            if (left < deep - 1e-5) {
              deep = left
              best = [slot, value]
            }
          }
          angles[slot] = was
        }
        if (!best) return
        angles[best[0]] = best[1]
      }
    })
  }
  /** `frame` in `angles`, its trunk turned and placed as it is; put on the floor when it is under it (`isLaid`: or over it). */
  const write = (frame: MixablePose, isLaid: boolean): void => {
    for (let k = 0; k < angles.length; k++) angles[k] = isRoot(k) ? 0 : Math.min(Math.max(max[k]!, frame.angles[k]!), Math.max(Math.min(min[k]!, frame.angles[k]!), angles[k]!))
    poseSkeleton(skeleton, angles, posed, false)
    const o = frame.orientation
    turnBody(posed, skeleton.count, o[0]!, o[1]!, o[2]!, o[3]!, frame.position[0]!, frame.position[1]!, frame.position[2]!)
    const low = lowestOf(volume, posed)
    const down = isLaid ? low : Math.min(0, low)
    frame.position.set(posed.position)
    for (let n = 1; n < frame.position.length; n += 3) frame.position[n] = frame.position[n]! - down
    frame.orientation.set(posed.orientation)
    for (let k = 0; k < angles.length; k++) if (!isRoot(k)) frame.angles[k] = angles[k]!
    frame.low = low - down
  }
  const timeOf = (k: number): number => (k / (count - 1)) * WHOLE
  const frames = Array.from({ length: count }, (_, k): MixablePose => {
    const t = timeOf(k)
    const frame = { position: Float64Array.from(back.position), orientation: Float64Array.from(back.orientation), angles: Float64Array.from(back.angles), low: back.low }
    angles.set(back.angles)
    for (const { at, lasts, throws } of jolts) {
      // thrown at once, falling back slowly
      const u = (t - at) / lasts
      if (u <= 0 || u >= 1) continue
      const share = u < 0.25 ? smooth(u / 0.25) : 1 - smooth((u - 0.25) / 0.75)
      for (const [slot, value] of throws) angles[slot] = angles[slot]! + value * share
    }
    for (const [behind, slot, degrees] of whips) angles[slot] = angles[slot]! + degrees * throwAt(t - behind)
    for (const [behind, slot, left, right] of flung) {
      const over = throwAt(t - behind)
      angles[slot] = angles[slot]! + (over > 0 ? left : right) * Math.abs(over)
    }
    roll(frame, throwAt(t) * THROWN_MOST)
    const arch = archAt(t)
    if (arch > 0) for (const [slot, value] of arched) angles[slot] = angles[slot]! + (value - angles[slot]!) * arch
    if (throwAt(t) !== 0) clearLimbs(frame)
    write(frame, true)
    return frame
  })
  // a body with no strength lies on all it has; bent, it is on its two ends
  settleByWeight(skeleton, frames, (k) => {
    // nor does one that throws itself about
    const strains = Math.max(Math.abs(throwAt(timeOf(k))), Math.abs(throwAt(timeOf(k) - 0.18)), Math.abs(throwAt(timeOf(k) + 0.18)))
    const lies = 1 - smooth(Math.max(archAt(timeOf(k)), strains) * 2)
    // it gives out slowly, and draws its legs back in for its way up
    const since = Math.min(smooth(k / 24), smooth((count - 1 - k) / 26))
    return { lies: lies * since, pushes: 0, legs: since, arms: lies * since }
  })
  frames.forEach((frame, k) => {
    const t = timeOf(k)
    const share = shakeAt(t)
    if (share <= 0) return
    angles.set(frame.angles)
    shakes.forEach(([slot, degrees, beats], n) => (angles[slot] = angles[slot]! + degrees * share * Math.sin((t * beats * seconds) / WHOLE * Math.PI * 2 + n * 1.7)))
    write(frame, false)
  })
  return { frames, duration: seconds }
}

// ---- on its feet

export type BittenSite = 'shoulder' | 'forearm' | 'leg'
type Side = 'L' | 'R'
/** The three ages of it, each as far as the next: it holds the wound with a chill in it; bent over, hardly holding on; its mind gone, its arms hanging, its legs giving. Said for a bite on its left. */
const SICK: readonly Angles[] = [
  { 'thoracic.flexion': 9, 'lumbar.flexion': 4, 'neck.flexion': 13, 'head.flexion': 8, 'neck.lateralFlexion': 5, 'shoulderL.flexion': 20, 'shoulderL.internalRotation': 42, 'elbowL.flexion': 86, 'shoulderR.flexion': 34, 'shoulderR.internalRotation': 46, 'elbowR.flexion': 88, 'kneeL.flexion': 8, 'kneeR.flexion': 6, 'hipL.flexion': 6, 'hipR.flexion': 5, 'ankleL.dorsiflexion': 3, 'ankleR.dorsiflexion': 2 },
  { 'thoracic.flexion': 26, 'lumbar.flexion': 18, 'neck.flexion': 20, 'head.flexion': 10, 'neck.lateralFlexion': 12, 'jaw.opening': 8, 'shoulderL.flexion': 26, 'shoulderL.internalRotation': 44, 'elbowL.flexion': 92, 'shoulderR.flexion': 38, 'shoulderR.internalRotation': 48, 'elbowR.flexion': 92, 'hipL.flexion': 26, 'kneeL.flexion': 28, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 16, 'kneeR.flexion': 20, 'ankleR.dorsiflexion': 10 },
  { 'thoracic.flexion': 20, 'lumbar.flexion': 14, 'lumbar.lateralFlexion': -7, 'thoracic.lateralFlexion': -9, 'neck.flexion': 34, 'neck.lateralFlexion': -18, 'neck.twist': 12, 'head.flexion': 12, 'jaw.opening': 17, 'shoulderL.flexion': 6, 'shoulderL.abduction': 7, 'elbowL.flexion': 16, 'wristL.flexion': 14, 'shoulderR.flexion': 12, 'shoulderR.abduction': 9, 'elbowR.flexion': 24, 'wristR.flexion': 18, 'hipL.flexion': 30, 'kneeL.flexion': 40, 'ankleL.dorsiflexion': 14, 'hipR.flexion': 18, 'kneeR.flexion': 30, 'ankleR.dorsiflexion': 14 },
]
/** What the first two are for a bite in a leg: bent down to it, its weight on the other. */
const ON_ONE_LEG: readonly Angles[] = [
  { 'lumbar.flexion': 20, 'thoracic.flexion': 24, 'lumbar.lateralFlexion': -6, 'hipL.flexion': 34, 'kneeL.flexion': 36, 'ankleL.dorsiflexion': 4, 'hipR.flexion': 16, 'kneeR.flexion': 14, 'ankleR.dorsiflexion': 4, 'shoulderL.internalRotation': 10, 'elbowL.flexion': 20 },
  { 'lumbar.flexion': 28, 'thoracic.flexion': 32, 'lumbar.lateralFlexion': -4, 'hipL.flexion': 46, 'kneeL.flexion': 50, 'ankleL.dorsiflexion': 6, 'hipR.flexion': 28, 'kneeR.flexion': 30, 'ankleR.dorsiflexion': 10, 'shoulderL.internalRotation': 8, 'elbowL.flexion': 14 },
]
const ARM: readonly (readonly [string, number])[] = [['shoulder.flexion', 20], ['shoulder.abduction', 16], ['shoulder.internalRotation', 20], ['elbow.flexion', 20]]
const MIDLINE = new Set(['lateralFlexion', 'twist'])

/** The poses of the sickness of one bitten on the `site` of its `side`: in the first two the other hand is on the wound (over the knee, of a leg). */
export const sickPosesOf = (skeleton: Skeleton, site: BittenSite, side: Side): readonly Float64Array[] => {
  const isMirrored = side === 'R'
  const free = isMirrored ? 'L' : 'R'
  const { min, max } = limitsOf(skeleton)
  const shell = bodyShellOf(skeleton)
  const posed: PosedSkeleton = createPosedSkeleton(skeleton)
  return SICK.map((said, n) => {
    const pose = declaredPose(skeleton, Object.fromEntries(Object.entries(site === 'leg' ? { ...said, ...ON_ONE_LEG[n] } : said).map(([name, value]) => {
      const [joint, axis] = name.split('.') as [string, string]
      if (!isMirrored) return [name, value]
      return /[LR]$/.test(joint) ? [`${joint.slice(0, -1)}${joint.endsWith('L') ? 'R' : 'L'}.${axis}`, value] : [name, MIDLINE.has(axis) ? -value : value]
    })))
    if (n === SICK.length - 1) return pose
    const at = (name: string, axis: number): number => posed.position[skeleton.index.get(name)! * 3 + axis]!
    const [a, b, share, up, ahead] = site === 'forearm' ? [`elbow${side}`, `wrist${side}`, 0.5, 0.03, 0.045] as const : site === 'leg' ? [`hip${side}`, `knee${side}`, 0.78, 0.02, 0.085] as const : ['neck', `shoulder${side}`, 0.7, 0.05, 0.05] as const
    const costOf = (): number => {
      poseSkeleton(skeleton, pose, posed, true)
      const goal = [0, 1, 2].map((axis) => at(a, axis) + (at(b, axis) - at(a, axis)) * share + [0, up, ahead][axis]!)
      const hand = Math.hypot(...[0, 1, 2].map((axis) => at(`middleMCP${free}`, axis) - goal[axis]!))
      const inside = depthIn(shell, posed, at(`wrist${free}`, 0), at(`wrist${free}`, 1), at(`wrist${free}`, 2), { torso: true, head: true }, 0.03) + depthIn(shell, posed, at(`elbow${free}`, 0), at(`elbow${free}`, 1), at(`elbow${free}`, 2), { torso: true }, 0.03)
      return hand + 3 * inside
    }
    const slots = ARM.map(([name]) => slotOf(skeleton, name.replace('.', `${free}.`)))
    let best = costOf()
    for (let round = 0, scale = 1; round < 30 && scale > 0.02; round++) {
      let isBetter = false
      slots.forEach((slot, k) => {
        for (const way of [1, -1]) {
          const was = pose[slot]!
          pose[slot] = Math.min(max[slot]!, Math.max(min[slot]!, was + way * scale * ARM[k]![1]))
          const cost = costOf()
          if (cost < best - 1e-7) {
            best = cost
            isBetter = true
            break
          }
          pose[slot] = was
        }
      })
      if (!isBetter) scale /= 2
    }
    for (const finger of ['index', 'middle', 'ring', 'little']) for (const [joint, degrees] of [['MCP', 38], ['PIP', 42]] as const) if (skeleton.index.has(`${finger}${joint}${free}`)) pose[slotOf(skeleton, `${finger}${joint}${free}.flexion`)] = degrees
    return pose
  })
}
