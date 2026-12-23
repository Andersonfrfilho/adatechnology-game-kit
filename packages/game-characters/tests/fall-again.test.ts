import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A body struck as it gets up goes back down from the pose it has (owner, 2026-12-23): from any moment of any rise with the hips still low, by any cause and thrown any way, the fall is joined with no joint and no
 * hip going farther in a frame than the ceilings of `fall-pops.test.ts` for the falls taken standing, and it ends as that fall ends.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const { volume } = pure.ground.groundOf(MAN)
const animations = pure.ground.groundAnimationsOf(MAN)
const clipOf = (id: string) => {
  const animation = animations.find((clip) => clip.id === id)!
  return { animation, compiled: pure.compileSequence(MAN, animation) }
}
const PELVIS = MAN.index.get('pelvis')! * 3
const SLOT = MAN.slot[MAN.index.get('pelvis')!]!
/** Degrees the pelvis turns between two sets of orientations. */
const turnOf = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  let dot = 0
  for (let k = 0; k < 4; k++) dot += a[(PELVIS / 3) * 4 + k]! * b[(PELVIS / 3) * 4 + k]!
  return (2 * Math.acos(Math.min(1, Math.abs(dot))) * 180) / Math.PI
}
const FALL_CEILING = { degrees: 26, metres: 0.16 } as const
const LEAST = 0.08
const RISES = ['knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_back', 'shove_get_up_forward', 'get_up'] as const
const WAYS = { back: [0, -1], ahead: [0, 1], left: [1, 0], right: [-1, 0] } as const

describe('a body struck as it gets up', () => {
  it.each(RISES)('%s: goes back down with no jump, whatever struck it', (id) => {
    const rising = clipOf(id)
    const rise = pure.createRiseMotion(MAN, rising.compiled, rising.animation)
    const pose = pure.createPose(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    const wrong: string[] = []
    const by: Record<string, [number, number]> = {}
    let worst = { angle: 0, hips: 0 }
    for (let share = 0; share < 1; share += 0.07) {
      const t = rise.sample(share * rise.duration, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(volume, rising.animation, t, posed)
      if (pure.hipsShareOf(MAN, posed) >= pure.FALL_AGAIN.stands) continue
      const height = posed.position[PELVIS + 1]!
      for (const cause of ['shove', 'sweep', 'knockout'] as const) {
        for (const [name, way] of Object.entries(WAYS)) {
          const plan = pure.fallOf(MAN, { ...pure.fallAgainBy(MAN, posed, cause, way), energy: 1 }, 0.5, 'complete')!
          const down = clipOf(plan.down)
          const again = pure.fallAgainOf(MAN, { plan, ...down, seed: 0.5 }, pose, height, LEAST)
          const shown = pure.createPose(MAN)
          const drawn = pure.createPosedSkeleton(MAN)
          let before = Float64Array.from(pose)
          pure.poseSkeleton(MAN, pose, drawn, false)
          let turned = drawn.orientation.slice()
          let hips = [again.hips[0], height, again.hips[1]]
          const row = `${id} at ${share.toFixed(2)}, ${cause} ${name}: ${plan.down} joined at ${again.at.toFixed(2)} of ${again.motion.duration.toFixed(2)} s`
          for (let s = again.at; s < again.motion.settle; s += 1 / 60) {
            const at = again.motion.sample(s, shown)
            pure.poseSkeleton(MAN, shown, drawn, false)
            pure.ground.placeGroundFrame(volume, down.animation, at, drawn)
            again.keep(s, drawn)
            const now = [...drawn.position.subarray(PELVIS, PELVIS + 3)]
            const hop = Math.hypot(now[0]! - hips[0]!, now[1]! - hips[1]!, now[2]! - hips[2]!)
            let most = 0
            // the pelvis by the turn it makes (its angles go round), the joints by theirs
            for (let k = 3; k < shown.length; k++) if (k < SLOT || k > SLOT + 2) most = Math.max(most, Math.abs(shown[k]! - before[k]!))
            most = Math.max(most, turnOf(turned, drawn.orientation))
            turned = drawn.orientation.slice()
            by[plan.request.cause] = [Math.max(by[plan.request.cause]?.[0] ?? 0, most), Math.max(by[plan.request.cause]?.[1] ?? 0, hop * 100)]
            worst = { angle: Math.max(worst.angle, most), hips: Math.max(worst.hips, hop) }
            if (most > FALL_CEILING.degrees || hop > FALL_CEILING.metres) wrong.push(`${row}: ${most.toFixed(0)} deg, hips ${(hop * 100).toFixed(0)} cm (up ${((now[1]! - hips[1]!) * 100).toFixed(0)}) at ${(s - again.at).toFixed(2)} s`)
            before = Float64Array.from(shown)
            hips = now
          }
          expect(plan.down).not.toBe('lie_down')
        }
      }
    }
    console.log(`fall again: ${id}: at most ${worst.angle.toFixed(1)} deg and ${(worst.hips * 100).toFixed(1)} cm in a frame ${JSON.stringify(by)}`)
    expect(wrong).toEqual([])
  }, 300000)
})
