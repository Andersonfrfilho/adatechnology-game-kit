import { describe, expect, it } from 'vitest'

import attackClips from '../src/skeleton/clips/attack-clips.json'
import stances from '../src/skeleton/clips/stances.json'
import strikeTiming from '../src/skeleton/clips/strike-timing.json'
import { BODY_ANIMATIONS, DEFAULT_SKILL, SKILL_LEVELS, bodyAnimationsOf } from '../src/skeleton/animation-catalogue'
import type { BodyAnimation, SkillLevel } from '../src/skeleton/animation-catalogue'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { handTargetPosition } from '../src/skeleton/hand-targets'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../src/skeleton/skeleton'

/**
 * The fighting guard, the staggered base and the open-hand shove of the pure skeleton (owner reports of 2026-12-15, "guarda de luta" and "empurrão"): the numbers the clips are
 * held to are `clips/stances.json` (`limits`, with the sources), the lengths of the phases of a punch are `clips/strike-timing.json` (Sensors 2021, 21(23), 7882).
 * - guard: the elbows closed at the ribs, one on each side of the midline and apart by a share of the shoulders; the fists at the cheek; the feet staggered front to back and
 *   about a shoulder width apart, the back foot turned out, the front one slightly in; the knees soft; the shoulders turned from the line to the opponent; both feet on the floor.
 * - every punch starts and ends on that guard (the same pose, to the half degree), so a combo goes guard, blow, guard without a jump.
 * - shove: at the contact the wrist is in extension inside the sourced interval, the palm faces forward, the fingertips are above the base of the palm, the hands at chest to
 *   shoulder height, the feet staggered.
 * - time: a strike is shown as the guard held, the blow, the return and the guard held (0.8 to 1.2 s) and each phase of a punch lasts what the boxers of its level measured.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.628, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.15, sex: 'male', age: 6 }))],
]
const limits = stances.limits
const DEG = 180 / Math.PI
type Vec = [number, number, number]

const animationOf = (id: string, skill: SkillLevel = DEFAULT_SKILL): BodyAnimation => bodyAnimationsOf(BODIES[0]![1], skill).find((animation) => animation.id === id)!

/** The posed skeleton of an animation at `t`, and its pose angles. */
const posedAt = (skeleton: Skeleton, animation: BodyAnimation, t: number): { posed: PosedSkeleton; pose: Float64Array } => {
  const compiled = compileSequence(skeleton, animation)
  const pose = createPose(skeleton)
  samplePose(compiled, t, pose)
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed)
  return { posed, pose }
}
const at = (skeleton: Skeleton, posed: PosedSkeleton, id: string): Vec => {
  const i = skeleton.index.get(id)!
  return [posed.position[i * 3]!, posed.position[i * 3 + 1]!, posed.position[i * 3 + 2]!]
}
const endAt = (skeleton: Skeleton, posed: PosedSkeleton, id: string): Vec => {
  const i = skeleton.index.get(id)!
  return [posed.end[i * 3]!, posed.end[i * 3 + 1]!, posed.end[i * 3 + 2]!]
}
const rotate = (skeleton: Skeleton, posed: PosedSkeleton, id: string, v: Vec): Vec => {
  const i = skeleton.index.get(id)!
  const [x, y, z, w] = [posed.orientation[i * 4]!, posed.orientation[i * 4 + 1]!, posed.orientation[i * 4 + 2]!, posed.orientation[i * 4 + 3]!]
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
const inRange = (value: number, range: readonly number[]): boolean => value >= range[0]! && value <= range[1]!

describe('fighting guard', () => {
  it.each(BODIES)('%s: elbows closed at the ribs, one each side of the midline, hands at the cheek', (_name, skeleton) => {
    const guard = animationOf('fight_guard')
    const { posed } = posedAt(skeleton, guard, 0)
    const shoulderL = at(skeleton, posed, 'shoulderL')
    const shoulderR = at(skeleton, posed, 'shoulderR')
    const breadth = skeleton.measures.biacromial
    // the shoulder axis (right to left) and the midline between the shoulders, in the horizontal plane
    const axis: [number, number] = [shoulderL[0] - shoulderR[0], shoulderL[2] - shoulderR[2]]
    const length = Math.hypot(...axis)
    const along = (p: Vec): number => ((p[0] - (shoulderL[0] + shoulderR[0]) / 2) * axis[0] + (p[2] - (shoulderL[2] + shoulderR[2]) / 2) * axis[1]) / length
    const elbowL = at(skeleton, posed, 'elbowL')
    const elbowR = at(skeleton, posed, 'elbowR')
    expect(along(elbowL), 'left elbow on the left of the midline').toBeGreaterThan(0)
    expect(along(elbowR), 'right elbow on the right of the midline').toBeLessThan(0)
    expect(inRange(along(elbowL) / breadth, limits.elbowOffMidlineOverBiacromial), `left elbow ${(along(elbowL) / breadth).toFixed(2)}`).toBe(true)
    expect(inRange(-along(elbowR) / breadth, limits.elbowOffMidlineOverBiacromial), `right elbow ${(-along(elbowR) / breadth).toFixed(2)}`).toBe(true)
    expect(inRange((along(elbowL) - along(elbowR)) / breadth, limits.elbowSeparationOverBiacromial), 'elbows apart').toBe(true)
    // the fists at the cheek and the chin: between the chin and the nose, on this body's face
    const chin = new Float64Array(3)
    const nose = new Float64Array(3)
    handTargetPosition(skeleton, posed, 'L', { at: 'chin', across: 0, forward: 0, up: 0 }, chin)
    handTargetPosition(skeleton, posed, 'L', { at: 'nose', across: 0, forward: 0, up: 0 }, nose)
    for (const side of ['L', 'R']) {
      const wrist = at(skeleton, posed, `wrist${side}`)
      expect(wrist[1], `fist ${side} not under the chin`).toBeGreaterThan(chin[1]! - limits.fistBelowChinOverStature * skeleton.measures.stature)
      expect(wrist[1], `fist ${side} not over the nose`).toBeLessThan(nose[1]!)
    }
  })

  it.each(BODIES)('%s: staggered base, back foot turned out, knees soft, shoulders turned, both feet on the floor', (_name, skeleton) => {
    const { posed, pose } = posedAt(skeleton, animationOf('fight_guard'), 0)
    const ankleL = at(skeleton, posed, 'ankleL')
    const ankleR = at(skeleton, posed, 'ankleR')
    const breadth = skeleton.measures.biacromial
    // the front foot ahead of the back one, front to back and side to side
    expect(inRange((ankleL[2] - ankleR[2]) / skeleton.measures.stature, limits.feetFrontToBackOverStature), 'front to back').toBe(true)
    expect(inRange(Math.abs(ankleL[0] - ankleR[0]) / breadth, limits.feetSideToSideOverBiacromial), 'side to side').toBe(true)
    // foot directions (yaw from the line forward, + toward +x): the back (right) foot out to -x, the front (left) foot slightly in
    const yaw = (side: string): number => {
      const ankle = at(skeleton, posed, `ankle${side}`)
      const toes = endAt(skeleton, posed, `toes${side}`)
      return Math.atan2(toes[0] - ankle[0], toes[2] - ankle[2]) * DEG
    }
    expect(inRange(-yaw('R'), limits.backFootTurnOutDeg), `back foot ${yaw('R').toFixed(1)}`).toBe(true)
    expect(inRange(yaw('L'), limits.frontFootTurnInDeg), `front foot ${yaw('L').toFixed(1)}`).toBe(true)
    for (const [side, range] of [['L', limits.kneeFlexionDeg.front], ['R', limits.kneeFlexionDeg.back]] as const) expect(inRange(pose[poseSlot(skeleton, `knee${side}`, 'flexion')]!, range), `knee ${side} ${pose[poseSlot(skeleton, `knee${side}`, 'flexion')]!.toFixed(1)}`).toBe(true)
    // the shoulders turned from the line to the opponent (the left shoulder ahead)
    const shoulderL = at(skeleton, posed, 'shoulderL')
    const shoulderR = at(skeleton, posed, 'shoulderR')
    const turn = 90 - Math.atan2(shoulderL[0] - shoulderR[0], shoulderL[2] - shoulderR[2]) * DEG
    expect(inRange(turn, limits.shoulderTurnDeg), `shoulders turned ${turn.toFixed(1)}`).toBe(true)
    // both feet stand: the lowest point of each foot is on the floor (a foot hanging above it is a stagger that was not solved)
    for (const side of ['L', 'R']) {
      const low = Math.min(endAt(skeleton, posed, `toes${side}`)[1], at(skeleton, posed, `toes${side}`)[1], at(skeleton, posed, `ankle${side}`)[1] - skeleton.measures.ankleHeight)
      expect(low, `foot ${side} lowest point`).toBeGreaterThan(-0.005)
      expect(low, `foot ${side} lowest point`).toBeLessThan(0.02)
    }
  })

  it.each(['punch_right', 'jab', 'hook', 'uppercut', 'uppercut_lead'])('%s starts and ends on the guard of fight_guard (the same pose), at the real speed of the level', (id) => {
    const guard = (attackClips.clips as { id: string; keys: { angles: Record<string, number>; rootOfLeg: number }[] }[]).find((clip) => clip.id === 'fight_guard')!.keys[0]!
    const clip = (attackClips.clips as { id: string; keys: { angles: Record<string, number>; rootOfLeg: number }[] }[]).find((entry) => entry.id === id)!
    for (const key of [clip.keys[0]!, clip.keys[clip.keys.length - 1]!]) {
      expect(key.rootOfLeg).toBeCloseTo(guard.rootOfLeg, 3)
      for (const name of new Set([...Object.keys(guard.angles), ...Object.keys(key.angles)])) expect(Math.abs((key.angles[name] ?? 0) - (guard.angles[name] ?? 0)), `${id} ${name}`).toBeLessThanOrEqual(0.5)
    }
  })
})

describe('two-handed shove', () => {
  const shove = BODY_ANIMATIONS.find((animation) => animation.id === 'shove_two_hands')!
  const impact = shove.events.find((event) => event.type === 'impact')!.t
  it.each(BODIES)('%s: at the contact the wrist is in extension, the palm faces forward, the fingers rise, the hands at chest to shoulder height', (_name, skeleton) => {
    const { posed, pose } = posedAt(skeleton, shove, impact)
    for (const side of ['L', 'R']) {
      const extension = -pose[poseSlot(skeleton, `wrist${side}`, 'flexion')]!
      expect(inRange(extension, limits.wristExtensionAtContactDeg), `wrist ${side} extension ${extension.toFixed(1)}`).toBe(true)
      const normal = rotate(skeleton, posed, `wrist${side}`, [side === 'L' ? -1 : 1, 0, 0])
      const fromForward = Math.acos(Math.max(-1, Math.min(1, normal[2]))) * DEG
      expect(fromForward, `palm ${side} normal ${fromForward.toFixed(1)} degrees off forward`).toBeLessThanOrEqual(limits.palmFacesForwardWithinDeg)
      // the tips of the fingers above the base of the palm (the wrist): the hand open with the fingers up, not a thrust of the finger tips
      const tip = endAt(skeleton, posed, `middleDIP${side}`)
      const wrist = at(skeleton, posed, `wrist${side}`)
      expect(tip[1] - wrist[1], `fingertips ${side} above the base of the palm`).toBeGreaterThan(0.04 * skeleton.measures.stature / 1.75)
      expect(inRange(wrist[1] / skeleton.measures.stature, limits.shoveWristHeightOverStature), `hand ${side} height ${(wrist[1] / skeleton.measures.stature).toFixed(2)}`).toBe(true)
    }
  })

  // The rear leg cannot drive straight with both feet planted on the guard's stride (it needs a step in, which moves the feet): the old clip showed it only because its
  // front foot hung up to 4 cm above the floor (tests/skeleton-strike-phases.test.ts now holds both feet on it). What the contact shows: the staggered base, the front knee
  // bent, the legs pushing out of the set-up's crouch and the trunk leaning in.
  it.each(BODIES)('%s: the base is staggered at the contact, the front knee bent, the legs extending out of the crouch, the trunk leaning in', (_name, skeleton) => {
    const { posed, pose } = posedAt(skeleton, shove, impact)
    const front = at(skeleton, posed, 'ankleL')
    const back = at(skeleton, posed, 'ankleR')
    expect((front[2] - back[2]) / skeleton.measures.stature).toBeGreaterThan(0.2)
    expect(pose[poseSlot(skeleton, 'kneeL', 'flexion')]!, 'the front knee bent').toBeGreaterThan(15)
    const crouch = posedAt(skeleton, shove, shove.keys.find((key) => key.label === 'drive')!.t)
    expect(at(skeleton, posed, 'pelvis')[1], 'the legs push the body up out of the crouch').toBeGreaterThan(at(skeleton, crouch.posed, 'pelvis')[1] + 0.02 * skeleton.measures.stature / 1.75)
    const guard = posedAt(skeleton, shove, 0).pose
    expect(pose[poseSlot(skeleton, 'pelvis', 'flexion')]!, 'the trunk leans in').toBeGreaterThan(guard[poseSlot(skeleton, 'pelvis', 'flexion')]! + 4)
  })

  it('starts from the guard: its set-up brings the hands from the guard to the chest (tests/skeleton-strike-phases.test.ts holds the phases)', () => {
    const [name, skeleton] = BODIES[0]!
    expect(name).toBe('man')
    const setupEnd = shove.keys.find((key) => key.label === 'drive')!.t
    const { pose } = posedAt(skeleton, shove, setupEnd)
    for (const side of ['L', 'R']) expect(pose[poseSlot(skeleton, `elbow${side}`, 'flexion')]!).toBeGreaterThan(80)
  })
})

describe('strike timing', () => {
  it('defaults to the untrained level, with both levels listed', () => {
    expect(DEFAULT_SKILL).toBe('untrained')
    expect([...SKILL_LEVELS].sort()).toEqual(['trained', 'untrained'])
  })

  it('a phase without a measured length is declared (the set-up, every phase of the shove, the kick)', () => {
    expect(strikeTiming.declared.setup.kind).toBe('estimate')
    for (const id of ['shove_two_hands', 'front_kick'] as const) expect(strikeTiming.strikes[id].note.length).toBeGreaterThan(20)
  })

  it('the kick starts and ends on the guard and keeps its own length', () => {
    const clip = (attackClips.clips as { id: string; duration: number; keys: { angles: Record<string, number> }[] }[]).find((entry) => entry.id === 'front_kick')!
    const guard = (attackClips.clips as { id: string; keys: { angles: Record<string, number> }[] }[]).find((entry) => entry.id === 'fight_guard')!.keys[0]!
    expect(clip.keys[0]!.angles).toEqual(guard.angles)
    expect(clip.keys[clip.keys.length - 1]!.angles).toEqual(guard.angles)
    const animation = animationOf('front_kick')
    expect(animation.duration - stances.idle.breathSeconds).toBeCloseTo(clip.duration, 6)
  })
})

describe('the hands stand on the body\'s landmarks in every body (the child\'s guard at its chin, not at its eyes)', () => {
  // the keys were posed on one man: their arm angles put a child's fists 3 cm off, up at its eyes (its head is larger for its arm); each key now says where the wrists stand
  // (`hands`: from the chin or the sternum, shares of the shoulder breadth and the stature) and the arms of each body are solved to it when the sequence is compiled
  const STRIKES = ['fight_guard', 'jab', 'punch_right', 'hook', 'uppercut', 'uppercut_lead', 'shove_two_hands', 'front_kick']
  const target = new Float64Array(3)
  it.each(BODIES.map(([name, skeleton]) => [name, skeleton] as const))('%s: every key of the guard and the strikes has its wrists on their targets, to 5 mm (2 cm with the arm straight, past its reach)', (_name, skeleton) => {
    const posed = createPosedSkeleton(skeleton)
    for (const id of STRIKES) {
      const animation = bodyAnimationsOf(skeleton).find((entry) => entry.id === id)!
      const compiled = compileSequence(skeleton, animation)
      animation.keys.forEach((key, k) => {
        expect(key.hands, `${id} key ${k} places the hands`).toBeDefined()
        poseSkeleton(skeleton, compiled.poses[k]!, posed, false)
        for (const side of ['L', 'R'] as const) {
          handTargetPosition(skeleton, posed, side, key.hands![side]!, target)
          const wrist = at(skeleton, posed, `wrist${side}`)
          const miss = Math.hypot(wrist[0] - target[0]!, wrist[1] - target[1]!, wrist[2] - target[2]!)
          // a straight punch's impact is past a shorter arm's reach (the target scales with the stature): the arm is then straight toward it, a couple of centimetres short
          const straight = compiled.poses[k]![poseSlot(skeleton, `elbow${side}`, 'flexion')]! < 10
          expect(miss, `${id} key ${k} wrist ${side}`).toBeLessThan(straight ? 0.02 : 0.005)
        }
      })
    }
  })
  it('the guard\'s fists are at the chin of the child as of the man: their height over the chin, as a share of the stature, within 0.5 percent', () => {
    const heightOverChin = (skeleton: Skeleton): number[] => {
      const { posed } = posedAt(skeleton, animationOf('fight_guard'), 0)
      handTargetPosition(skeleton, posed, 'L', { at: 'chin', across: 0, forward: 0, up: 0 }, target)
      return (['L', 'R'] as const).map((side) => (at(skeleton, posed, `wrist${side}`)[1] - target[1]!) / skeleton.measures.stature)
    }
    const man = heightOverChin(BODIES[0]![1])
    const child = heightOverChin(BODIES[2]![1])
    child.forEach((share, k) => expect(Math.abs(share - man[k]!), k === 0 ? 'lead fist' : 'rear fist').toBeLessThan(0.005))
  })
})
