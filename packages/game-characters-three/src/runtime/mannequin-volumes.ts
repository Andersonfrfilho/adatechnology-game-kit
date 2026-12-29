import { skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'
import { LIMB_CUTS } from '../mannequin-gpu/bake'
import { MISSING, cutOfLimb } from '@adatechnology/game-crowd'
import type { CrowdShotBodyVolume, LimbSegment, Region } from '@adatechnology/game-crowd'

/** Which piece of its limb each joint moves (`LimbSegment`): 0 the arm or the thigh, 1 past the elbow or the knee, 2 past the wrist or the ankle. */
export const limbSegmentsOf = ({ count, defs, parent }: pure.Skeleton): readonly LimbSegment[] => {
  const segments: LimbSegment[] = []
  for (let j = 0; j < count; j++) {
    const { id } = defs[j]!
    segments.push(/^(elbow|knee)[LR]$/.test(id) ? 1 : /^(wrist|ankle)[LR]$/.test(id) ? 2 : (segments[parent[j]!] ?? 0))
  }
  return segments
}

/** Scratch for one ray candidate. The ray consumes these before asking for the next body. */
export function mannequinVolumes(skeleton: pure.Skeleton) {
  const { index, measures: m } = skeleton
  const shell = pure.interaction.bodyShellOf(skeleton)
  const joints: number[] = []
  const volumes: CrowdShotBodyVolume[] = []
  const joint = (id: string): number => index.get(id)!
  const segmentOf = limbSegmentsOf(skeleton)
  const add = (region: Region, a: number, b: number, radius: number, fatalHit = false): void => {
    joints.push(a, b)
    volumes.push({ region, start: [0, 0, 0], end: [0, 0, 0], radius, fatalHit, ...(region >= 2 ? { segment: segmentOf[a]! } : {}) })
  }
  // The skull's long axis follows the head, even on the ground. The jaw has its own, nonfatal contact.
  const head = joint('head')
  const radius = shell.head[4]!
  add(0, head, head, radius, true)
  add(0, joint('jaw'), joint('jaw'), radius * 0.55)
  add(1, joint('neck'), head, m.sections.neck.depth / 2)
  add(1, joint('thoracic'), joint('lumbar'), m.sections.torso.chest.breadth / 2)
  add(1, joint('lumbar'), joint('pelvis'), m.sections.torso.hips.breadth / 2)
  for (let i = 0; i < shell.capsules.length; i += 4) {
    const a = shell.capsules[i]!
    add(skeleton.defs[a]!.side === 'L' ? 2 : 3, a, shell.capsules[i + 1]!, (shell.capsules[i + 2]! + shell.capsules[i + 3]!) / 2)
  }
  const arms = ['L', 'R'].map(side => {
    const at = volumes.findIndex((_, k) => joints[k * 2] === joint('shoulder' + side) && joints[k * 2 + 1] === joint('elbow' + side))
    const intact = volumes[at]!
    return { at, intact, stump: { ...intact, retained: true } }
  })
  const legsAt = volumes.length
  for (const side of ['L', 'R']) {
    const region = side === 'L' ? 4 : 5
    add(region, joint('hip' + side), joint('knee' + side), m.sections.thigh.mid.breadth / 2)
    add(region, joint('knee' + side), joint('ankle' + side), m.sections.shank.mid.breadth / 2)
    add(region, joint('ankle' + side), joint('toes' + side), m.ankleHeight * 0.7)
  }
  // The baked pelvis keeps the upper part of a severed thigh. Use the same shortened axis for rays.
  const stumps = [legsAt, legsAt + 3].map((at) => ({ ...volumes[at]!, retained: true }))
  const intact = [volumes[legsAt]!, volumes[legsAt + 3]!]
  const lowers = ['L', 'R'].map((side) => [['elbow', 'wrist', true], ['knee', 'ankle', false]].flatMap(([from, to, isArm]) => {
    const k = volumes.findIndex((_, n) => joints[n * 2] === joint(`${from}${side}`) && joints[n * 2 + 1] === joint(`${to}${side}`))
    return k < 0 ? [] : [{ k, whole: volumes[k]!, stump: { ...volumes[k]!, retained: true }, isArm: isArm === true }]
  }))
  const placePoint = (out: Vec3, pose: skinning.BonePose, place: skinning.BodyPlace, c: number, s: number, j: number, dy = 0, dz = 0): void => {
    const p = pose.position
    let x = p[j * 3]!, y = p[j * 3 + 1]!, z = p[j * 3 + 2]!
    if (dy || dz) {
      const q = pose.orientation
      const a = q[4 * j]!, b = q[4 * j + 1]!, d = q[4 * j + 2]!, w = q[4 * j + 3]!
      const tx = 2 * (b * dz - d * dy), ty = -2 * a * dz, tz = 2 * a * dy
      x += w * tx + b * tz - d * ty
      y += dy + w * ty + d * tx - a * tz
      z += dz + w * tz + a * ty - b * tx
    }
    out[0] = place.x + c * x + s * z
    out[1] = (place.y ?? 0) + y
    out[2] = place.z - s * x + c * z
  }
  const headForward = shell.head[3]! - skeleton.reference[head * 3 + 2]!
  const top = m.stature - m.headJointHeight - radius
  return (pose: skinning.BonePose, place: skinning.BodyPlace, missing: number): readonly CrowdShotBodyVolume[] => {
    const c = Math.cos(place.yaw), s = Math.sin(place.yaw)
    for (let k = 0; k < volumes.length; k++) {
      const v = volumes[k]!
      placePoint(v.start, pose, place, c, s, joints[2 * k]!, k === 0 ? Math.min(top, radius * 0.65) : 0, k === 0 ? headForward : 0)
      placePoint(v.end, pose, place, c, s, joints[2 * k + 1]!, k === 0 ? top : 0, k === 0 ? headForward : 0)
    }
    for (let side = 0; side < 2; side++) {
      const arm = arms[side]!
      if (arm.at >= 0) {
        const lostArm = missing & (side === 0 ? MISSING.ARM_L : MISSING.ARM_R)
        // gone with its side of the chest, it left no stump
        const hasStump = lostArm && !(missing & (side === 0 ? MISSING.SIDE_L : MISSING.SIDE_R))
        const upper = volumes[arm.at] = hasStump ? arm.stump : arm.intact
        if (hasStump) {
          const length = Math.hypot(upper.end[0] - upper.start[0], upper.end[1] - upper.start[1], upper.end[2] - upper.start[2])
          const share = Math.max(0, 0.46 - upper.radius / length)
          for (let axis = 0; axis < 3; axis++) upper.end[axis] = upper.start[axis]! + share * (upper.end[axis]! - upper.start[axis]!)
        }
      }
      const at = legsAt + 3 * side
      const lost = missing & (side === 0 ? MISSING.LEG_L : MISSING.LEG_R)
      const v = volumes[at] = lost ? stumps[side]! : intact[side]!
      if (lost) {
        const share = 0.75 - v.radius / m.thigh
        for (let axis = 0; axis < 3; axis++) v.end[axis] = v.start[axis]! + share * (v.end[axis]! - v.start[axis]!)
      }
      for (const { k, whole, stump, isArm } of lowers[side]!) {
        // what is left of a forearm or a shin torn through its middle
        const isTorn = cutOfLimb(missing, isArm ? 2 + side as Region : 4 + side as Region) === 1
        const lower = volumes[k] = isTorn ? stump : whole
        if (!isTorn) continue
        const length = Math.hypot(lower.end[0] - lower.start[0], lower.end[1] - lower.start[1], lower.end[2] - lower.start[2])
        const share = Math.max(0, (isArm ? LIMB_CUTS.forearm : LIMB_CUTS.shin) - lower.radius / length)
        for (let axis = 0; axis < 3; axis++) lower.end[axis] = lower.start[axis]! + share * (lower.end[axis]! - lower.start[axis]!)
      }
    }
    return volumes
  }
}
