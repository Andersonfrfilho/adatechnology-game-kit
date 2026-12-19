import { describe, expect, it } from 'vitest'

import { samplePose } from '../src/skeleton/demo-sequences'
import * as interaction from '../src/skeleton/interaction/index'
import { placeToWorld, worldToPlace } from '../src/skeleton/interaction/stage'
import { bodyMeasuresOf } from '../src/skeleton/measures'
import { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } from '../src/skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../src/skeleton/skeleton'

/**
 * Where the eyes point in a staged interaction: the angle between the left eye's forward axis and the line from the middle of the eyes to the middle of the partner's eyes,
 * sampled at 12 Hz over the whole interaction. The gaze is turned from the head's own frame (`turnGaze`), so a pose that already looks at the partner (a guard) is not turned
 * past it: before that fix the attacker of every strike looked 19 to 27 degrees beside the partner all through the strike. The embrace is left out: its heads turn aside, cheek
 * by cheek, on purpose.
 */
const man = buildSkeleton(bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30 }))
const woman = buildSkeleton(bodyMeasuresOf({ stature: 1.63, sex: 'female', age: 30 }))
/** Mean and worst off-target angle a body's eyes may keep over an interaction, degrees (declared: the eyes' line sits a few degrees off the eyes' middle). */
const MEAN_LIMIT = 8
const WORST_LIMIT = 16
const W = new Float64Array(6)

const eyesOf = (posed: PosedSkeleton, skeleton: Skeleton): [number, number, number] => {
  const l = skeleton.index.get('eyeL')!
  const r = skeleton.index.get('eyeR')!
  return [0, 1, 2].map((c) => (posed.position[l * 3 + c]! + posed.position[r * 3 + c]!) / 2) as [number, number, number]
}

/** Mean and worst angle, degrees, of each body's eyes off the partner's eyes. */
const gazeError = (entry: interaction.BodyInteraction): { mean: number[]; worst: number[] } => {
  const staged = interaction.stageInteraction(entry, [man, woman])
  const posed = staged.participants.map((p) => createPosedSkeleton(p.skeleton))
  const poses = staged.participants.map((p) => createPose(p.skeleton))
  const mean = [0, 0]
  const worst = [0, 0]
  let samples = 0
  for (let t = 0; t < entry.duration; t += 1 / 12) {
    staged.participants.forEach((p, i) => {
      samplePose(staged.compiled[i]!, t, poses[i]!)
      poseSkeleton(p.skeleton, poses[i]!, posed[i]!)
    })
    for (let i = 0; i < 2; i++) {
      const self = staged.participants[i]!
      const other = staged.participants[1 - i]!
      const mine = eyesOf(posed[i]!, self.skeleton)
      const theirs = eyesOf(posed[1 - i]!, other.skeleton)
      placeToWorld(other.placement, theirs[0], theirs[1], theirs[2], W, 0)
      worldToPlace(self.placement, W[0]!, W[1]!, W[2]!, W, 3)
      const v = [W[3]! - mine[0], W[4]! - mine[1], W[5]! - mine[2]]
      const e = self.skeleton.index.get('eyeL')!
      const q = posed[i]!.orientation
      const x = q[e * 4]!, y = q[e * 4 + 1]!, z = q[e * 4 + 2]!, w = q[e * 4 + 3]!
      const forward = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
      const cos = (forward[0]! * v[0]! + forward[1]! * v[1]! + forward[2]! * v[2]!) / Math.hypot(v[0]!, v[1]!, v[2]!)
      const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
      mean[i] += angle
      worst[i] = Math.max(worst[i]!, angle)
    }
    samples++
  }
  return { mean: mean.map((m) => m / samples), worst }
}

describe('the eyes in an interaction look at the partner', () => {
  const entries = [
    ...interaction.DUEL_ATTACKS.map((attack) => interaction.duelInteraction(attack, 'receive', 'trained', 'relaxed')),
    ...interaction.BODY_INTERACTIONS.filter((entry) => entry.id !== 'embrace'),
  ]
  it.each(entries.map((entry) => [entry.id, entry] as const))('%s', (_, entry) => {
    const { mean, worst } = gazeError(entry)
    for (const i of [0, 1]) {
      expect(mean[i], `${entry.id} body ${i}: mean ${mean[i]!.toFixed(1)} degrees off`).toBeLessThanOrEqual(MEAN_LIMIT)
      expect(worst[i], `${entry.id} body ${i}: worst ${worst[i]!.toFixed(1)} degrees off`).toBeLessThanOrEqual(WORST_LIMIT)
    }
  }, 120000)
})
