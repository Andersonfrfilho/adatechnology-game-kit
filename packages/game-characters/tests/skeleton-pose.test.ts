import { describe, expect, it } from 'vitest'

import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, clampedNames, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from '../src/skeleton/skeleton'
import type { Skeleton } from '../src/skeleton/skeleton'

const adult = (sex: 'male' | 'female' = 'male', stature = 1.8, age = 30): Skeleton => buildSkeleton(bodyMeasuresOf({ stature, sex, age }))
const at = (skeleton: Skeleton, array: Float64Array, id: string): [number, number, number] => {
  const i = skeleton.index.get(id)!
  return [array[i * 3]!, array[i * 3 + 1]!, array[i * 3 + 2]!]
}
const near = (actual: readonly number[], expected: readonly number[], tolerance: number, label: string): void => {
  expect(actual.length).toBe(expected.length)
  actual.forEach((v, k) => expect(Math.abs(v - expected[k]!), `${label}[${k}] ${actual.join(',')} vs ${expected.join(',')}`).toBeLessThan(tolerance))
}
const subtree = (skeleton: Skeleton, root: number): Set<number> => {
  const set = new Set<number>([root])
  for (const i of set) for (const child of skeleton.children[i]!) set.add(child)
  return set
}

describe('skeleton reference pose (spec 027 T1.1)', () => {
  it('reproduces the measures: stature, heights, widths and bone lengths', () => {
    for (const sex of ['male', 'female'] as const) {
      for (const [stature, age] of [[1.8, 30], [1.26, 8], [0.94, 4], [2.1, 40]] as const) {
        const sk = adult(sex, stature, age)
        const m = sk.measures
        const out = createPosedSkeleton(sk)
        poseSkeleton(sk, createPose(sk), out)
        const d = (a: string, b: string): number => Math.hypot(...(at(sk, out.position, a).map((v, k) => v - at(sk, out.position, b)[k]!) as [number, number, number]))
        const label = `${sex} ${stature} ${age}`
        expect(at(sk, out.end, 'head')[1], `${label} vertex`).toBeCloseTo(stature, 9)
        expect(at(sk, out.end, 'toesL')[1], `${label} floor`).toBeCloseTo(0, 9)
        expect(at(sk, out.position, 'ankleL')[1], `${label} ankle`).toBeCloseTo(m.ankleHeight, 9)
        expect(at(sk, out.position, 'hipL')[1]).toBeCloseTo(m.hipHeight, 9)
        expect(at(sk, out.position, 'neck')[1]).toBeCloseTo(m.cervicaleHeight, 9)
        expect(d('shoulderL', 'shoulderR'), label).toBeCloseTo(m.shoulderJointSpacing, 9)
        expect(d('hipL', 'hipR'), label).toBeCloseTo(m.hipJointSpacing, 9)
        expect(d('shoulderL', 'elbowL'), label).toBeCloseTo(m.upperArm, 9)
        expect(d('elbowL', 'wristL'), label).toBeCloseTo(m.forearm, 9)
        expect(d('hipL', 'kneeL'), label).toBeCloseTo(m.thigh, 9)
        expect(d('kneeL', 'ankleL'), label).toBeCloseTo(m.shank, 9)
        expect(d('pelvis', 'neck'), label).toBeCloseTo(m.trunk, 9)
        expect(at(sk, out.end, 'middleDIPL')[1], `${label} fingertip near the thigh`).toBeLessThan(at(sk, out.position, 'wristL')[1])
        // left = +x, right the mirror
        for (const base of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toes', 'eye', 'indexMCP', 'thumbIP']) {
          const l = at(sk, out.position, `${base}L`)
          const r = at(sk, out.position, `${base}R`)
          near([l[0], l[1], l[2]], [-r[0], r[1], r[2]], 1e-12, `${label} ${base}`)
          expect(l[0], `${label} ${base} left is +x`).toBeGreaterThan(0)
        }
      }
    }
  })

  it('moves only the subtree of a joint swept from limit to limit', () => {
    const sk = adult()
    const out = createPosedSkeleton(sk)
    const rest = createPosedSkeleton(sk)
    poseSkeleton(sk, createPose(sk), rest, false)
    const pose = createPose(sk)
    for (let i = 0; i < sk.count; i++) {
      const inside = subtree(sk, i)
      for (let k = 0; k < sk.slotCount[i]!; k++) {
        const slot = sk.slot[i]! + k
        let movedSomething = false
        for (const value of [sk.min[i * 3 + k]!, sk.max[i * 3 + k]!]) {
          pose.fill(0)
          pose[slot] = value
          // forward kinematics alone: standing on the floor moves the whole body, by design
          poseSkeleton(sk, pose, out, false)
          for (let j = 0; j < sk.count; j++) {
            const delta = Math.hypot(out.position[j * 3]! - rest.position[j * 3]!, out.position[j * 3 + 1]! - rest.position[j * 3 + 1]!, out.position[j * 3 + 2]! - rest.position[j * 3 + 2]!)
            const endDelta = Math.hypot(out.end[j * 3]! - rest.end[j * 3]!, out.end[j * 3 + 1]! - rest.end[j * 3 + 1]!, out.end[j * 3 + 2]! - rest.end[j * 3 + 2]!)
            const name = `${sk.defs[i]!.id} slot ${k} at ${value}: ${sk.defs[j]!.id}`
            // a hinge that glides (the jaw's condyle) moves its own joint by no more than its glide
            const glide = Math.hypot(sk.glide[i * 3]!, sk.glide[i * 3 + 1]!, sk.glide[i * 3 + 2]!)
            if (!inside.has(j) || j === i) expect(delta, `${name} position`).toBeLessThan(j === i ? glide + 1e-12 : 1e-12)
            if (!inside.has(j)) expect(endDelta, `${name} end`).toBeLessThan(1e-12)
            // a turn about the bone's own length (the thumb's opposition) moves no point of a straight one: it turns it
            const turned = 1 - Math.abs([0, 1, 2, 3].reduce((sum, c) => sum + out.orientation[j * 4 + c]! * rest.orientation[j * 4 + c]!, 0))
            if (delta > 1e-6 || endDelta > 1e-6 || turned > 1e-6) movedSomething = true
          }
        }
        expect(movedSomething, `${sk.defs[i]!.id} axis ${k} moves nothing`).toBe(true)
      }
    }
  })

  it('lands where trigonometry says for a known pose', () => {
    const sk = adult()
    const m = sk.measures
    const out = createPosedSkeleton(sk)
    const pose = createPose(sk)
    const rest = createPosedSkeleton(sk)
    poseSkeleton(sk, pose, rest)
    // arm straight forward: shoulder flexion 90, elbow straight
    pose[poseSlot(sk, 'shoulderL', 'flexion')] = 90
    expect(poseSkeleton(sk, pose, out)).toBe(0)
    const shoulder = at(sk, rest.position, 'shoulderL')
    // the arm rests tilted outward by `armRestAbduction` in the frontal plane (a rotation about z), so the bones are read off the rest pose: a quarter turn about -x takes (x, y, 0) to (x, 0, -y)
    const elbowRest = at(sk, rest.position, 'elbowL')
    const wristRest = at(sk, rest.position, 'wristL')
    const upper = [elbowRest[0] - shoulder[0], elbowRest[1] - shoulder[1]] as const
    const fore = [wristRest[0] - elbowRest[0], wristRest[1] - elbowRest[1]] as const
    expect(Math.hypot(...upper), 'upper arm length').toBeCloseTo(m.upperArm, 9)
    expect(Math.hypot(...fore), 'forearm length').toBeCloseTo(m.forearm, 9)
    near(at(sk, out.position, 'wristL'), [shoulder[0] + upper[0] + fore[0], shoulder[1], shoulder[2] - upper[1] - fore[1]], 1e-4, 'arm forward')
    // elbow 90 on top of that: the forearm points straight up, its whole length, since the hinge is square to the tilted forearm (it turns with the rest abduction)
    pose[poseSlot(sk, 'elbowL', 'flexion')] = 90
    poseSkeleton(sk, pose, out)
    near(at(sk, out.position, 'wristL'), [shoulder[0] + upper[0], shoulder[1] + Math.hypot(...fore), shoulder[2] - upper[1]], 1e-4, 'elbow 90')
    // knee 90: the shank points back
    pose.fill(0)
    pose[poseSlot(sk, 'kneeL', 'flexion')] = 90
    poseSkeleton(sk, pose, out)
    const knee = at(sk, rest.position, 'kneeL')
    // the legs rest abducted by `legRestAbduction` in the frontal plane: the shank is read off the rest pose, a quarter turn takes (x, y, 0) to (x, 0, y)
    const shankRest = at(sk, rest.position, 'ankleL')
    near(at(sk, out.position, 'ankleL'), [shankRest[0], knee[1], knee[2] + shankRest[1] - knee[1]], 1e-4, 'knee 90')
    // hip flexion 90: the thigh points forward
    pose.fill(0)
    pose[poseSlot(sk, 'hipR', 'flexion')] = 90
    poseSkeleton(sk, pose, out)
    const hip = at(sk, rest.position, 'hipR')
    const thighRest = at(sk, rest.position, 'kneeR')
    near(at(sk, out.position, 'kneeR'), [thighRest[0], hip[1], hip[2] + hip[1] - thighRest[1]], 1e-4, 'hip flexion 90')
    // trunk twist 30 degrees to the left: 25 at the thoracic joint and 5 at the lumbar one, the cited total split between them
    pose.fill(0)
    pose[poseSlot(sk, 'thoracic', 'twist')] = 25
    pose[poseSlot(sk, 'lumbar', 'twist')] = 5
    expect(poseSkeleton(sk, pose, out)).toBe(0)
    poseSkeleton(sk, pose, out)
    const pivot = at(sk, rest.position, 'thoracic')
    const shoulderRef = at(sk, rest.position, 'shoulderL')
    const dx = shoulderRef[0] - pivot[0]
    const dy = shoulderRef[1] - pivot[1]
    const c = Math.cos(Math.PI / 6)
    const s = Math.sin(Math.PI / 6)
    near(at(sk, out.position, 'shoulderL'), [pivot[0] + dx * c, pivot[1] + dy, pivot[2] - dx * s], 1e-4, 'trunk twist')
    // the head turned with the trunk looks to the left (+x)
    const eye = at(sk, out.end, 'eyeL')
    expect(eye[0] - at(sk, out.position, 'eyeL')[0]).toBeGreaterThan(0)
  })

  it('keeps the orientation a unit quaternion and a mirrored pose a mirrored body', () => {
    const sk = adult()
    const out = createPosedSkeleton(sk)
    const pose = createPose(sk)
    for (const side of ['L', 'R']) {
      pose[poseSlot(sk, `shoulder${side}`, 'flexion')] = 70
      pose[poseSlot(sk, `shoulder${side}`, 'abduction')] = 40
      pose[poseSlot(sk, `shoulder${side}`, 'internalRotation')] = 30
      pose[poseSlot(sk, `elbow${side}`, 'flexion')] = 80
      pose[poseSlot(sk, `forearm${side}`, 'pronation')] = 40
      pose[poseSlot(sk, `wrist${side}`, 'flexion')] = 30
    }
    expect(poseSkeleton(sk, pose, out)).toBe(0)
    for (let i = 0; i < sk.count; i++) expect(Math.hypot(...Array.from(out.orientation.subarray(i * 4, i * 4 + 4))), sk.defs[i]!.id).toBeCloseTo(1, 12)
    for (const base of ['elbow', 'wrist', 'middleDIP', 'thumbIP']) {
      const l = at(sk, out.position, `${base}L`)
      const r = at(sk, out.position, `${base}R`)
      near([l[0], l[1], l[2]], [-r[0], r[1], r[2]], 1e-9, `mirrored ${base}`)
    }
  })

  it('reports what it clamped and uses the limit', () => {
    const sk = adult()
    const out = createPosedSkeleton(sk)
    const pose = createPose(sk)
    pose[poseSlot(sk, 'shoulderL', 'flexion')] = 300
    pose[poseSlot(sk, 'kneeR', 'flexion')] = -20
    pose[poseSlot(sk, 'elbowL', 'flexion')] = 90
    pose[poseSlot(sk, 'forearmL', 'pronation')] = 120
    expect(poseSkeleton(sk, pose, out)).toBe(3)
    expect(clampedNames(sk, out).sort()).toEqual(['forearmL.pronation', 'kneeR.flexion', 'shoulderL.flexion'])
    expect(out.angles[poseSlot(sk, 'shoulderL', 'flexion')]).toBe(180)
    expect(out.angles[poseSlot(sk, 'kneeR', 'flexion')]).toBe(0)
    expect(out.angles[poseSlot(sk, 'forearmL', 'pronation')]).toBe(80)
    expect(pose[poseSlot(sk, 'shoulderL', 'flexion')]).toBe(300)
    // swing inside the cone of each axis passes, outside is scaled onto the ellipse
    pose.fill(0)
    pose[poseSlot(sk, 'shoulderL', 'flexion')] = 180
    pose[poseSlot(sk, 'shoulderL', 'abduction')] = 180
    expect(poseSkeleton(sk, pose, out)).toBe(2)
    const a = out.angles[poseSlot(sk, 'shoulderL', 'flexion')]!
    const b = out.angles[poseSlot(sk, 'shoulderL', 'abduction')]!
    expect((a / 180) ** 2 + (b / 180) ** 2).toBeCloseTo(1, 12)
  })

  it('gives the same bytes on a second run and does not touch its input', () => {
    const run = (): { posed: Float64Array; angles: Float64Array } => {
      const sk = adult('female', 1.65, 25)
      const out = createPosedSkeleton(sk)
      const pose = createPose(sk)
      for (let i = 0; i < pose.length; i++) pose[i] = Math.sin(i * 1.7) * 60
      const before = pose.slice()
      poseSkeleton(sk, pose, out)
      expect(Array.from(pose)).toEqual(Array.from(before))
      return { posed: Float64Array.from([...out.position, ...out.orientation, ...out.end]), angles: out.angles.slice() }
    }
    const first = run()
    const second = run()
    expect(Buffer.from(first.posed.buffer).equals(Buffer.from(second.posed.buffer))).toBe(true)
    expect(Buffer.from(first.angles.buffer).equals(Buffer.from(second.angles.buffer))).toBe(true)
  })
})
