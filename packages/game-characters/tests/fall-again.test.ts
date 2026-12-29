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
            if (most > FALL_CEILING.degrees || hop > FALL_CEILING.metres) wrong.push(`${row}: ${most.toFixed(0)} deg, hips ${(hop * 100).toFixed(0)} cm (up ${((now[1]! - hips[1]!) * 100).toFixed(0)}) at ${(s - again.at).toFixed(2)} s`)
            before = Float64Array.from(shown)
            hips = now
          }
          expect(plan.down).not.toBe('lie_down')
        }
      }
    }
    expect(wrong).toEqual([])
  }, 300000)

  /** The joints of the trunk and the limbs, each with the one it hangs from (the pelvis from the world): the fingers, the toes and the face go with them. */
  const JOINTS = [...MAN.index].filter(([name]) => /^(pelvis|lumbar|thorax|cervical|head|hip|knee|ankle|clavicle|shoulder|elbow|wrist)/.test(name)).map(([name, joint]) => ({ name, joint, parent: MAN.parent[joint]! }))
  const drawnTurns = pure.createPosedSkeleton(MAN)
  const inverse = (o: ArrayLike<number>, j: number): readonly number[] => [-o[j * 4]!, -o[j * 4 + 1]!, -o[j * 4 + 2]!, o[j * 4 + 3]!]
  const times = (a: ArrayLike<number>, b: ArrayLike<number>): readonly number[] => [
    a[3]! * b[0]! + a[0]! * b[3]! + a[1]! * b[2]! - a[2]! * b[1]!,
    a[3]! * b[1]! - a[0]! * b[2]! + a[1]! * b[3]! + a[2]! * b[0]!,
    a[3]! * b[2]! + a[0]! * b[1]! - a[1]! * b[0]! + a[2]! * b[3]!,
    a[3]! * b[3]! - a[0]! * b[0]! - a[1]! * b[1]! - a[2]! * b[2]!,
  ]
  const turnsOf = (pose: Float64Array): readonly (readonly number[])[] => {
    pure.poseSkeleton(MAN, pose, drawnTurns, false)
    const o = drawnTurns.orientation
    return JOINTS.map(({ joint, parent }) => (parent < 0 ? [...o.subarray(joint * 4, joint * 4 + 4)] : times(inverse(o, parent), o.subarray(joint * 4, joint * 4 + 4))))
  }
  /** The most any joint turns between two frames, degrees. */
  const fastest = (a: readonly (readonly number[])[], b: readonly (readonly number[])[]): { degrees: number; name: string } =>
    a.reduce((most, q, i) => {
      const degrees = (2 * Math.acos(Math.min(1, Math.abs(q.reduce((sum, v, k) => sum + v * b[i]![k]!, 0)))) * 180) / Math.PI
      return degrees > most.degrees ? { degrees, name: JOINTS[i]!.name } : most
    }, { degrees: 0, name: '' })

  it.each(['shove_get_up_back_tired_r', 'shove_get_up_back_tired_l', 'knockout_get_up_back', 'get_up'])('%s: swept off its feet again, no joint turns faster than in that fall taken standing', (id) => {
    const rising = clipOf(id)
    const rise = pure.createRiseMotion(MAN, rising.compiled, rising.animation)
    const pose = pure.createPose(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    const shown = pure.createPose(MAN)
    const wrong: string[] = []
    let looked = 0
    for (let share = 0.05; share < 1; share += 0.06) {
      const t = rise.sample(share * rise.duration, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(volume, rising.animation, t, posed)
      if (pure.hipsShareOf(MAN, posed) >= pure.FALL_AGAIN.stands) continue
      const height = posed.position[PELVIS + 1]!
      for (const way of [WAYS.left, WAYS.right]) {
        const plan = pure.fallOf(MAN, { ...pure.fallAgainBy(MAN, posed, 'sweep', way), energy: 1 }, 0.5, 'complete')!
        const down = clipOf(plan.down)
        const standing = pure.fallMotionOf(MAN, plan, down.compiled, true, 0.5)
        let own = 0
        let last: readonly (readonly number[])[] | undefined
        for (let s = 0; s < standing.settle; s += 1 / 60) {
          standing.sample(s, shown)
          const now = turnsOf(shown)
          if (last) own = Math.max(own, fastest(last, now).degrees)
          last = now
        }
        const again = pure.fallAgainOf(MAN, { plan, ...down, seed: 0.5 }, pose, height, LEAST)
        let before = turnsOf(pose)
        for (let s = again.at; s < again.motion.settle; s += 1 / 60) {
          again.motion.sample(s, shown)
          const now = turnsOf(shown)
          const most = fastest(before, now)
          if (most.degrees > own) wrong.push(`${id} at ${share.toFixed(2)}, ${plan.down}: ${most.name} ${most.degrees.toFixed(1)} deg a frame ${(s - again.at).toFixed(2)} s in, ${own.toFixed(1)} in the fall`)
          before = now
        }
        looked++
      }
    }
    expect(looked).toBeGreaterThan(5)
    expect(wrong).toEqual([])
  }, 120000)

  // Blended by its angles, a leg unfolded while it still pointed down: the hips went up by as much as 47 cm on the way to the floor. What is left is the smoothing of the fold.
  it.each(['shove_get_up_forward', 'knockout_get_up_back', 'knockout_get_up_left'])('%s: the hips are not pulled up on the way down', (id) => {
    const rising = clipOf(id)
    const rise = pure.createRiseMotion(MAN, rising.compiled, rising.animation)
    const pose = pure.createPose(MAN), shown = pure.createPose(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    const wrong: string[] = []
    let looked = 0
    for (let share = 0.04; share < 1; share += 0.08) {
      const t = rise.sample(share * rise.duration, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(volume, rising.animation, t, posed)
      if (pure.hipsShareOf(MAN, posed) >= pure.FALL_AGAIN.stands) continue
      const height = posed.position[PELVIS + 1]!
      for (const [name, way] of Object.entries(WAYS)) {
        const plan = pure.fallOf(MAN, { ...pure.fallAgainBy(MAN, posed, 'shove', way), energy: 1 }, 0.5, 'complete')!
        const down = clipOf(plan.down)
        const again = pure.fallAgainOf(MAN, { plan, ...down, seed: 0.5 }, pose, height, LEAST)
        let low = height
        let climb = 0
        for (let s = again.at; s < again.motion.settle; s += 1 / 60) {
          const at = again.motion.sample(s, shown)
          pure.poseSkeleton(MAN, shown, posed, false)
          pure.ground.placeGroundFrame(volume, down.animation, at, posed)
          again.keep(s, posed)
          low = Math.min(low, posed.position[PELVIS + 1]!)
          climb = Math.max(climb, posed.position[PELVIS + 1]! - low)
        }
        looked++
        if (climb > 0.15) wrong.push(`${id} at ${share.toFixed(2)}, ${name}: ${plan.down}, up ${(climb * 100).toFixed(0)} cm`)
      }
    }
    expect(looked).toBeGreaterThan(5)
    expect(wrong).toEqual([])
  }, 60000)

  // A sweep kept behind another kick went for the hips where the fall was foreseen to have them and met nothing: held up on the way, they were as much as half a metre higher.
  it.each(['shove_get_up_forward', 'knockout_get_up_back', 'get_up'])('%s: it is foreseen where it will be', (id) => {
    const AHEAD = 20
    const rising = clipOf(id)
    const rise = pure.createRiseMotion(MAN, rising.compiled, rising.animation)
    const pose = pure.createPose(MAN), shown = pure.createPose(MAN)
    const posed = pure.createPosedSkeleton(MAN)
    let worst = 0
    for (let share = 0.08; share < 1; share += 0.13) {
      const t = rise.sample(share * rise.duration, pose)
      pure.poseSkeleton(MAN, pose, posed, false)
      pure.ground.placeGroundFrame(volume, rising.animation, t, posed)
      if (pure.hipsShareOf(MAN, posed) >= pure.FALL_AGAIN.stands) continue
      const height = posed.position[PELVIS + 1]!
      for (const cause of ['sweep', 'shove'] as const) {
        const plan = pure.fallOf(MAN, { ...pure.fallAgainBy(MAN, posed, cause, WAYS.left), energy: 1 }, 0.5, 'complete')!
        const down = clipOf(plan.down)
        const again = pure.fallAgainOf(MAN, { plan, ...down, seed: 0.5 }, pose, height, LEAST)
        const hipsAt = (seconds: number, how: 'keep' | 'foresee'): number => {
          const at = again.motion.sample(seconds, shown)
          pure.poseSkeleton(MAN, shown, posed, false)
          pure.ground.placeGroundFrame(volume, down.animation, at, posed)
          again[how](seconds, posed)
          return posed.position[PELVIS + 1]!
        }
        const foreseen: number[] = []
        for (let i = 0; i < 60; i++) {
          const real = hipsAt(again.at + i / 60, 'keep')
          foreseen[i + AHEAD] = hipsAt(again.at + (i + AHEAD) / 60, 'foresee')
          if (i >= AHEAD) worst = Math.max(worst, Math.abs(foreseen[i]! - real))
        }
      }
    }
    expect(worst).toBeLessThan(0.005)
  }, 60000)
})
