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

const cm = (metres: number): string => (metres * 100).toFixed(1)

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
  const WOMAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.58, sex: 'female', age: 72, build: 1.25, muscularity: 'weak' }))
  /** The least distance between the bones `a` to `b` and `c` to `d`, looked at in tenths. */
  const apart = (p: Float64Array, a: number, b: number, c: number, d: number): number => {
    let least = Infinity
    for (let i = 0; i <= 10; i++) {
      for (let j = 0; j <= 10; j++) {
        let square = 0
        for (let k = 0; k < 3; k++) square += ((p[a * 3 + k]! * (10 - i) + p[b * 3 + k]! * i - p[c * 3 + k]! * (10 - j) - p[d * 3 + k]! * j) / 10) ** 2
        least = Math.min(least, square)
      }
    }
    return Math.sqrt(least)
  }
  const inverse = (o: ArrayLike<number>, j: number): readonly number[] => [-o[j * 4]!, -o[j * 4 + 1]!, -o[j * 4 + 2]!, o[j * 4 + 3]!]
  const times = (a: ArrayLike<number>, b: ArrayLike<number>): readonly number[] => [
    a[3]! * b[0]! + a[0]! * b[3]! + a[1]! * b[2]! - a[2]! * b[1]!,
    a[3]! * b[1]! - a[0]! * b[2]! + a[1]! * b[3]! + a[2]! * b[0]!,
    a[3]! * b[2]! + a[0]! * b[1]! - a[1]! * b[0]! + a[2]! * b[3]!,
    a[3]! * b[3]! - a[0]! * b[0]! - a[1]! * b[1]! - a[2]! * b[2]!,
  ]
  const turnsOf = (body: pure.Skeleton, pose: Float64Array): readonly (readonly number[])[] => {
    const drawnTurns = pure.createPosedSkeleton(body)
    pure.poseSkeleton(body, pose, drawnTurns, false)
    const o = drawnTurns.orientation
    return JOINTS.map(({ joint, parent }) => (parent < 0 ? [...o.subarray(joint * 4, joint * 4 + 4)] : times(inverse(o, parent), o.subarray(joint * 4, joint * 4 + 4))))
  }
  /** The most a joint turns between two frames, degrees. */
  const fastest = (a: readonly (readonly number[])[], b: readonly (readonly number[])[]): { degrees: number; name: string } =>
    a.reduce((most, q, i) => {
      const degrees = (2 * Math.acos(Math.min(1, Math.abs(q.reduce((sum, v, k) => sum + v * b[i]![k]!, 0)))) * 180) / Math.PI
      return degrees > most.degrees ? { degrees, name: JOINTS[i]!.name } : most
    }, { degrees: 0, name: '' })

  /** The clips of `body`, each compiled once. */
  const clipsOf = (body: pure.Skeleton) => {
    const clips = new Map(pure.ground.groundAnimationsOf(body).map((animation) => [animation.id, animation] as const))
    const compiled = new Map<string, pure.CompiledSequence>()
    return (id: string) => {
      const animation = clips.get(id)!
      const sequence = compiled.get(id) ?? pure.compileSequence(body, animation)
      compiled.set(id, sequence)
      return { animation, compiled: sequence }
    }
  }
  const STANDS = pure.FALL_AGAIN.stands
  // Backwards the fall itself turns no joint by 10 degrees, and the pelvis comes from farther. The other joints have no slack, but for the old woman's: the blend alone, with no leg folded, has her hip 0.7 over in one frame.
  it.each([['a man', MAN, 0, STANDS, 0], ['a heavy old woman', WOMAN, 0, STANDS, 1], ['a man nearly up', MAN, STANDS, 0.97, 0], ['a heavy old woman nearly up', WOMAN, STANDS, 0.97, 1]] as const)('%s swept off its feet again: no joint turns faster than in that fall taken standing', (_, body, from, to, slack) => {
    const floor = pure.ground.groundOf(body).volume
    const read = clipsOf(body)
    const pelvis = JOINTS.findIndex(({ name }) => name === 'pelvis')
    const pose = pure.createPose(body), shown = pure.createPose(body)
    const posed = pure.createPosedSkeleton(body)
    const others = (turns: readonly (readonly number[])[]) => turns.map((turn, i) => (i === pelvis ? [0, 0, 0, 1] : turn))
    const wrong: string[] = []
    let looked = 0
    for (const id of ['shove_get_up_back_tired_r', 'shove_get_up_back_tired_l', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'get_up']) {
      const rising = read(id)
      const rise = pure.createRiseMotion(body, rising.compiled, rising.animation)
      for (let share = 0.05; share < 1; share += 0.06) {
        const t = rise.sample(share * rise.duration, pose)
        pure.poseSkeleton(body, pose, posed, false)
        pure.ground.placeGroundFrame(floor, rising.animation, t, posed)
        const up = pure.hipsShareOf(body, posed)
        if (up < from || up >= to) continue
        const height = posed.position[body.index.get('pelvis')! * 3 + 1]!
        for (const way of [WAYS.left, WAYS.right, WAYS.back]) {
          const plan = pure.fallOf(body, { ...pure.fallAgainBy(body, posed, 'sweep', way), energy: 1 }, 0.5, 'complete')!
          const down = read(plan.down)
          const standing = pure.fallMotionOf(body, plan, down.compiled, true, 0.5)
          let own = 0
          let last: readonly (readonly number[])[] | undefined
          for (let s = 0; s < standing.settle; s += 1 / 60) {
            standing.sample(s, shown)
            const now = turnsOf(body, shown)
            if (last) own = Math.max(own, fastest(last, now).degrees)
            last = now
          }
          const again = pure.fallAgainOf(body, { plan, ...down, seed: 0.5 }, pose, height, LEAST)
          let before = turnsOf(body, pose)
          for (let s = again.at; s < again.motion.settle; s += 1 / 60) {
            again.motion.sample(s, shown)
            const now = turnsOf(body, shown)
            const back = way === WAYS.back
            const whole = fastest(before, now), joint = fastest(others(before), others(now))
            if (whole.degrees > own + (back ? 2 : 0) || joint.degrees > own + (back ? slack : 0)) wrong.push(`${id} at ${share.toFixed(2)}, ${plan.down}: ${whole.name} ${whole.degrees.toFixed(1)} and ${joint.name} ${joint.degrees.toFixed(1)} deg a frame ${(s - again.at).toFixed(2)} s in, ${own.toFixed(1)} in the fall`)
            before = now
          }
          looked++
        }
      }
    }
    expect(looked).toBeGreaterThan(10)
    expect(wrong).toEqual([])
  }, 120000)

  /** How far a leg may go through the other, metres: the shins are 9 cm through, a shin and a thigh 11 between the bones, the thighs 13. Deeper than `deep` it is only in passing (`passing`, seconds). */
  const LEGS_IN = { shins: 0.085, shinThigh: 0.05, thighs: 0.04, deep: 0.07, passing: 0.085 } as const
  // Blended by its angles, a leg unfolded while it still pointed down: the hips went up by as much as 49 cm on the way to the floor (13 in the mean). `stands`: struck there it is on its feet, but a shove that takes it down
  // with its legs still bent goes the same way (`stillBent`, `mannequin-hit-rising.ts`).
  it.each([['a man', MAN, 0, STANDS, 60], ['a man at 30 frames a second', MAN, 0, STANDS, 30], ['a heavy old woman', WOMAN, 0, STANDS, 60], ['a man nearly up', MAN, STANDS, 0.97, 60], ['a heavy old woman nearly up', WOMAN, STANDS, 0.97, 60]] as const)('%s is not pulled up by the hips on the way down', (_, body, from, to, fps) => {
    const floor = pure.ground.groundOf(body).volume
    const shell = pure.interaction.bodyShellOf(body)
    const at = (name: string): number => body.index.get(name)!
    const read = clipsOf(body)
    const [hipL, kneeL, ankleL, hipR, kneeR, ankleR, pelvis] = ['hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR', 'pelvis'].map(at) as [number, number, number, number, number, number, number]
    const y = pelvis * 3 + 1
    const hands = ['wristL', 'middleMCPL', 'middleDIPL', 'wristR', 'middleMCPR', 'middleDIPR'].map(at)
    const pose = pure.createPose(body), shown = pure.createPose(body)
    const posed = pure.createPosedSkeleton(body)
    const wrong: string[] = []
    let looked = 0
    let climbs = 0
    let crossed = 0
    for (const id of ['knockout_get_up_back', 'knockout_get_up_back_tired_r', 'knockout_get_up_left', 'shove_get_up_forward', 'get_up']) {
      const rising = read(id)
      const rise = pure.createRiseMotion(body, rising.compiled, rising.animation)
      for (let share = 0.04; share < 1; share += 0.08) {
        const t = rise.sample(share * rise.duration, pose)
        pure.poseSkeleton(body, pose, posed, false)
        pure.ground.placeGroundFrame(floor, rising.animation, t, posed)
        const up = pure.hipsShareOf(body, posed)
        if (up < from || up >= to) continue
        const height = posed.position[y]!
        for (const cause of ['shove', 'sweep', 'knockout'] as const) {
          for (const [name, way] of Object.entries({ back: WAYS.back, ahead: WAYS.ahead, left: WAYS.left })) {
            pure.poseSkeleton(body, pose, posed, false)
            pure.ground.placeGroundFrame(floor, rising.animation, t, posed)
            const plan = pure.fallOf(body, { ...pure.fallAgainBy(body, posed, cause, way), energy: 1 }, 0.5, 'complete')!
            const down = read(plan.down)
            const again = pure.fallAgainOf(body, { plan, ...down, seed: 0.5 }, pose, height, LEAST)
            let [low, climb, last, step, shins, shinThigh, thighs, passing, hand] = [height, 0, height, 0, 0, 0, 0, 0, 0]
            for (let s = again.at; s < again.motion.settle; s += 1 / fps) {
              const clip = again.motion.sample(s, shown)
              pure.poseSkeleton(body, shown, posed, false)
              pure.ground.placeGroundFrame(floor, down.animation, clip, posed)
              again.keep(s, posed)
              const { position } = posed
              const now = position[y]!
              low = Math.min(low, now)
              climb = Math.max(climb, now - low)
              step = Math.max(step, now - last)
              last = now
              const [ss, st, tt] = [0.09 - apart(position, kneeL, ankleL, kneeR, ankleR), 0.11 - Math.min(apart(position, kneeL, ankleL, hipR, kneeR), apart(position, hipL, kneeL, kneeR, ankleR)), 0.13 - apart(position, hipL, kneeL, hipR, kneeR)]
              shins = Math.max(shins, ss)
              shinThigh = Math.max(shinThigh, st)
              thighs = Math.max(thighs, tt)
              if (Math.max(ss, st, tt) > LEGS_IN.deep) passing += 1 / fps
              for (const j of hands) hand = Math.max(hand, pure.interaction.depthIn(shell, posed, position[j * 3]!, position[j * 3 + 1]!, position[j * 3 + 2]!, { torso: true, head: true, arms: false }, 0))
            }
            looked++
            climbs += climb
            crossed += Math.max(shins, shinThigh, thighs)
            if (climb > 0.15 || step > 0.07 * (60 / fps) || again.left > 0.15 || again.late > 0.25 || shins > LEGS_IN.shins || shinThigh > LEGS_IN.shinThigh || thighs > LEGS_IN.thighs || passing > LEGS_IN.passing || hand > 0.03) {
              wrong.push(`${id} at ${share.toFixed(2)}, ${cause} ${name}: ${plan.down}, up ${cm(climb)} cm, ${cm(step)} in a frame, ${cm(again.left)} foreseen, ${cm(again.late)} late, shins ${cm(shins)}, shin and thigh ${cm(shinThigh)}, thighs ${cm(thighs)} in, ${passing.toFixed(2)} s deep, a hand ${cm(hand)} in`)
            }
          }
        }
      }
    }
    expect(looked).toBeGreaterThan(20)
    expect(wrong).toEqual([])
    expect(climbs / looked).toBeLessThan(0.04)
    expect(crossed / looked).toBeLessThan(0.02)
  }, 120000)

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
