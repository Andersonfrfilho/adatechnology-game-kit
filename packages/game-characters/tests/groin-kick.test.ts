import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * The front kick to the groin (owner, 2026-12-27: "a mulher tem opção de dar chute nas genitais do homem isso faz ele cair"): who may, never on a child or a teenager; the small zone it is aimed at, from in front
 * only; the fall of its own (he folds, goes down on a knee and then the other, onto his side curled up), without a jump of pose nor a foot or a knee that slides; and the bout, that goes on after it.
 */
const bodyOf = (stature: number, sex: 'male' | 'female', age: number, build = 1): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build, muscularity: 'medium' }))
const MAN = bodyOf(1.76, 'male', 30)
const MEN: readonly (readonly [string, pure.Skeleton])[] = [
  ['a man', MAN],
  ['an old man', bodyOf(1.68, 'male', 72)],
  ['a tall man', bodyOf(1.92, 'male', 25, 0.9)],
  ['a strong man', bodyOf(1.8, 'male', 30, 1.25)],
]
const woman = { sex: 'female', age: 30 } as const
const man = { sex: 'male', age: 30 } as const

describe('who may kick whom in the groin', () => {
  it('by default an adult woman, an adult man, and nobody else', () => {
    expect(pure.mayGroinKick(woman, man)).toBe(true)
    expect(pure.mayGroinKick(woman, { sex: 'male', age: 72 })).toBe(true)
    expect(pure.mayGroinKick(woman, woman)).toBe(false)
    expect(pure.mayGroinKick(man, man)).toBe(false)
    expect(pure.mayGroinKick(man, woman)).toBe(false)
    expect(pure.mayGroinKick({ sex: 'female', age: 12 }, man)).toBe(false)
  })
  it('never on a child or a teenager, whatever the rule says', () => {
    const anyone: pure.GroinKickRule = { attacker: { minAge: 0 }, target: { minAge: 0 } }
    for (const rule of [pure.GROIN_KICK_RULE, anyone]) for (const sex of ['male', 'female'] as const) for (const age of [3, 8, 12, 15, 17, 17.9]) expect(pure.mayGroinKick(woman, { sex, age }, rule), `${sex} of ${age}`).toBe(false)
    expect(pure.mayGroinKick(man, man, anyone)).toBe(true)
  })
  it('a game takes it away with null', () => {
    expect(pure.mayGroinKick(woman, man, null)).toBe(false)
  })
})

describe('the zone the kick is aimed at', () => {
  const posed = pure.createPosedSkeleton(MAN)
  pure.poseSkeleton(MAN, pure.createPose(MAN), posed)
  const body: pure.AimBody = { skeleton: MAN, posed, frame: { x: 2, y: 0, z: 3, yaw: 0.7 } }
  const at = new Float64Array(3), front = new Float64Array(3)
  pure.groinPointOf(body, at, front)
  /** The aim of eyes 0.7 m off, `round` degrees round him from his front, at the point `up` metres over the zone and `across` to its side. */
  const aims = (round: number, up = 0, across = 0, kind: pure.KickKind = 'front'): boolean => {
    const way = body.frame.yaw + (round * Math.PI) / 180
    const from = [body.frame.x + 0.7 * Math.sin(way), body.frame.z + 0.7 * Math.cos(way)] as const
    const eye = [from[0], 1.55, from[1]]
    return pure.aimsAtGroin(kind, body, eye, [at[0]! + across * Math.cos(way) - eye[0]!, at[1]! + up - eye[1]!, at[2]! - across * Math.sin(way) - eye[2]!], from)
  }
  it('is low on the front of the pelvis, over the crotch', () => {
    expect(at[1]!).toBeGreaterThan(MAN.measures.crotchHeight)
    expect(at[1]!).toBeLessThan(MAN.measures.crotchHeight + 0.06)
    expect(front[0]! * Math.sin(0.7) + front[2]! * Math.cos(0.7)).toBeGreaterThan(0.99)
  })
  it('takes the front kick aimed at it from in front, and nothing else', () => {
    expect(aims(0)).toBe(true)
    expect(aims(30)).toBe(true)
    expect(aims(0, 0.03)).toBe(true)
    // the rest of the pelvis is as it was
    expect(aims(0, 0.14)).toBe(false)
    expect(aims(0, 0, 0.12)).toBe(false)
    for (const round of [60, 90, 135, 180, -90]) expect(aims(round), `${round} degrees round`).toBe(false)
    for (const kind of ['side', 'round', 'sweep', 'low', 'stomp'] as const) expect(aims(0, 0, 0, kind), kind).toBe(false)
  })
  it('a clean kick fells him, a graze or a body that turned away folds him', () => {
    const ahead = [body.frame.x + Math.sin(0.7), body.frame.z + Math.cos(0.7)] as const
    const beside = [body.frame.x + Math.cos(0.7), body.frame.z - Math.sin(0.7)] as const
    expect(pure.groinKickOutcomeOf(body, 0, ahead)).toBe('falls')
    expect(pure.groinKickOutcomeOf(body, pure.GROIN_KICK_CLEAN + 0.005, ahead)).toBe('folds')
    expect(pure.groinKickOutcomeOf(body, 0, beside)).toBe('folds')
  })
})

describe('the fall of a man kicked there', () => {
  const DT = 1 / 60
  const requestOf = (side: 'left' | 'right'): pure.FallRequest => ({ direction: [side === 'left' ? 1 : -1, -1], cause: 'groin', energy: 1 })
  const clipOf = (skeleton: pure.Skeleton, id: string): pure.ground.GroundAnimation => pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === id)!
  type Frame = { readonly t: number; readonly pose: Float64Array; readonly at: (joint: string) => readonly [number, number, number] }
  const framesOf = (skeleton: pure.Skeleton, animation: pure.ground.GroundAnimation, seconds: number, play: (t: number, pose: Float64Array) => number): Frame[] => {
    const { volume } = pure.ground.groundOf(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const frames: Frame[] = []
    for (let t = 0; t < seconds; t += DT) {
      const pose = pure.createPose(skeleton)
      const time = play(t, pose)
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(volume, animation, time, posed)
      const position = Float64Array.from(posed.position)
      frames.push({
        t,
        pose,
        at: (joint) => {
          const j = skeleton.index.get(joint)! * 3
          return [position[j]!, position[j + 1]!, position[j + 2]!]
        },
      })
    }
    return frames
  }
  const popOf = (frames: readonly Frame[]): { readonly degrees: number; readonly metres: number } => {
    let degrees = 0, metres = 0
    for (let i = 1; i < frames.length; i++) {
      for (let k = 3; k < frames[i]!.pose.length; k++) degrees = Math.max(degrees, Math.abs(frames[i]!.pose[k]! - frames[i - 1]!.pose[k]!))
      const [a, b] = [frames[i - 1]!.at('pelvis'), frames[i]!.at('pelvis')]
      metres = Math.max(metres, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    }
    return { degrees, metres }
  }
  /** How far `joint` goes over the floor from where it is at `from` until `to` (metres). */
  const wayOf = (frames: readonly Frame[], joint: string, from: number, to: number): number => {
    const span = frames.filter(({ t }) => t >= from && t <= to)
    const [x, , z] = span[0]!.at(joint)
    return Math.max(...span.map((frame) => Math.hypot(frame.at(joint)[0] - x, frame.at(joint)[2] - z)))
  }

  it.each(MEN)('%s: by its own clips, folded, one knee then the other, onto his side with the hands at the belly; no jump, no slide', (_, skeleton) => {
    for (const side of ['left', 'right'] as const) {
      const plan = pure.fallOf(skeleton, requestOf(side), 0.3)!
      expect([plan.down, plan.up]).toEqual([`groin_fall_${side}`, `groin_get_up_${side}`])
      const animation = clipOf(skeleton, plan.down)
      const motion = pure.fallMotionOf(skeleton, plan, undefined, true, 0.3)
      const frames = framesOf(skeleton, animation, motion.settle, (t, pose) => motion.sample(t, pose))
      const pop = popOf(frames)
      // the ceilings of a fall are 26 degrees and 16 cm a frame (`fall-pops.test.ts`): nothing throws this one, it goes slower
      expect(pop.degrees, `${side}: the largest step of a joint`).toBeLessThan(18)
      expect(pop.metres, `${side}: the largest step of the pelvis`).toBeLessThan(0.07)
      const when = (posture: string, last = false): number => {
        const keys = animation.keys.filter((k) => k.posture === posture)
        return keys[last ? keys.length - 1 : 0]!.t / plan.rate
      }
      const [near, far] = side === 'left' ? ['L', 'R'] : ['R', 'L']
      // whichever side he tips over to, he goes down on the right knee first: the left foot stays until he lifts it, the first knee down until he tips over
      expect(wayOf(frames, 'toesL', 0, when('groin_knee', true)), `${side}: the foot he stands on`).toBeLessThan(0.04)
      expect(wayOf(frames, 'kneeR', when('groin_knee'), when('groin_bow')), `${side}: the knee he goes down on`).toBeLessThan(0.02)
      expect(wayOf(frames, 'kneeL', when('groin_kneel'), when('groin_bow')), `${side}: the other knee`).toBeLessThan(0.02)
      // both hands at the belly from the fold on
      for (const frame of frames.filter(({ t }) => t >= when('groin_fold')))
        for (const hand of ['L', 'R']) {
          const [w, p] = [frame.at(`wrist${hand}`), frame.at('pelvis')]
          expect(Math.hypot(w[0] - p[0], w[1] - p[1], w[2] - p[2]), `${side}: the ${hand} hand at ${frame.t.toFixed(2)} s`).toBeLessThan(0.3)
        }
      // on his knees first, and down in the end: the pelvis and the head low, on that side (the shoulder under him the lower)
      const kneeling = frames.find(({ t }) => t >= when('groin_kneel'))!
      expect(kneeling.at('kneeL')[1]).toBeLessThan(0.12)
      expect(kneeling.at('kneeR')[1]).toBeLessThan(0.12)
      expect(kneeling.at('pelvis')[1]).toBeGreaterThan(0.2 * skeleton.measures.stature)
      const end = frames.at(-1)!
      expect(end.at('pelvis')[1]).toBeLessThan(0.16 * skeleton.measures.stature)
      expect(end.at(`shoulder${near}`)[1]).toBeLessThan(end.at(`shoulder${far}`)[1] - 0.15)
    }
  }, 120000)

  it.each(MEN)('%s: gets up slower than from an ordinary fall, on his feet, with no jump', (_, skeleton) => {
    const plan = pure.fallOf(skeleton, requestOf('left'), 0.3)!
    const ordinary = pure.fallOf(skeleton, { direction: [1, 0], cause: 'shove', energy: 1 }, 0.3, 'complete')!
    const seconds = (p: pure.FallPlan): number => p.lie + clipOf(skeleton, p.up).duration
    expect(seconds(plan)).toBeGreaterThan(1.25 * seconds(ordinary))
    const animation = clipOf(skeleton, plan.up)
    const rise = pure.createRiseMotion(skeleton, pure.compileSequence(skeleton, animation), animation)
    const frames = framesOf(skeleton, animation, rise.duration, (t, pose) => rise.sample(t, pose))
    // its own part, up to both knees: from there it is the rise every fall ends with (`fall-pops.test.ts` has the whole of it on an average man; on a broad one the push out of the squat goes 11 cm in a frame in all of them)
    const knees = animation.keys.find((k) => k.posture === 'kneel_both')!.t
    const pop = popOf(frames.filter(({ t }) => t <= knees))
    expect(pop.degrees).toBeLessThan(12)
    expect(pop.metres).toBeLessThan(0.065)
    expect(frames.at(-1)!.at('head')[1]).toBeGreaterThan(0.85 * skeleton.measures.stature)
  }, 120000)

  it('is never the lie-down, nor a clip of another fall', () => {
    const own = pure.fallClipIdsOf('groin')
    expect(own).not.toContain('lie_down')
    for (const cause of pure.FALL_CAUSES_MADE.filter((other) => other !== 'groin')) expect(pure.fallClipIdsOf(cause).filter((id) => own.includes(id)), cause).toEqual([])
  })
})

describe('the kick in a bout', () => {
  const vitals = (): pure.BoutVitals => {
    const state = { health: 1000, stamina: 90, stun: 0, knockedOut: false, cause: null as 'stun' | 'health' | null }
    return { state, maxHealth: 1000, maxStamina: 90, spend: () => true, canAfford: () => true, take: () => ({ damage: 1, stun: 0, knockout: null }), step: () => undefined, speed: () => 1, guard: () => 1, wake: () => undefined }
  }
  const run = (seed: number, groin?: (by: number) => boolean) => {
    const bout = pure.createBout({ seed, fighters: [{ id: 'her', skill: 'trained', style: 'block' }, { id: 'him', skill: 'trained', style: 'block' }], vitals: [vitals(), vitals()], ...(groin && { groin }) })
    const events: pure.BoutEvent[] = []
    let struckDown = 0
    for (let i = 0; i < 120 / 0.02; i++) {
      const down = bout.fighters.findIndex((f) => f.down !== null)
      const made = bout.step(0.02)
      if (down >= 0) struckDown += made.filter((e) => e.type === 'contact' && 1 - e.by === down).length
      events.push(...made)
    }
    return { bout, events, struckDown }
  }
  it('she fells him, nobody strikes him on the floor, he gets up and it goes on', () => {
    const { bout, events, struckDown } = run(5, (by) => by === 0)
    const felled = events.filter((e) => e.type === 'felled')
    expect(felled.length).toBeGreaterThan(0)
    expect(felled.every((e) => e.type === 'felled' && e.who === 1)).toBe(true)
    expect(struckDown).toBe(0)
    expect(bout.loser).toBeNull()
    const last = events.indexOf(felled[0]!)
    expect(events.slice(last + 1).some((e) => e.type === 'strike' && e.by === 1), 'he fights on').toBe(true)
    // it can be blocked, slipped or miss, as any kick
    const outcomes = [5, 6, 7, 8, 9, 10].flatMap((seed) => run(seed, (by) => by === 0).events.flatMap((e) => (e.type === 'contact' && e.move.groin ? [e.outcome] : [])))
    expect(outcomes).toContain('landed')
    expect(outcomes.some((outcome) => outcome !== 'landed'), outcomes.join(' ')).toBe(true)
  })
  it('without the rule the bout is the one it was, blow for blow', () => {
    const names = (events: readonly pure.BoutEvent[]): string[] => events.map((e) => ('move' in e ? `${e.type} ${e.move.id}` : e.type))
    expect(names(run(5).events)).toEqual(names(run(5, () => false).events))
    expect(run(5).events.some((e) => e.type === 'felled')).toBe(false)
  })
})
