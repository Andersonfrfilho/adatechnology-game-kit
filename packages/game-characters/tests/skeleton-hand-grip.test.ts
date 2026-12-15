import { describe, expect, it } from 'vitest'

import { createArmIk } from '../src/skeleton/arm-ik'
import { HAND_FRAME, applyClosure, closureOf, handFrameQuaternion, palmOfWrist, wristOfHand } from '../src/skeleton/hand-grip'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.756, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.628, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.15, sex: 'male', age: 6 }))],
]
const ARM = ['shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion', 'wrist.radialDeviation'] as const

/** A small deterministic generator (the tests need the same arms every run). */
const random = (seed: number): (() => number) => {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const slotOf = (skeleton: Skeleton, side: 'L' | 'R', name: (typeof ARM)[number]): number => {
  const [joint, axis] = name.split('.') as [string, string]
  return poseSlot(skeleton, `${joint}${side}`, axis)
}
/** The range of an angle the arms of this test are made in: the joint's own, the shoulder's raise and swing out cut at the height of the head (the arm over the head folds the ball joint's swing on itself, where the angles that make one orientation are many). */
const WORK: Readonly<Record<string, [number, number]>> = { 'shoulder.flexion': [-40, 140], 'shoulder.abduction': [-20, 100] }
const jointRange = (skeleton: Skeleton, side: 'L' | 'R', name: (typeof ARM)[number]): [number, number] => {
  const [joint, axis] = name.split('.') as [string, string]
  const i = skeleton.index.get(`${joint}${side}`)!
  const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
  return WORK[name] ?? [skeleton.min[i * 3 + k]!, skeleton.max[i * 3 + k]!]
}
/** The hand pose a wrist pose gives: the orientation (wrist's times the hand frame) and the palm's middle. */
const handOf = (skeleton: Skeleton, side: 'L' | 'R', posed: ReturnType<typeof createPosedSkeleton>): { position: [number, number, number]; quaternion: [number, number, number, number] } => {
  const wrist = skeleton.index.get(`wrist${side}`)!
  const q = [posed.orientation[wrist * 4]!, posed.orientation[wrist * 4 + 1]!, posed.orientation[wrist * 4 + 2]!, posed.orientation[wrist * 4 + 3]!]
  const f = handFrameQuaternion(side)
  const quaternion: [number, number, number, number] = [
    q[3]! * f[0] + q[0]! * f[3] + q[1]! * f[2] - q[2]! * f[1],
    q[3]! * f[1] - q[0]! * f[2] + q[1]! * f[3] + q[2]! * f[0],
    q[3]! * f[2] + q[0]! * f[1] - q[1]! * f[0] + q[2]! * f[3],
    q[3]! * f[3] - q[0]! * f[0] - q[1]! * f[1] - q[2]! * f[2],
  ]
  const palm = palmOfWrist(skeleton, side)
  // the palm's middle: (0, -palm, 0) in the wrist's frame
  const [qx, qy, qz, qw] = q as [number, number, number, number]
  const y = -palm
  const tx = 2 * (-qz * y)
  const tz = 2 * (qx * y)
  return {
    position: [posed.position[wrist * 3]! + qw * tx + qy * tz, posed.position[wrist * 3 + 1]! + y + qz * tx - qx * tz, posed.position[wrist * 3 + 2]! + qw * tz + qx * 0 - qy * tx],
    quaternion,
  }
}

/**
 * The thumb of a power grip on a cylinder (a medium wrap, a hammer grip) stays adducted and wraps by its CMC, MCP and IP flexion; Feix et al. 2016 (IEEE Trans. Human-Machine Systems,
 * "The GRASP Taxonomy of Human Grasp Types") classify the thumb of each of the 33 grasps as abducted or adducted and name the cylindrical wrap adducted (read from the abstract and the
 * taxonomy sheet, not the full text). Its last bone stays this far (metres) from the haft: declared, measured about 1 cm, the CMC flexion range being an estimate in joints.json.
 */
const THUMB_GAP = 0.015

describe('the hand of the pure skeleton', () => {
  it('has the HandPose frame of the reference pose: x from the wrist to the knuckles, the left thumb at +z and the right one at -z (a mirror pair)', () => {
    for (const [name, sk] of BODIES) {
      for (const side of ['L', 'R'] as const) {
        const posed = createPosedSkeleton(sk)
        poseSkeleton(sk, createPose(sk), posed, false)
        const wrist = sk.index.get(`wrist${side}`)!
        const knuckle = sk.index.get(`middleMCP${side}`)!
        const thumb = sk.index.get(`thumbCMC${side}`)!
        const along = [0, 1, 2].map((k) => posed.position[knuckle * 3 + k]! - posed.position[wrist * 3 + k]!)
        const x = HAND_FRAME[side].x
        const length = Math.hypot(...along)
        expect(along[0]! * x[0] + along[1]! * x[1] + along[2]! * x[2], `${name} ${side} the knuckles lie along the hand's x`).toBeCloseTo(length, 6)
        // the thumb's side is the hand's z toward the thumb for a left hand and away from it for a right one
        const toThumb = posed.position[thumb * 3 + 2]! - posed.position[wrist * 3 + 2]!
        expect(Math.sign(toThumb * HAND_FRAME[side].z[2]), `${name} ${side} thumb side`).toBe(side === 'L' ? 1 : -1)
        // right-handed frame
        const { x: fx, y: fy, z: fz } = HAND_FRAME[side]
        const cross = [fx[1] * fy[2] - fx[2] * fy[1], fx[2] * fy[0] - fx[0] * fy[2], fx[0] * fy[1] - fx[1] * fy[0]]
        cross.forEach((v, k) => expect(v + 0, `${name} ${side} z = x cross y`).toBeCloseTo(fz[k]!, 12))
      }
    }
  })

  it('takes the wrist of a hand pose back to the wrist it came from', () => {
    const next = random(7)
    for (const [name, sk] of BODIES) {
      for (const side of ['L', 'R'] as const) {
        const pose = createPose(sk)
        const posed = createPosedSkeleton(sk)
        for (const arm of ARM) {
          const [low, high] = jointRange(sk, side, arm)
          pose[slotOf(sk, side, arm)] = low + (high - low) * (0.2 + 0.6 * next())
        }
        poseSkeleton(sk, pose, posed, false)
        const hand = handOf(sk, side, posed)
        const position = new Float64Array(3)
        const quaternion = new Float64Array(4)
        wristOfHand(palmOfWrist(sk, side), side, hand.position, hand.quaternion, position, quaternion)
        const wrist = sk.index.get(`wrist${side}`)!
        for (let k = 0; k < 3; k++) expect(position[k]!, `${name} ${side} position ${k}`).toBeCloseTo(posed.position[wrist * 3 + k]!, 9)
        const dot = Math.abs([0, 1, 2, 3].reduce((sum, k) => sum + quaternion[k]! * posed.orientation[wrist * 4 + k]!, 0))
        expect(dot, `${name} ${side} orientation`).toBeCloseTo(1, 9)
      }
    }
  })
})

describe('the arm reaching for a wrist', () => {
  it('reaches every wrist an arm can make, from the arm hanging, within a millimetre and half a degree, with every angle inside its range', () => {
    const next = random(11)
    for (const [name, sk] of BODIES) {
      for (const side of ['L', 'R'] as const) {
        const ik = createArmIk(sk, side)
        const wrist = sk.index.get(`wrist${side}`)!
        for (let trial = 0; trial < 12; trial++) {
          const aim = createPose(sk)
          for (const arm of ARM) {
            const [low, high] = jointRange(sk, side, arm)
            aim[slotOf(sk, side, arm)] = low + (high - low) * (0.15 + 0.7 * next())
          }
          // the elbow of a reachable arm is bent forward
          aim[slotOf(sk, side, 'elbow.flexion')] = 20 + 100 * next()
          const posedAim = createPosedSkeleton(sk)
          poseSkeleton(sk, aim, posedAim, false)
          const position = Float64Array.from([posedAim.position[wrist * 3]!, posedAim.position[wrist * 3 + 1]!, posedAim.position[wrist * 3 + 2]!])
          const quaternion = Float64Array.from([posedAim.orientation[wrist * 4]!, posedAim.orientation[wrist * 4 + 1]!, posedAim.orientation[wrist * 4 + 2]!, posedAim.orientation[wrist * 4 + 3]!])
          const pose = createPose(sk)
          ik.reset()
          const reach = ik.solve(pose, position, quaternion)
          expect(reach.positionError, `${name} ${side} #${trial} position error (m)`).toBeLessThan(0.001)
          expect(reach.angleError, `${name} ${side} #${trial} turn error (rad)`).toBeLessThan(0.01)
          const out = createPosedSkeleton(sk)
          expect(poseSkeleton(sk, pose, out, false), `${name} ${side} #${trial} angles clamped`).toBe(0)
        }
      }
    }
  })

  it('reports a wrist farther than the arm is long instead of cutting it quietly, and stays inside the ranges', () => {
    for (const [name, sk] of BODIES) {
      const ik = createArmIk(sk, 'R')
      const pose = createPose(sk)
      const reach = ik.solve(pose, Float64Array.from([0.2, 1.3, 1.5]), Float64Array.from([0, 0, 0, 1]))
      expect(reach.positionError, `${name} error of a wrist 1.5 m ahead`).toBeGreaterThan(0.5)
      const out = createPosedSkeleton(sk)
      expect(poseSkeleton(sk, pose, out, false), `${name} angles clamped`).toBe(0)
    }
  })

  it('follows a moving target in a few steps each (the arm starts where it ended)', () => {
    const [, sk] = BODIES[0]!
    const ik = createArmIk(sk, 'R')
    const pose = createPose(sk)
    const wrist = sk.index.get('wristR')!
    const aim = createPose(sk)
    const posed = createPosedSkeleton(sk)
    let most = 0
    for (let step = 0; step <= 60; step++) {
      const t = step / 60
      aim[slotOf(sk, 'R', 'shoulder.flexion')] = 20 + 80 * Math.sin(t * Math.PI)
      aim[slotOf(sk, 'R', 'shoulder.abduction')] = 15 + 20 * t
      aim[slotOf(sk, 'R', 'elbow.flexion')] = 40 + 50 * Math.sin(t * Math.PI)
      poseSkeleton(sk, aim, posed, false)
      const reach = ik.solve(pose, Float64Array.from([posed.position[wrist * 3]!, posed.position[wrist * 3 + 1]!, posed.position[wrist * 3 + 2]!]), Float64Array.from([posed.orientation[wrist * 4]!, posed.orientation[wrist * 4 + 1]!, posed.orientation[wrist * 4 + 2]!, posed.orientation[wrist * 4 + 3]!]))
      if (step > 0) most = Math.max(most, reach.iterations)
      expect(reach.positionError).toBeLessThan(0.001)
    }
    expect(most, 'the most steps a frame took').toBeLessThanOrEqual(10)
  })
})

describe('the fingers closing on a haft', () => {
  const HAFTS = [
    { along: 0.026, depth: 0.033, half: 0.016 },
    { along: 0.02, depth: 0.04, half: 0.023 },
    { along: 0.03, depth: 0.026, half: 0.009 },
  ] as const
  it.each(HAFTS.map((haft) => [`${(haft.half * 2000).toFixed(0)} mm`, haft] as const))('closes a %s haft with no digit left open and none through it', (_label, haft) => {
    for (const [name, sk] of BODIES) {
      // the haft is a grown man's; a smaller hand takes a haft in proportion to it (a child's fist does not close on a 46 mm bar)
      const scale = sk.measures.handLength / BODIES[0]![1].measures.handLength
      for (const side of ['L', 'R'] as const) {
        const closure = closureOf(sk, side, { along: haft.along * scale, depth: haft.depth * scale, half: haft.half * scale })
        expect(closure.blocked, `${name} ${side} joints that could not leave the haft`).toEqual([])
        for (const [digit, gap] of Object.entries(closure.gaps)) expect(gap, `${name} ${side} ${digit}: how far its last bone stays from the haft (m)`).toBeLessThan(digit === 'thumb' ? THUMB_GAP : 0.012)
        const pose = createPose(sk)
        applyClosure(closure, pose)
        expect(poseSkeleton(sk, pose, createPosedSkeleton(sk), false), `${name} ${side} angles clamped`).toBe(0)
      }
    }
  })
})
