import { describe, expect, it } from 'vitest'

import { centreOfMass } from '../src/skeleton/interaction/check'
import { compileSequence, samplePose } from '../src/skeleton/demo-sequences'
import { ELEMENT_STRIDE, GROUND_PARTS, TOUCH_BAND, checkGroundAnimation, groundAnimationsOf, groundFailureLine, groundOf, lowestOf, lowestPointOf, partHeights, placeGroundFrame } from '../src/skeleton/ground/index'
import type { GroundAnimation, GroundVolume } from '../src/skeleton/ground/index'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../src/skeleton/skeleton'

/**
 * The sideways rolls (owner, 2026-12-19: "a animação de rolar para laterais está incorreta"): the log roll lying on the floor and the combat side roll from standing. A body that rolls
 * goes over the floor by what it rolls over, without slipping: the point of it on the floor stays put while it touches (Perry's planted foot, here a rolling trunk), so a log roll travels
 * about the girth of the trunk a turn. Measured here, frame by frame, on the bodies at the ends of the range:
 * - the travel of a turn of the log roll, within 15 % of the girth of the section it rolls on (the chest with the folded arms: an ellipse as broad as the shoulders over the deltoids,
 *   `bideltoid`, as deep as the chest and a forearm on it, `chest.depth` and the forearm's girth over pi);
 * - the slide of the floor contact: the point of the body under the floor at one frame (a point of the body: where it is in the frame of the joint that carries it) to where that point is
 *   the next, summed while that element stays on the floor, at most 2 cm;
 * - the floor: nothing under it, every frame (`checkGroundAnimation`: also no angle clamped, the body resting on the floor in every frame of a roll);
 * - the mirror: the log roll's turn back ends where it started; the left side roll lands as far to the left as the right one to the right, at the same depth;
 * - the combat roll ends standing on both feet, 1.5 to 2.3 m to the side on an adult (0.85 to 1.3 statures on every body: a heavier trunk is a bigger wheel; the free roll measured from standing to
 *   standing, CMU 90_33 to 90_36, went 2.2 to 2.3 m), facing the way it faced, and not drifting ahead or back more than 15 cm.
 */
const BODIES: readonly [string, Skeleton][] = [
  ['man', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))],
  ['woman', buildSkeleton(bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30 }))],
  ['child', buildSkeleton(bodyMeasuresOf({ stature: 1.17, sex: 'male', age: 6 }))],
  ['elder', buildSkeleton(bodyMeasuresOf({ stature: 1.68, sex: 'female', age: 75 }))],
  ['tall', buildSkeleton(bodyMeasuresOf({ stature: 1.9, sex: 'male', age: 30 }))],
  ['heavy', buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1.35 }))],
]
const ADULTS = new Set(['man', 'woman', 'elder', 'tall', 'heavy'])
const RATE = 120

/** Rotates `v` by the quaternion `q[o..o+3]` (or its inverse) into `out`. */
const rotate = (q: Float64Array, o: number, v: readonly number[], inverse: boolean, out: number[]): void => {
  const s = inverse ? -1 : 1
  const qx = s * q[o]!, qy = s * q[o + 1]!, qz = s * q[o + 2]!, qw = q[o + 3]!
  const [x, y, z] = v as [number, number, number]
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[0] = x + qw * tx + qy * tz - qz * ty
  out[1] = y + qw * ty + qz * tx - qx * tz
  out[2] = z + qw * tz + qx * ty - qy * tx
}

type Frame = { readonly t: number; readonly com: readonly [number, number, number]; readonly lowest: number; readonly posed: PosedSkeleton }

/** Every frame of one play of a clip at `RATE` Hz, placed as the player places it. */
const framesOf = (skeleton: Skeleton, animation: GroundAnimation): Frame[] => {
  const { volume } = groundOf(skeleton)
  const compiled = compileSequence(skeleton, animation)
  const pose = createPose(skeleton)
  const out: Frame[] = []
  const frames = Math.ceil(animation.duration * RATE)
  for (let f = 0; f <= frames; f++) {
    const t = Math.min(f / RATE, animation.duration - 1e-6)
    const posed = createPosedSkeleton(skeleton)
    samplePose(compiled, t, pose)
    poseSkeleton(skeleton, pose, posed, false)
    placeGroundFrame(volume, animation, t, posed)
    const com = new Float64Array(3)
    centreOfMass(skeleton, posed, com)
    out.push({ t, com: [com[0]!, com[1]!, com[2]!], lowest: lowestOf(volume, posed), posed })
  }
  return out
}

/**
 * The largest slide of a floor contact between `from` and `to` seconds: per element on the floor (its lowest point within 1 mm of it), the point of the body there, from one frame to the next,
 * summed while the element stays on the floor. Returns metres and where.
 */
const slideOf = (volume: GroundVolume, frames: readonly Frame[], from: number, to: number): { readonly slide: number; readonly at: string } => {
  const P = new Float64Array(3)
  const local = [0, 0, 0]
  const next = [0, 0, 0]
  const run = new Float64Array(volume.count)
  let worst = 0
  let at = ''
  for (let f = 0; f + 1 < frames.length; f++) {
    const a = frames[f]!
    const b = frames[f + 1]!
    if (a.t < from || b.t > to) continue
    for (let e = 0; e < volume.count; e++) {
      if (lowestPointOf(volume, a.posed, e, P, 0) > 1e-3) {
        run[e] = 0
        continue
      }
      const j = volume.elements[e * ELEMENT_STRIDE]!
      rotate(a.posed.orientation, j * 4, [P[0]! - a.posed.position[j * 3]!, P[1]! - a.posed.position[j * 3 + 1]!, P[2]! - a.posed.position[j * 3 + 2]!], true, local)
      rotate(b.posed.orientation, j * 4, local, false, next)
      const dx = b.posed.position[j * 3]! + next[0]! - P[0]!
      const dz = b.posed.position[j * 3 + 2]! + next[2]! - P[2]!
      run[e] = run[e]! + Math.hypot(dx, dz)
      if (run[e]! > worst) {
        worst = run[e]!
        at = `element ${e} (${GROUND_PARTS[volume.elements[e * ELEMENT_STRIDE + 13]!]}) t=${b.t.toFixed(3)}`
      }
    }
  }
  return { slide: worst, at }
}

const clip = (skeleton: Skeleton, id: string): GroundAnimation => groundAnimationsOf(skeleton).find((a) => a.id === id)!
/** The time of the key with this caption after `after` seconds. */
const keyTime = (animation: GroundAnimation, posture: string, after = 0): number => animation.keys.find((k) => k.posture === posture && !k.between && k.t > after)!.t

describe.each(BODIES)('the log roll on "%s"', (name, skeleton) => {
  const animation = clip(skeleton, 'roll_log')
  const frames = framesOf(skeleton, animation)
  const { volume } = groundOf(skeleton)
  const at = (t: number): Frame => frames.reduce((best, f) => (Math.abs(f.t - t) < Math.abs(best.t - t) ? f : best))
  // the turns: from the folded supine to the supine a turn on, and back
  const start = keyTime(animation, 'lie_folded')
  const turned = keyTime(animation, 'lie_supine_turned')
  const back = keyTime(animation, 'lie_folded', turned)

  it('nothing under the floor, nothing clamped, resting on the floor in every frame', () => {
    expect(checkGroundAnimation(skeleton, animation).slice(0, 5).map((f) => groundFailureLine(name, f))).toEqual([])
    for (const f of frames) expect(f.lowest, `${name} t=${f.t.toFixed(3)}`).toBeGreaterThan(-1e-6)
  }, 60000)

  it('a turn travels the girth of the trunk with the folded arms (within 15 %), sideways, without drifting along the body', () => {
    const m = skeleton.measures
    const a = m.bideltoid / 2
    const b = m.sections.torso.chest.depth / 2 + m.girths.forearm / Math.PI
    const girth = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))
    const from = at(start).com
    const to = at(turned).com
    const travel = to[0] - from[0]
    expect(Math.abs(travel), `${name}: a turn, metres (girth ${girth.toFixed(3)})`).toBeGreaterThan(0.85 * girth)
    expect(Math.abs(travel), `${name}: a turn, metres (girth ${girth.toFixed(3)})`).toBeLessThan(1.15 * girth)
    // the front view saw it go diagonally: along the body (z) it stays within 2 cm
    for (const f of frames) expect(Math.abs(f.com[2] - from[2]), `${name} t=${f.t.toFixed(3)}: along the body, metres`).toBeLessThan(0.02)
  })

  it('the point on the floor does not slide (2 cm at most while it touches)', () => {
    const { slide, at: where } = slideOf(volume, frames, start, back)
    expect(slide, `${name}: ${where}`).toBeLessThan(0.02)
  })

  it('the turn back is the mirror: as far the other way, ending where it started', () => {
    const there = at(turned).com[0] - at(start).com[0]
    const home = at(back).com[0] - at(turned).com[0]
    expect(Math.abs(there + home), `${name}: out ${there.toFixed(3)} back ${home.toFixed(3)}`).toBeLessThan(0.01)
    const first = frames[0]!.com
    const last = frames[frames.length - 1]!.com
    expect(Math.hypot(last[0] - first[0], last[2] - first[2]), `${name}: the loop closes, metres`).toBeLessThan(0.01)
  })
})

describe.each(BODIES)('the combat side roll on "%s"', (name, skeleton) => {
  const { volume } = groundOf(skeleton)
  const sides = (['roll_side_right', 'roll_side_left'] as const).map((id) => {
    const animation = clip(skeleton, id)
    return { id, animation, frames: framesOf(skeleton, animation) }
  })

  it.each([0, 1])('side %i: nothing under the floor, nothing clamped, resting on the floor, the held postures touching', (i) => {
    const { animation, frames } = sides[i]!
    expect(checkGroundAnimation(skeleton, animation).slice(0, 5).map((f) => groundFailureLine(name, f))).toEqual([])
    for (const f of frames) expect(f.lowest, `${name} ${animation.id} t=${f.t.toFixed(3)}`).toBeGreaterThan(-1e-6)
  }, 120000)

  it.each([0, 1])('side %i: the point on the floor does not slide over the roll (2 cm at most while it touches)', (i) => {
    const { animation, frames } = sides[i]!
    const from = keyTime(animation, 'crouch_guard')
    // to the end of the stand after the roll (the walk back to the mark is not a roll: the standing body glides back so the loop does not jump)
    const back = animation.keys.find((k) => k.label === 'back')!
    const to = animation.keys[animation.keys.indexOf(back) - 1]!.t
    const { slide, at } = slideOf(volume, frames, from, to)
    expect(slide, `${name} ${animation.id}: ${at}`).toBeLessThan(0.02)
  })

  it('ends standing on both feet, 1.5 to 2.3 m to the side (0.85 to 1.3 statures), facing the way it faced; the left is the mirror of the right', () => {
    const heights = new Float64Array(GROUND_PARTS.length)
    const ends = sides.map(({ animation, frames }) => {
      // standing: the end of the hold after the roll, before the walk back to the mark
      const stood = animation.keys.find((k) => k.label === 'back')!
      const before = animation.keys[animation.keys.indexOf(stood) - 1]!.t
      const frame = frames.reduce((best, f) => (Math.abs(f.t - before) < Math.abs(best.t - before) ? f : best))
      partHeights(volume, frame.posed, heights)
      for (const part of ['heelL', 'heelR', 'ballL', 'ballR'] as const) expect(heights[GROUND_PARTS.indexOf(part)]!, `${name} ${animation.id}: ${part} on the floor`).toBeLessThanOrEqual(TOUCH_BAND)
      // facing: the pelvis' forward axis (its local z) still along +z
      const q = frame.posed.orientation
      const p = skeleton.index.get('pelvis')!
      const forward = [0, 0, 0]
      rotate(q, p * 4, [0, 0, 1], false, forward)
      expect(forward[2]!, `${name} ${animation.id}: facing the way it faced`).toBeGreaterThan(0.98)
      const up = [0, 0, 0]
      rotate(q, p * 4, [0, 1, 0], false, up)
      expect(up[1]!, `${name} ${animation.id}: upright`).toBeGreaterThan(0.98)
      return { dx: frame.com[0] - frames[0]!.com[0], dz: frame.com[2] - frames[0]!.com[2], height: frame.com[1] }
    })
    const [right, left] = ends as [(typeof ends)[number], (typeof ends)[number]]
    const stature = skeleton.measures.stature
    expect(right.dx, `${name}: the right roll goes to the body's right (-x)`).toBeLessThan(0)
    expect(left.dx, `${name}: the left roll goes to the body's left (+x)`).toBeGreaterThan(0)
    for (const { dx, dz } of ends) {
      expect(Math.abs(dx) / stature, `${name}: to the side ${dx.toFixed(3)} m`).toBeGreaterThan(0.85)
      expect(Math.abs(dx) / stature, `${name}: to the side ${dx.toFixed(3)} m`).toBeLessThan(1.3)
      if (ADULTS.has(name)) {
        expect(Math.abs(dx), `${name}: to the side, metres`).toBeGreaterThan(1.5)
        expect(Math.abs(dx), `${name}: to the side, metres`).toBeLessThan(2.3)
      }
      expect(Math.abs(dz), `${name}: ahead or back, metres`).toBeLessThan(0.15)
    }
    expect(Math.abs(right.dx + left.dx), `${name}: the left lands as far as the right`).toBeLessThan(0.02)
    expect(Math.abs(right.dz - left.dz), `${name}: at the same depth`).toBeLessThan(0.02)
  })
})
